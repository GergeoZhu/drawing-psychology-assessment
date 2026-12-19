import { useRef, useState, useEffect } from "react";
import { Download } from "lucide-react";
import Dialog from "./Dialog";
import { type Entry, dateLabel, titleOf, feedback } from "../lib/journal";

function render(
  canvas: HTMLCanvasElement,
  entry: Entry,
  image: boolean,
  line: string,
) {
  const ctx = canvas.getContext("2d")!;
  function text(value: string, y: number, size: number, max: number) {
    ctx.font = size + 'px "Microsoft YaHei",sans-serif';
    let row = "",
      count = 1;
    for (const letter of value.replace(/\s+/g, " ")) {
      if (ctx.measureText(row + letter).width > 866) {
        if (count === max) {
          ctx.fillText(row + "…", 90, y);
          return;
        }
        ctx.fillText(row, 90, y);
        row = "";
        count++;
        y += size * 1.55;
      }
      row += letter;
    }
    ctx.fillText(row, 90, y);
  }
  ctx.fillStyle = "#f7f4e8";
  ctx.fillRect(0, 0, 1080, 1350);
  ctx.fillStyle = "#1b5849";
  ctx.fillRect(90, 100, 56, 9);
  text("拾画   /   " + dateLabel(entry), 170, 32, 1);
  text(titleOf(entry), 285, 59, 2);
  ctx.fillStyle = "#34483e";
  text(line, image ? 1000 : 520, 42, image ? 4 : 10);
  text("绘画手记     ·     个人记录，仅供自我探索", 1260, 26, 1);
}
export default function ShareCard({
  entry,
  close,
}: {
  entry: Entry;
  close: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [photo, setPhoto] = useState(false);
  const [line, setLine] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const canvas = ref.current!;
    render(canvas, entry, photo, line);
    if (!photo) return;
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(900 / img.width, 510 / img.height);
      const w = img.width * scale,
        h = img.height * scale;
      canvas
        .getContext("2d")!
        .drawImage(img, (1080 - w) / 2, 655 - h / 2, w, h);
      setReady(true);
    };
    img.onerror = () => setPhoto(false);
    img.src = entry.image;
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [entry, photo, line]);
  function save() {
    const link = document.createElement("a");
    link.download = "拾画-分享卡.png";
    link.href = ref.current!.toDataURL();
    link.click();
  }
  return (
    <Dialog title="分享卡预览" close={close}>
      <p>卡片包含日期和标题。只下载预览中的内容，不会自动发布。</p>
      <label>
        摘录
        <select
          value={line}
          onChange={(e) => {
            setReady(false);
            setLine(e.target.value);
          }}
        >
          <option value="">不附文字</option>
          {[
            ...feedback(entry).map((a) => a.answer),
            ...entry.marks.map((m) => m.note).filter(Boolean),
          ].map((t, i) => (
            <option value={t} key={i}>
              {t.slice(0, 22)}
            </option>
          ))}
        </select>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={photo}
          onChange={(e) => {
            setReady(false);
            setPhoto(e.target.checked);
          }}
        />
        附上画作
      </label>
      <canvas className="sharePreview" ref={ref} width={1080} height={1350} />
      <button className="primary" disabled={photo && !ready} onClick={save}>
        <Download />
        下载 PNG
      </button>
    </Dialog>
  );
}
