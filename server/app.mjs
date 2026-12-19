import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { openStore, hash } from "./store.mjs";
import { kimiClient } from "./kimi.mjs";
import { submission, requireThat, Problem, field } from "./validation.mjs";

async function body(req, max) {
  requireThat(
    req.headers["content-type"]?.split(";")[0] === "application/json",
    415,
  );
  requireThat(
    !(Number(req.headers["content-length"]) > max),
    413,
    "提交内容过大。",
  );
  const parts = [];
  let bytes = 0;
  for await (const part of req) {
    bytes += part.length;
    requireThat(bytes <= max, 413, "提交内容过大。");
    parts.push(part);
  }
  try {
    const data = JSON.parse(Buffer.concat(parts).toString("utf8"));
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch {
    /* Invalid JSON */
  }
  throw new Problem(400, "没有收到有效资料。");
}
function json(res, data, status = 200) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}
function serveFile(path, res, dist) {
  if (path === "/" || path === "/index.html" || path === "/admin") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(
      readFileSync(join(dist, "index.html"), "utf8").replace(
        "<html ",
        '<html data-server="yes" ',
      ),
    );
    return;
  }
  const asset = path.match(/^\/assets\/([\w.-]+\.(js|css|webp))$/);
  requireThat(asset, 404, "找不到页面。");
  const mime = {
    js: "text/javascript; charset=utf-8",
    css: "text/css; charset=utf-8",
    webp: "image/webp",
  };
  res.setHeader("Content-Type", mime[asset[2]]);
  res.end(readFileSync(join(dist, "assets", asset[1])));
}

