import { useRef, useState, useLayoutEffect, type PointerEvent } from "react";
import { Pencil, Eraser, Undo2, Redo2, Trash2, Download } from "lucide-react";

type Dot = [number, number];
type Stroke = { color: string; size: number; dots: Dot[] };
const colors = [
  "#273935",
  "#477e5a",
  "#1f7990",
  "#5462aa",
  "#ab668d",
  "#d45941",
  "#eba431",
  "#805335",
];
const names = ["墨黑", "叶绿", "湖蓝", "靛蓝", "紫红", "朱红", "金黄", "棕色"];
const WIDTH = 1440,
  HEIGHT = 960;

function paint(ctx: CanvasRenderingContext2D, s: Stroke, start: number) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = s.size;
  ctx.strokeStyle = ctx.fillStyle = s.color;
  ctx.beginPath();
  const [x, y] = s.dots[start];
  if (s.dots.length === 1) {
    ctx.arc(x, y, s.size / 2, 0, 2 * Math.PI);
    ctx.fill();
  } else {
    ctx.moveTo(x, y);
    for (let i = start + 1; i < s.dots.length; i++) ctx.lineTo(...s.dots[i]);
    ctx.stroke();
  }
}

export default function DrawingCanvas({
  onChange,
  canvasRef,
}: {
  onChange: (hasInk: boolean) => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
}) {
  const [color, setColor] = useState(colors[0]);
  const [size, setSize] = useState(6);
  const [erase, setErase] = useState(false);
  const [done, setDone] = useState<Stroke[]>([]);
  const [redo, setRedo] = useState<Stroke[]>([]);
  const active = useRef<{ pointer: number; stroke: Stroke } | null>(null);
  const [drawing, setDrawing] = useState(false);
  useLayoutEffect(() => {
    const ctx = canvasRef.current!.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    for (const s of done) paint(ctx, s, 0);
  }, [done, canvasRef]);
  function update(next: Stroke[]) {
    setDone(next);
    onChange(next.length > 0);
  }
  function draw(e: PointerEvent<HTMLCanvasElement>) {
    const current = active.current;
    if (!current || current.pointer !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const { stroke } = current;
    const start = Math.max(0, stroke.dots.length - 1);
    stroke.dots.push([
      ((e.clientX - rect.left) * WIDTH) / rect.width,
      ((e.clientY - rect.top) * HEIGHT) / rect.height,
    ]);
    paint(e.currentTarget.getContext("2d")!, stroke, start);
  }
  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (e.button !== 0 || active.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    active.current = {
      pointer: e.pointerId,
      stroke: {
        color: erase ? "white" : color,
        size: erase ? size * 4 : size,
        dots: [],
      },
    };
    setDrawing(true);
    draw(e);
  }
  function finish(e: PointerEvent<HTMLCanvasElement>) {
    if (active.current?.pointer !== e.pointerId) return;
    const s = active.current.stroke;
    active.current = null;
    setDrawing(false);
    update([...done, s]);
    setRedo([]);
  }
  function download() {
    const a = document.createElement("a");
    a.href = canvasRef.current!.toDataURL();
    a.download = "拾画-画作.png";
    a.click();
  }
  return (
    <>
      <div className="tools">
        <button
          className="icon"
          aria-label="画笔"
          aria-pressed={!erase}
          onClick={() => setErase(false)}
        >
          <Pencil />
        </button>
        <button
          className="icon"
          aria-label="橡皮擦"
          aria-pressed={erase}
          onClick={() => setErase(true)}
        >
          <Eraser />
        </button>
        <input
          aria-label="笔画粗细"
          type="range"
          min={2}
          max={32}
          value={size}
          onChange={(e) => setSize(Number(e.target.value))}
        />
        <div className="swatches">
          {colors.map((c, i) => (
            <button
              key={c}
              aria-label={names[i]}
              style={{ background: c }}
              aria-pressed={!erase && c === color}
              onClick={() => {
                setErase(false);
                setColor(c);
              }}
            />
          ))}
        </div>
        <div className="row">
          <button
            className="icon"
            aria-label="撤销"
            disabled={!done.length || drawing}
            onClick={() => {
              setRedo([...redo, done[done.length - 1]]);
              update(done.slice(0, -1));
            }}
          >
            <Undo2 />
          </button>
          <button
            className="icon"
            aria-label="重做"
            disabled={!redo.length || drawing}
            onClick={() => {
              update([...done, redo[redo.length - 1]]);
              setRedo(redo.slice(0, -1));
            }}
          >
            <Redo2 />
          </button>
          <button
            className="icon"
            aria-label="清空画板"
            disabled={!done.length || drawing}
            onClick={() => {
              if (confirm("清空整张画板？")) {
                update([]);
                setRedo([]);
              }
            }}
          >
            <Trash2 />
          </button>
          <button
            className="icon"
            aria-label="下载画作"
            disabled={!done.length || drawing}
            onClick={download}
          >
            <Download />
          </button>
        </div>
      </div>
      <div className="pad">
        <canvas
          aria-label="在线画板"
          ref={canvasRef}
          width={WIDTH}
          height={HEIGHT}
          onPointerDown={start}
          onPointerMove={draw}
          onPointerUp={finish}
          onPointerCancel={finish}
          onLostPointerCapture={finish}
        />
        {!drawing && !done.length && <span>从第一笔开始</span>}
      </div>
    </>
  );
}
