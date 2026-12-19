import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { makeServer } from "./app.mjs";
import { kimiClient } from "./kimi.mjs";

const env = process.env;
const port = Number(env.PORT || 4317);
const root = fileURLToPath(new URL("../", import.meta.url));
const server = makeServer({
  dist: resolve(root, "dist"),
  folder: resolve(env.DRAWING_DATA_DIR || resolve(root, "data")),
  days: Number(env.RETENTION_DAYS || 90),
  master: env.DATA_KEY,
  adminPassword: env.ADMIN_PASSWORD,
  origin: env.PUBLIC_ORIGIN,
  apiKey: env.MOONSHOT_API_KEY || env.KIMI_API_KEY,
  client: kimiClient({ model: env.KIMI_MODEL, region: env.KIMI_REGION }),
});
server.listen(port, "127.0.0.1", () => {
  const url = env.PUBLIC_ORIGIN || "http://127.0.0.1:" + port;
  console.log("拾画用户端  " + url + "/\n管理后台  " + url + "/admin");
});