export function makeServer({
  dist,
  folder,
  master,
  days = 90,
  apiKey,
  adminPassword,
  origin,
  client = kimiClient(),
}) {
  const secure = !!origin;
  if (
    secure &&
    (new URL(origin).origin !== origin ||
      !origin.startsWith("https://") ||
      !adminPassword ||
      !master)
  )
    throw Error(
      "外网运行需设置 HTTPS PUBLIC_ORIGIN、ADMIN_PASSWORD 和 DATA_KEY。",
    );
  if (!Number.isInteger(days) || days < 1 || days > 3650)
    throw Error("保留天数须为 1 到 3650 的整数。");
  if (
    (resolve(folder) + sep)
      .toLowerCase()
      .startsWith((resolve(dist) + sep).toLowerCase())
  )
    throw Error("数据目录不能放在 dist 里。");
  const store = openStore(folder, master, days);
  const credential = adminPassword ? store.password(adminPassword) : null;
  const key = () => apiKey || store.get("kimi");
  const sessions = new Map(),
    limits = new Map();
  let concurrent = 0;
  const timer = setInterval(() => {
    store.cleanup();
    for (const [s, t] of sessions) if (t < Date.now()) sessions.delete(s);
    for (const [s, b] of limits) if (b.until < Date.now()) limits.delete(s);
  }, 60000);
  timer.unref();
  const cookieName = secure ? "__Host-dp" : "dp_admin";
  function cookie(value, ttl) {
    return (
      cookieName +
      "=" +
      value +
      "; Path=/; SameSite=Strict; HttpOnly; Max-Age=" +
      ttl +
      (secure ? "; Secure" : "")
    );
  }
  function checkLimit(k, max, seconds) {
    const item = limits.get(k);
    if (!item || item.until < Date.now())
      limits.set(k, { count: 1, until: Date.now() + seconds * 1000 });
    else requireThat(++item.count <= max, 429, "操作过于频繁，请稍后再试。");
  }
  const server = createServer(
    { requestTimeout: 30000, headersTimeout: 15000 },
    async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
      );
      try {
        const host = req.headers.host || "";
        const expected = origin || "http://" + host;
        requireThat(
          secure
            ? host === new URL(origin).host
            : /^(?:127\.0\.0\.1|localhost):\d+$/.test(host) &&
                req.socket.remoteAddress === "127.0.0.1",
          403,
        );
        const path = req.url.split("?")[0],
          post = req.method === "POST";
        requireThat(req.method === "GET" || post, 405);
        if (!path.startsWith("/api/")) {
          requireThat(!post, 405);
          return serveFile(path, res, dist);
        }
        requireThat(
          !req.headers["sec-fetch-site"] ||
            req.headers["sec-fetch-site"] === "same-origin",
          403,
        );
        if (post)
          requireThat(
            req.headers.origin === expected &&
              req.headers["x-drawingpsych"] === "1",
            403,
            "请从本站页面操作。",
          );
        // Only the configured reverse proxy may overwrite X-Real-IP in HTTPS mode.
        const ip = secure
          ? String(req.headers["x-real-ip"] || req.socket.remoteAddress).slice(
              0,
              64,
            )
          : req.socket.remoteAddress;
        const sid = hash(
          (req.headers.cookie || "")
            .split(";")
            .map((c) => c.trim())
            .find((c) => c.startsWith(cookieName + "="))
            ?.slice(cookieName.length + 1) || "",
        );
        const authenticated = (sessions.get(sid) || 0) > Date.now();
        const hasAdmin = !!(credential || store.get("admin"));
        const config = {
          enabled: !!key() && hasAdmin,
          days,
          model: client.model,
          region: client.region,
        };
        if (path === "/api/config" && !post) return json(res, config);
        if (path === "/api/admin/session" && !post)
          return json(res, { authenticated, setup: !hasAdmin, ...config });
        if (path === "/api/admin/login" && post) {
          checkLimit("login" + ip, 10, 300);
          const { password, setup } = await body(req, 2048);
          if (setup === true) {
            requireThat(!secure && !hasAdmin, 409, "管理员已初始化。");
            store.init(password);
          } else
            requireThat(
              store.valid(password, credential || store.get("admin")),
              401,
              "管理员密码不正确。",
            );
          const token = randomBytes(32).toString("hex");
          sessions.delete(sid);
          sessions.set(hash(token), Date.now() + 8 * 3600 * 1000);
          res.setHeader("Set-Cookie", cookie(token, 28800));
          return json(res, { ok: true });
        }
        if (path === "/api/submit" && post) {
          requireThat(
            config.enabled,
            503,
            "管理员尚未开通 Kimi 识别，申请码未使用。",
          );
          checkLimit("submit" + ip, 24, 60);
          requireThat(concurrent < 6, 429, "当前提交较多，请稍后再试。");
          concurrent++;
          try {
            const data = submission(await body(req, 6 * 1024 * 1024 + 4096));
            const lease = store.reserve(data);
            if (lease.cached) return json(res, lease.cached);
            try {
              const points = await client.analyze(key(), data.image);
              requireThat(
                points.length,
                422,
                "没有识别到清晰物件，申请码已退回。请换一张画作再试。",
              );
              const result = store.complete(lease, data, {
                points,
                model: client.model,
                consent: "submit-v1",
                days,
              });
              return json(res, result);
            } catch (error) {
              store.release(lease);
              if (error instanceof Problem && error.status === 422) throw error;
              throw new Problem(
                502,
                "本次识别未完成，申请码未扣除。请稍后重试或联系管理员。",
              );
            }
          } finally {
            concurrent--;
          }
        }
        requireThat(authenticated, 401, "请先登录管理后台。");
        if (path === "/api/admin/logout" && post) {
          sessions.delete(sid);
          res.setHeader("Set-Cookie", cookie("", 0));
          return json(res, { ok: true });
        }
        if (path === "/api/admin/dashboard" && !post) {
          store.cleanup();
          return json(res, {
            codes: store.listCodes(),
            records: store.records(),
            ...config,
            managedKey: !!apiKey,
          });
        }
        const record = path.match(/^\/api\/admin\/records\/([a-f0-9-]{36})$/);
        if (record && !post) return json(res, store.detail(record[1]));
        requireThat(post, 404);
        const input = await body(req, 8192);
        if (path === "/api/admin/create")
          return json(res, { codes: store.create(input) });
        if (path === "/api/admin/key") {
          requireThat(!apiKey, 409, "请通过服务器环境变量管理密钥。");
          if (input.clear === true) store.put("kimi", null);
          else {
            const secret = field(input.secret, 512);
            requireThat(
              secret.length >= 16 && !/\s/.test(secret),
              400,
              "请检查 API Key 格式。",
            );
            await client.verify(secret);
            store.put("kimi", secret);
          }
          return json(res, { ok: true });
        }
        if (path === "/api/admin/verify") {
          requireThat(key(), 400, "还未配置密钥。");
          await client.verify(key());
          return json(res, { ok: true });
        }
        const id = field(input.id, 36);
        if (path === "/api/admin/reveal")
          return json(res, { code: store.reveal(id) });
        if (path === "/api/admin/toggle") store.toggle(id, input.disabled);
        else if (path === "/api/admin/delete") store.remove(id);
        else throw new Problem(404, "找不到接口。");
        return json(res, { ok: true });
      } catch (e) {
        if (!res.headersSent)
          json(
            res,
            {
              error:
                e instanceof Problem
                  ? e.message
                  : "服务器处理失败，请稍后再试。",
            },
            e instanceof Problem ? e.status : 500,
          );
        else res.end();
      }
    },
  );
  server.on("close", () => {
    clearInterval(timer);
    store.close();
  });
  return server;
}
