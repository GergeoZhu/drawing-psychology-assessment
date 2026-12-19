import { z } from "zod";

const coordinate = z.number().min(0).max(1);
const detection = z
  .object({
    label: z.enum([
      "房子",
      "树",
      "人",
      "小路",
      "门",
      "窗",
      "花",
      "太阳",
      "山",
      "船",
      "海",
      "岛屿",
      "灯塔",
      "叶子",
      "云",
      "雨滴",
    ]),
    x: coordinate,
    y: coordinate,
    confidence: z.number().min(0).max(1),
  })
  .strict();
export const responseSchema = z
  .object({ points: z.array(detection).max(24) })
  .strict();
export type Suggestion = z.infer<typeof detection>;
export const service = import.meta.env.VITE_VISION_RECIPIENT?.trim();
export const retention = import.meta.env.VITE_VISION_RETENTION?.trim();

// Optional deployment-owned detector. No credentials or provider configuration in the bundle.
export async function suggest(image: string, signal: AbortSignal) {
  if (
    !service ||
    !retention ||
    (location.protocol !== "https:" &&
      !["localhost", "127.0.0.1"].includes(location.hostname))
  )
    throw new Error("未配置服务");
  const response = await fetch("./api/regions", {
    method: "POST",
    mode: "same-origin",
    redirect: "error",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image }),
    signal,
  });
  if (!response.ok) throw new Error("服务暂不可用");
  const result = responseSchema.parse(await response.json());
  return result.points.filter((item) => item.confidence >= 0.65).slice(0, 8);
}
