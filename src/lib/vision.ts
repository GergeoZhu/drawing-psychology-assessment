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
export function regionName(p: { x: number; y: number }) {
  return [
    "左上",
    "上方",
    "右上",
    "左侧",
    "中央",
    "右侧",
    "左下",
    "下方",
    "右下",
  ][Math.min(2, Math.floor(p.x * 3)) + Math.min(2, Math.floor(p.y * 3)) * 3];
}
