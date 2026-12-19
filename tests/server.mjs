import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";
import { makeServer } from "../server/app.mjs";
import { kimiClient, parseResult } from "../server/kimi.mjs";
import { openStore } from "../server/store.mjs";

const fixtures = () => mkdtempSync(join(tmpdir(), "drawingpsych-"));
const point = { label: "树", x: 0.72, y: 0.46, confidence: 0.89 };
test("reject ungrounded labels and invalid coordinates", () => {
  assert.throws(() =>
    parseResult(JSON.stringify({ points: [{ ...point, label: "心理诊断" }] })),
  );
  assert.throws(() =>
    parseResult(JSON.stringify({ points: [{ ...point, x: 1.01 }] })),
  );
  assert.deepEqual(
    parseResult(JSON.stringify({ points: [{ ...point, extra: "ignored" }] })),
    [point],
  );
});
test("one-time reservation survives restart and deletion, failure releases, duplicate cannot consume twice", () => {
  const folder = fixtures();
  let db = openStore(folder);
  try {
    const raw = db.create({ count: 20, memo: "活动", days: 7 });
    assert.equal(new Set(raw).size, 20);
    const item = {
      code: raw[0].replaceAll("-", ""),
      image: "art",
      profile: { theme: "房树人", nickname: "云朵", contact: "" },
      requestId: randomUUID(),
    };
    const first = db.reserve(item);
    assert.throws(() => db.reserve(item));
    db.release(first);
    const second = db.reserve(item);
    assert.throws(() => db.complete(first, item, { points: [point] }));
    const saved = db.complete(second, item, { points: [point] });
    db.close();
    db = openStore(folder);
    assert.equal(db.reserve(item).cached.id, saved.id);
    assert.throws(() => db.reserve({ ...item, requestId: randomUUID() }));
    const copy = db.detail(saved.id);
    assert.equal(copy.nickname, "云朵");
    assert.equal(copy.image, "art");
    db.remove(saved.id);
    assert.throws(() => db.reserve(item));
    assert.equal(db.records().length, 0);
    assert.equal(db.listCodes().filter((c) => c.state === "used").length, 1);
  } finally {
    db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});

test("admin issues codes, one user submits, stored data is private and Kimi only sees the image", async () => {
  const folder = fixtures();
  let calls = 0,
    fail = false;
  const secret = "test-" + randomUUID();
  const client = kimiClient({
    fetcher: async (url, opts) => {
      assert.equal(opts.headers.Authorization, "Bearer " + secret);
      if (url.endsWith("/models"))
        return Response.json({ data: [{ id: "kimi-k3.1-pro" }] });
      assert.equal(url, "https://api.moonshot.cn/v1/chat/completions");
      const input = JSON.parse(opts.body);
      assert.equal(input.model, "kimi-k3.1-pro");
      assert(
        input.messages[1].content[0].image_url.url.startsWith(
          "data:image/jpeg;base64,",
        ),
      );
      assert(
        !opts.body.includes("松果同学") &&
          !opts.body.includes("找我呀") &&
          !opts.body.includes("私人内容"),
      );
      calls++;
      await new Promise((done) => setTimeout(done, 130));
      if (fail) return new Response("", { status: 429 });
      return Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: { content: JSON.stringify({ points: [point] }) },
          },
        ],
      });
    },
  });
  const server = makeServer({ dist: resolve("dist"), client, folder });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const url = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const errors = [];
    const admin = await browser.newPage({
      viewport: { width: 1360, height: 920 },
    });
    const user = await browser.newPage({
      viewport: { width: 390, height: 850 },
    });
    const shot = async (p, name) => {
      if (process.env.CAPTURE_TESTS)
        await p.screenshot({
          path: join(process.env.CAPTURE_TESTS, name + ".jpg"),
          quality: 88,
          fullPage: true,
        });
    };
    for (const p of [admin, user]) {
      p.on("pageerror", (e) => errors.push(e.message));
      p.setDefaultTimeout(6500);
    }
    const btn = (p, name) => p.getByRole("button", { name, exact: true });
    const tap = async (p, name) => btn(p, name).first().click();
    const api = (path, data) =>
      fetch(
        url + "/api/" + path,
        data
          ? {
              method: "POST",
              headers: {
                origin: url,
                "content-type": "application/json",
                "x-drawingpsych": "1",
              },
              body: JSON.stringify(data),
            }
          : {},
      );
    assert.equal((await api("admin/dashboard")).status, 401);
    await admin.goto(url + "/admin");
    await admin
      .getByPlaceholder("至少 12 个字符")
      .fill("test-password-local-0001");
    await admin.getByLabel("再次输入密码").fill("test-password-local-0001");
    await tap(admin, "设置密码并进入");
    await admin.getByPlaceholder("仅在这里填写", { exact: false }).fill(secret);
    await tap(admin, "验证并保存");
    await admin.getByText("已验证模型访问权限并保存密钥。").waitFor();
    await tap(admin, "发放申请码");
    await admin.getByPlaceholder("例如：周末绘画活动").fill("周末体验 · 测试");
    await tap(admin, "随机生成");
    const codes = (await admin.getByLabel("本批申请码").inputValue()).split(
      "\n",
    );
    assert.equal(codes.length, 5);
    assert.equal(new Set(codes).size, 5);
    await tap(admin, "关闭");
    await admin.locator("tbody tr").first().waitFor();
    await shot(admin, "codes");
    const target = admin
      .locator("tr")
      .filter({ hasText: codes[4].slice(-4) })
      .first();
    await target.getByText("停用").click();
    await target.getByText("已停用").waitFor();
    await user.goto(url);
    await tap(user, "开始画画");
    const box = await user.locator("canvas").first().boundingBox();
    await user.mouse.move(box.x + 40, box.y + 110);
    await user.mouse.down();
    await user.mouse.move(box.x + 140, box.y + 50, { steps: 12 });
    await user.mouse.move(box.x + 180, box.y + 158, { steps: 12 });
    await user.mouse.up();
    await tap(user, "观察画面");
    await tap(user, "使用申请码");
    await user.getByPlaceholder("输入或粘贴", { exact: false }).fill(codes[0]);
    await user.getByPlaceholder("可以使用化名").fill("松果同学");
    await user.getByPlaceholder("方便管理员联系你").fill("找我呀");
    await user.getByPlaceholder("写几句话，或留空…").first().fill("私人内容");
    assert(await btn(user, "提交并识别").isDisabled());
    await user.getByRole("checkbox").check();
    const image = await user.locator(".art img").getAttribute("src");
    const payload = {
      requestId: randomUUID(),
      image,
      nickname: "松果同学",
      contact: "找我呀",
      accepted: true,
      code: codes[1],
      theme: "房树人",
    };
    assert.equal(
      (await api("submit", { ...payload, accepted: false })).status,
      400,
    );
    assert.equal(
      (await api("submit", { ...payload, code: codes[4] })).status,
      409,
    );
    assert.equal(calls, 0);
    await tap(user, "提交并识别");
    await user.getByText("Kimi 识图完成").waitFor();
    await tap(user, "树 · 右侧");
    await tap(user, "确认标记");
    await tap(user, "查看手记");
    await user.getByText("Kimi 候选物件").waitFor();
    assert.equal(
      await user.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    assert.equal(
      (await api("submit", { ...payload, code: codes[0] })).status,
      409,
    );
    assert.equal(calls, 1);
    await tap(admin, "提交记录");
    await tap(admin, "刷新");
    await admin.getByText("松果同学").waitFor();
    await shot(admin, "records");
    await tap(admin, "查看画作");
    await admin.getByText("识别结果 · kimi-k3.1-pro").waitFor();
    assert.equal(await admin.locator("dialog img").getAttribute("src"), image);
    assert(!(await admin.locator("dialog").innerText()).includes("私人内容"));
    admin.once("dialog", (d) => d.accept());
    await tap(admin, "删除记录");
    await admin.getByText("记录已删除，申请码不会恢复。").waitFor();
    assert.equal(
      (await api("submit", { ...payload, code: codes[0] })).status,
      409,
    );
    const concurrent = await Promise.all([
      api("submit", payload),
      api("submit", { ...payload, requestId: randomUUID() }),
    ]);
    assert.deepEqual(concurrent.map((r) => r.status).sort(), [200, 409]);
    assert.equal(calls, 2);
    fail = true;
    assert.equal(
      (await api("submit", { ...payload, code: codes[2] })).status,
      502,
    );
    fail = false;
    assert.equal(
      (await api("submit", { ...payload, code: codes[2] })).status,
      200,
    );
    await tap(admin, "退出");
    await admin.getByText("登录管理后台").waitFor();
    await admin
      .getByPlaceholder("至少 12 个字符")
      .fill("test-password-local-0001");
    await tap(admin, "登录");
    await admin.locator("tbody tr").first().waitFor();
    await admin.setViewportSize({ width: 360, height: 850 });
    assert.equal(
      await admin.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    const db = readFileSync(join(folder, "journal.sqlite"));
    for (const text of [
      secret,
      "松果同学",
      "找我呀",
      codes[3].replaceAll("-", ""),
    ])
      assert.equal(db.includes(text), false);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise((done) => server.close(done));
    rmSync(folder, { recursive: true, force: true });
  }
});
