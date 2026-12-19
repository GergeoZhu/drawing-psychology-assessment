import { test, expect } from "vitest";
import { measure } from "../src/lib/image-utils";
import { describe, feedback, makeEntry } from "../src/lib/journal";
import { responseSchema } from "../src/lib/vision";

function picture(shade: number, alpha = 255) {
  const pixels = new Uint8ClampedArray(300 * 300 * 4).fill(shade);
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = alpha;
  return pixels;
}

test.each([0, 128, 238, 255])("reject blank image %i", (shade) => {
  expect(() => measure(picture(shade), 300, 300)).toThrow();
});
test("ignore invisible pixels", () => {
  const p = picture(0, 0);
  for (let i = 0; i < p.length; i += 16) p[i] = 255;
  expect(() => measure(p, 300, 300)).toThrow();
});
test("reject a single horizontal line", () => {
  const p = picture(255);
  for (let x = 0; x < 300; x++)
    p.fill(0, 4 * (300 * 100 + x), 4 * (300 * 100 + x) + 3);
  expect(() => measure(p, 300, 300)).toThrow();
});
function sample() {
  const p = picture(255);
  for (let y = 10; y < 80; y++)
    for (let x = 210; x < 290; x++) p.set([0, 72, 190, 255], 4 * (y * 300 + x));
  return measure(p, 300, 300);
}
test("measure a blue patch without inventing semantic content", () => {
  const stats = sample();
  expect(stats).toEqual(sample());
  expect(stats.focus).toBe("右上方");
  expect(stats.colors).toEqual(["蓝"]);
  expect(describe(stats)).not.toMatch(/房子|人格|依恋|焦虑|树木/);
});
test("every new picture starts with empty annotations and independent identity", () => {
  const art = { image: "data:image/jpeg;base64,AA", stats: sample() };
  const a = makeEntry(0, art);
  a.answers[0] = "一棵树";
  a.marks.push({ label: "树", x: 0.3, y: 0.5, note: "" });
  const b = makeEntry(0, art);
  expect(b.id).not.toBe(a.id);
  expect(feedback(a)).toHaveLength(1);
  expect(feedback(b)).toEqual([]);
  expect(b.marks).toEqual([]);
});
test("detector accepts only visual labels and valid positions", () => {
  const point = { label: "树", x: 0.4, y: 0.54, confidence: 0.92 };
  expect(responseSchema.safeParse({ points: [point] }).success).toBe(true);
  for (const change of [
    { x: -1 },
    { confidence: 2 },
    { label: "人格推断" },
    { opinion: "诊断" },
  ]) {
    expect(
      responseSchema.safeParse({ points: [{ ...point, ...change }] }).success,
    ).toBe(false);
  }
});
