import { build } from "vite";
import { mkdir, writeFile } from "node:fs/promises";

// Always produce a local-only edition, even when the hosted build has an optional detector.
const { output } = await build({
  define: {
    "import.meta.env.VITE_VISION_RECIPIENT": "undefined",
    "import.meta.env.VITE_VISION_RETENTION": "undefined",
  },
  build: { write: false, assetsInlineLimit: Infinity },
});
const html = output.find((o) => o.fileName === "index.html").source;
const js = output.find((o) => o.type === "chunk" && o.isEntry).code;
const css = output.find((o) => o.fileName.endsWith(".css")).source;
if (output.length !== 3)
  throw Error("Check for unbundled resources before distributing this file.");
const bundled = html
  .replace(
    /<script type="module"[^>]+><\/script>/,
    () =>
      '<script type="module">' +
      js.replace(/<\/script/gi, "<\\/script") +
      "</script>",
  )
  .replace(/<link rel="stylesheet"[^>]+>/, () => "<style>" + css + "</style>");
await mkdir("dist", { recursive: true });
await writeFile("dist/DrawingPsych.html", bundled);
