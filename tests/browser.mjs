import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { preview } from "vite";

// Exercise the production build in an isolated profile. No personal images or external requests.
const offline = process.argv.includes("--offline");
const server = offline
  ? null
  : await preview({ preview: { host: "127.0.0.1", port: 0, open: false } });
const url = offline
  ? pathToFileURL(resolve("dist/DrawingPsych.html")).href
  : server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const errors = [];
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  await context.route("**/*", (route) => {
    const req = route.request();
    if (!req.url().startsWith(url) && !req.url().startsWith("data:")) {
      errors.push(req.url());
      return route.abort();
    }
    return route.continue();
  });
  const p = await context.newPage();
  p.setDefaultTimeout(4500);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const tap = (name) => btn(name).click();
  const text = (s) => p.getByText(s, { exact: true });
  const fits = async () =>
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
  await p.goto(url);
  await text("开始画画").waitFor();
  assert(await p.locator("figure img").evaluate((img) => img.naturalWidth > 0));
  for (const width of [360, 390, 768, 1280]) {
    await p.setViewportSize({ width, height: 844 });
    await fits();
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => {
    localStorage.setItem("drawing_analysis_image", "old");
    localStorage.setItem("drawing_analysis_result", "old");
  });
  await p.reload();
  await tap("开始画画");
  assert.equal(
    await p.evaluate(() => localStorage.getItem("drawing_analysis_image")),
    null,
  );
  const canvas = p.locator("canvas").first();
  const box = await canvas.boundingBox();
  const line = async (x, y) =>
    p.mouse.move(box.x + x * box.width, box.y + y * box.height, { steps: 6 });
  await line(0.1, 0.6);
  await p.mouse.down();
  await line(0.2, 0.25);
  await line(0.55, 0.73);
  await line(0.8, 0.31);
  await p.mouse.up();
  await tap("撤销");
  assert(await btn("观察画面").isDisabled());
  await tap("重做");
  await tap("观察画面");
  await text("看看画里的细节").waitFor();
  await fits();
  await p.locator(".art img").click();
  await tap("房子");
  await p.locator("textarea").first().fill("夕阳下的红屋顶");
  await tap("确认标记");
  await tap("平静");
  await p
    .getByPlaceholder("写几句话，或留空…")
    .first()
    .fill("我听见风吹过树梢。");
  await p.getByPlaceholder("房树人", { exact: true }).fill("傍晚");
  await tap("查看手记");
  await text("夕阳下的红屋顶").waitFor();
  await fits();
  await p.goBack();
  await text("看看画里的细节").waitFor();
  await tap("查看手记");
  await text("夕阳下的红屋顶").waitFor();
  await tap("分享卡");
  assert.equal(await p.locator("dialog input").isChecked(), false);
  await p.locator("dialog input").check();
  const download = p.waitForEvent("download");
  await tap("下载 PNG");
  assert((await download).suggestedFilename().endsWith(".png"));
  await tap("关闭");
  await p.getByLabel("隐藏画作", { exact: false }).check();
  assert.equal(await p.locator(".record img").count(), 0);
  await p.emulateMedia({ media: "print" });
  assert.equal(await p.locator("header").isVisible(), false);
  await p.emulateMedia({ media: "screen" });
  await tap("保存到本机");
  await text("已保存至本机").waitFor();
  await tap("结束本次探索");
  await tap("上传画作");
  const upload = async (kind) => {
    const data = await p.evaluate((kind) => {
      const v = document.createElement("canvas");
      v.width = v.height = kind === "noise" ? 1250 : 300;
      const g = v.getContext("2d");
      if (kind === "noise") {
        const data = g.createImageData(1250, 1250);
        for (let i = 0; i < data.data.length; i += 4) {
          for (let j = 0; j < 3; j++) data.data[i + j] = Math.random() * 256;
          data.data[i + 3] = 255;
        }
        g.putImageData(data, 0, 0);
      } else {
        g.fillStyle = kind;
        g.fillRect(0, 0, 300, 300);
      }
      return v.toDataURL().split(",")[1];
    }, kind);
    const buffer = Buffer.from(data, "base64");
    if (kind === "noise") assert(buffer.length > 5 * 1024 * 1024);
    await p
      .locator("[type=file]")
      .setInputFiles({ name: kind + ".png", mimeType: "image/png", buffer });
    await btn("顺时针旋转").waitFor();
    await tap("观察画面");
  };
  await upload("gray");
  await p.getByRole("alert").waitFor();
  await upload("noise");
  await text("看看画里的细节").waitFor();
  assert.equal(await text("夕阳下的红屋顶").count(), 0);
  await tap("查看手记");
  await tap("保存到本机");
  await text("已保存至本机").waitFor();
  await tap("我的画册");
  await p.locator(".saved").first().waitFor();
  assert.equal(await p.locator(".saved").count(), 2);
  await p.getByLabel("加入对比").first().check();
  await p.getByLabel("加入对比").last().check();
  await tap("并排回顾 2/2");
  await text("两幅画，两段时光").waitFor();
  await fits();
  await tap("返回画册");
  await tap("删除 傍晚");
  await btn("删除 傍晚").waitFor({ state: "detached" });
  await tap("全部删除");
  await text("留一页给今天").waitFor();
  await p.reload();
  await tap("我的画册");
  await text("留一页给今天").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    offline ? "offline" : "hosted",
    "drawing, upload, marks, history, export, archive, privacy, mobile",
  );
} finally {
  await browser.close();
  if (server) await server.close();
}
