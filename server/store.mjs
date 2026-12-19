import { DatabaseSync } from "node:sqlite";
import {
  createHash,
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
  randomInt,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { requireThat, Problem, field } from "./validation.mjs";

export const hash = (value) => createHash("sha256").update(value).digest("hex");
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const randomCode = () =>
  Array.from({ length: 20 }, () => alphabet[randomInt(alphabet.length)]).join(
    "",
  );
export const formatCode = (s) => s.match(/.{4}/g).join("-");
const DAY = 86400000;
const derive = (pass, salt) =>
  scryptSync(pass, salt, 32, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 192 * 1024 * 1024,
  });

export function openStore(folder, master, days = 90) {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const keyPath = join(folder, "private.key"),
    path = join(folder, "journal.sqlite");
  if (!master && !existsSync(keyPath)) {
    if (existsSync(path)) throw Error("缺少数据密钥，请恢复原密钥后启动。");
    writeFileSync(keyPath, randomBytes(32), { flag: "wx", mode: 0o600 });
  }
  const key = master ? Buffer.from(master, "hex") : readFileSync(keyPath);
  if (key.length !== 32 || (master && !/^[\da-f]{64}$/i.test(master)))
    throw Error("DATA_KEY 必须为 64 位十六进制字符串。");
  function seal(value, scope) {
    const iv = randomBytes(12),
      cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from(scope));
    const data = Buffer.concat([
      cipher.update(JSON.stringify(value), "utf8"),
      cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]);
  }
  function read(bytes, scope) {
    const b = Buffer.from(bytes),
      decipher = createDecipheriv("aes-256-gcm", key, b.subarray(0, 12));
    decipher.setAAD(Buffer.from(scope));
    decipher.setAuthTag(b.subarray(12, 28));
    return JSON.parse(
      Buffer.concat([
        decipher.update(b.subarray(28)),
        decipher.final(),
      ]).toString(),
    );
  }
  const db = new DatabaseSync(path);
  db.exec(`
 PRAGMA foreign_keys=ON;
 PRAGMA busy_timeout=5000;
 PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS codes (
 id TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE, secret BLOB, suffix TEXT NOT NULL, memo TEXT NOT NULL, created INTEGER NOT NULL,
 expires INTEGER, disabled INTEGER NOT NULL DEFAULT 0, used INTEGER, ticket TEXT, until_ms INTEGER
 );
 CREATE TABLE IF NOT EXISTS records (
 id TEXT PRIMARY KEY, code_id TEXT NOT NULL UNIQUE REFERENCES codes(id), request_hash TEXT NOT NULL,
 created INTEGER NOT NULL, purge_at INTEGER NOT NULL, profile BLOB NOT NULL, photo BLOB NOT NULL, results BLOB NOT NULL
 );
 CREATE INDEX IF NOT EXISTS records_time ON records(created);
 CREATE INDEX IF NOT EXISTS codes_time ON codes(created);
 `);
  function transaction(run) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = run();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  const get = (name) => {
    const item = db
      .prepare("SELECT value FROM settings WHERE name=?")
      .get(name);
    return item ? read(item.value, name) : null;
  };
  const put = (name, value) =>
    db
      .prepare("INSERT OR REPLACE INTO settings VALUES(?,?)")
      .run(name, seal(value, name));
  if (get("id") === null) put("id", randomUUID());
  const cleanup = () => {
    db.prepare("DELETE FROM records WHERE purge_at<=?").run(Date.now());
    db.prepare(
      "UPDATE codes SET ticket=NULL,until_ms=NULL WHERE until_ms<=?",
    ).run(Date.now());
  };
  cleanup();
  const info = (code) => {
    const { id, suffix, created, expires, used, disabled, until_ms } = code;
    const state = used
      ? "used"
      : disabled
        ? "disabled"
        : until_ms > Date.now()
          ? "pending"
          : expires && expires <= Date.now()
            ? "expired"
            : "ready";
    return {
      id,
      suffix,
      created,
      expires,
      used,
      state,
      memo: read(code.memo, "memo:" + id),
    };
  };
  function password(pass) {
    requireThat(
      typeof pass === "string" &&
        pass.trim().length >= 12 &&
        pass.length <= 128,
      400,
      "管理员密码需要 12 至 128 个字符。",
    );
    const salt = randomBytes(16).toString("hex");
    return { salt, digest: derive(pass, salt).toString("hex") };
  }
  function valid(pass, credential) {
    return Boolean(
      credential &&
      typeof pass === "string" &&
      pass.length <= 128 &&
      timingSafeEqual(
        derive(pass, credential.salt),
        Buffer.from(credential.digest, "hex"),
      ),
    );
  }
  return {
    cleanup,
    close: () => db.close(),
    get,
    put,
    password,
    valid,
    init(pass) {
      transaction(() => {
        requireThat(!get("admin"), 409, "管理员已初始化。");
        put("admin", password(pass));
      });
    },
    create({ count, memo, days: ttl }) {
      requireThat(
        Number.isInteger(count) &&
          count >= 1 &&
          count <= 100 &&
          Number.isInteger(ttl) &&
          ttl >= 0 &&
          ttl <= 3650,
      );
      const label = field(memo ?? "", 50, true),
        now = Date.now();
      return transaction(() =>
        Array.from({ length: count }, () => {
          const code = randomCode(),
            id = randomUUID();
          db.prepare(
            "INSERT INTO codes(id,digest,secret,suffix,memo,created,expires) VALUES(?,?,?,?,?,?,?)",
          ).run(
            id,
            hash(code),
            seal(code, id),
            code.slice(-4),
            seal(label, "memo:" + id),
            now,
            ttl ? now + ttl * DAY : null,
          );
          return formatCode(code);
        }),
      );
    },
    listCodes() {
      return db
        .prepare(
          "SELECT id,suffix,memo,created,expires,used,disabled,until_ms FROM codes ORDER BY created DESC,rowid DESC",
        )
        .all()
        .map(info);
    },
    reveal(id) {
      const row = db.prepare("SELECT * FROM codes WHERE id=?").get(id);
      requireThat(
        row && info(row).state === "ready",
        409,
        "只能复制有效的未用申请码。",
      );
      return formatCode(read(row.secret, id));
    },
    toggle(id, disabled) {
      requireThat(typeof disabled === "boolean");
      const result = db
        .prepare(
          "UPDATE codes SET disabled=? WHERE id=? AND used IS NULL AND (until_ms IS NULL OR until_ms<=?)",
        )
        .run(+disabled, id, Date.now());
      requireThat(result.changes === 1, 409, "该码已使用、处理中或不存在。");
    },
    // A lease is acquired synchronously. Network work never holds the SQLite write lock.
    reserve(data) {
      return transaction(() => {
        const row = db
          .prepare("SELECT * FROM codes WHERE digest=?")
          .get(hash(data.code));
        const requestHash = hash(
          JSON.stringify([data.requestId, data.profile, data.image]),
        );
        if (row?.used) {
          const saved = db
            .prepare(
              "SELECT id,results FROM records WHERE code_id=? AND request_hash=? AND purge_at>?",
            )
            .get(row.id, requestHash, Date.now());
          if (saved)
            return {
              cached: {
                id: saved.id,
                ...read(saved.results, "results:" + saved.id),
              },
            };
        }
        requireThat(
          row && info(row).state === "ready",
          409,
          "申请码无效、已使用、已过期或正在处理中。",
        );
        const ticket = randomUUID();
        db.prepare("UPDATE codes SET ticket=?,until_ms=? WHERE id=?").run(
          ticket,
          Date.now() + 120000,
          row.id,
        );
        return { codeId: row.id, ticket, requestHash };
      });
    },
    release(lease) {
      db.prepare(
        "UPDATE codes SET ticket=NULL,until_ms=NULL WHERE id=? AND ticket=?",
      ).run(lease.codeId, lease.ticket);
    },
    complete(lease, data, result) {
      const now = Date.now(),
        id = randomUUID();
      const profile = seal(data.profile, "profile:" + id),
        photo = seal(data.image, "photo:" + id),
        results = seal(result, "results:" + id);
      transaction(() => {
        const update = db
          .prepare(
            "UPDATE codes SET used=?,secret=NULL,ticket=NULL,until_ms=NULL WHERE id=? AND ticket=? AND used IS NULL AND until_ms>?",
          )
          .run(now, lease.codeId, lease.ticket, now);
        requireThat(update.changes === 1, 409, "处理超时，请重新提交。");
        db.prepare("INSERT INTO records VALUES (?,?,?,?,?,?,?,?)").run(
          id,
          lease.codeId,
          lease.requestHash,
          now,
          now + days * DAY,
          profile,
          photo,
          results,
        );
      });
      return { id, ...result };
    },
    records() {
      return db
        .prepare(
          "SELECT r.id,r.created,r.purge_at,r.profile,c.suffix,c.id as codeId FROM records r JOIN codes c ON r.code_id=c.id WHERE r.purge_at>? ORDER BY r.created DESC",
        )
        .all(Date.now())
        .map(({ id, created, purge_at, profile, suffix, codeId }) => ({
          id,
          created,
          purgeAt: purge_at,
          ...read(profile, "profile:" + id),
          suffix,
          codeId,
        }));
    },
    detail(id) {
      const row = db
        .prepare("SELECT * FROM records WHERE id=? AND purge_at>?")
        .get(id, Date.now());
      if (!row) throw new Problem(404, "这条记录已删除或过期。");
      return {
        id,
        codeId: row.code_id,
        created: row.created,
        purgeAt: row.purge_at,
        ...read(row.profile, "profile:" + id),
        image: read(row.photo, "photo:" + id),
        ...read(row.results, "results:" + id),
      };
    },
    remove(id) {
      db.prepare("DELETE FROM records WHERE id=?").run(id);
    },
  };
}
