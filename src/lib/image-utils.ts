export type Point = { x: number; y: number };
export type Observation = {
  focus: string;
  colors: string[];
  regions: Point[];
};

const names = ["红", "橙", "黄", "绿", "青", "蓝", "紫", "粉"];
function hue(r: number, g: number, b: number) {
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    diff = max - min;
  if (diff < 38 || max < 65 || diff / max < 0.22) return "灰黑";
  const h =
    (360 +
      60 *
        (max === r
          ? (g - b) / diff
          : max === g
            ? 2 + (b - r) / diff
            : 4 + (r - g) / diff)) %
    360;
  const index = [18, 42, 72, 158, 196, 255, 304, 345].findIndex(
    (limit) => h < limit,
  );
  return names[Math.max(0, index)];
}

// Measure contrasts in a white-composited thumbnail. These numbers do not score a person.
export function measure(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): Observation {
  const grid = new Float64Array(9);
  const colors = new Map<string, number>();
  const luma = new Float32Array(width * height);
  let low = 255,
    high = 0,
    edges = 0;
  let left = width,
    right = 0,
    top = height,
    bottom = 0;
  for (let i = 0; i < luma.length; i++) {
    const offset = 4 * i;
    const a = pixels[offset + 3] / 255;
    const composite = (v: number) => 255 - (255 - v) * a;
    const r = composite(pixels[offset]),
      g = composite(pixels[offset + 1]),
      b = composite(pixels[offset + 2]);
    const light = (r * 3 + g * 6 + b) / 10;
    luma[i] = light;
    low = Math.min(low, light);
    high = Math.max(high, light);
    const x = i % width,
      y = Math.floor(i / width);
    const jump = Math.max(
      x ? Math.abs(light - luma[i - 1]) : 0,
      y ? Math.abs(light - luma[i - width]) : 0,
    );
    if (jump >= 9) {
      grid[Math.floor((x * 3) / width) + 3 * Math.floor((y * 3) / height)] +=
        Math.min(80, jump);
      edges++;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    if (light < 238) {
      const name = hue(r, g, b);
      colors.set(name, (colors.get(name) ?? 0) + 1);
    }
  }
  if (
    high - low < 26 ||
    edges < Math.max(30, width * height * 0.0018) ||
    right - left < width * 0.045 ||
    bottom - top < height * 0.045
  ) {
    throw new Error("暂时看不清画面细节。请补充几笔，或在光线均匀处重新拍摄。");
  }
  const sorted = Array.from(grid, (weight, index) => ({ weight, index })).sort(
    (a, b) => b.weight - a.weight,
  );
  const focus = [
    "左上方",
    "上方",
    "右上方",
    "左侧",
    "中央",
    "右侧",
    "左下方",
    "下方",
    "右下方",
  ][sorted[0].index];
  // Suggest grid centres only. Users decide whether any point has meaning.
  const regions = sorted
    .filter((cell) => cell.weight >= sorted[0].weight * 0.28)
    .slice(0, 3)
    .map(({ index }) => ({
      x: ((index % 3) + 0.5) / 3,
      y: (Math.floor(index / 3) + 0.5) / 3,
    }));
  return {
    focus,
    regions,
    colors: Array.from(colors)
      .filter(([, n]) => n >= width * height * 0.0005)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name]) => name),
  };
}

export const limit = 10 * 1024 * 1024;
export async function decode(file: File) {
  if (file.size > limit) throw new Error("图片超过 10 MB，请先缩小后再试。");
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
  if (!png && !(bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255))
    throw new Error("请选择 JPG 或 PNG 图片。");
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  }).catch(() => {
    throw new Error("图片无法打开，请换一张完整的 JPG 或 PNG。");
  });
  try {
    if (
      bitmap.width * bitmap.height > 50_000_000 ||
      Math.min(bitmap.width, bitmap.height) < 48 ||
      Math.max(bitmap.width, bitmap.height) >
        6 * Math.min(bitmap.width, bitmap.height)
    )
      throw new Error(
        "请使用 5000 万像素以内、短边至少 48 像素、长宽比不超过 6:1 的图片。",
      );
    return normalize(bitmap);
  } finally {
    bitmap.close();
  }
}

export function normalize(
  source: ImageBitmap | HTMLCanvasElement,
  rotate = false,
) {
  const { width, height } = source;
  const scale = Math.min(1, 1600 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round((rotate ? height : width) * scale);
  canvas.height = Math.round((rotate ? width : height) * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (rotate) {
    ctx.translate(canvas.width, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.drawImage(
    source,
    0,
    0,
    rotate ? canvas.height : canvas.width,
    rotate ? canvas.width : canvas.height,
  );
  return canvas;
}

export function inspect(canvas: HTMLCanvasElement) {
  const sample = document.createElement("canvas");
  const ratio = Math.min(1, 400 / Math.max(canvas.width, canvas.height));
  sample.width = Math.round(canvas.width * ratio);
  sample.height = Math.round(canvas.height * ratio);
  const ctx = sample.getContext("2d")!;
  ctx.drawImage(canvas, 0, 0, sample.width, sample.height);
  const stats = measure(
    ctx.getImageData(0, 0, sample.width, sample.height).data,
    sample.width,
    sample.height,
  );
  const image = canvas.toDataURL("image/jpeg", 0.92);
  if (!image.startsWith("data:image/jpeg;base64,"))
    throw new Error("无法处理这幅画，请缩小后重试。");
  return { image, stats };
}
