export const online = document.documentElement.dataset.server === "yes";
export type Config = {
  enabled: boolean;
  days: number;
  model: string;
  region: "cn" | "global";
};
export class ApiFailure extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export async function api<T>(path: string, input?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api/" + path, {
      method: input ? "POST" : "GET",
      headers: input
        ? { "Content-Type": "application/json", "X-DrawingPsych": "1" }
        : {},
      credentials: "same-origin",
      mode: "same-origin",
      redirect: "error",
      cache: "no-store",
      body: input ? JSON.stringify(input) : undefined,
      signal: AbortSignal.timeout(path === "submit" ? 100000 : 22000),
    });
  } catch {
    throw new ApiFailure(
      0,
      path === "submit"
        ? "连接中断，请用相同资料在本页重试以找回结果。"
        : "无法连接后台，请稍后重试。",
    );
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new ApiFailure(response.status, data?.error || "暂时无法完成操作。");
  return data as T;
}
export function errorText(e: unknown) {
  return e instanceof ApiFailure ? e.message : "暂时无法完成操作，请重试。";
}
