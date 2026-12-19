import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ImagePlus,
  PencilLine,
  RotateCw,
  Upload,
  ShieldCheck,
} from "lucide-react";
import { decode, inspect, normalize } from "../lib/image-utils";
import { makeEntry, themes, type Entry } from "../lib/journal";
import DrawingCanvas from "../components/DrawingCanvas";

export default function DrawingPage({
  theme,
  upload,
  submit,
  active,
  onDirty,
}: {
  theme: number;
  upload: boolean;
  submit: (entry: Entry) => void;
  active: boolean;
  onDirty: (v: boolean) => void;
}) {
  const [mode, setMode] = useState(upload);
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ink, setInk] = useState(false);
  const [dragging, setDragging] = useState(false);
  const version = useRef(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(
    () => () => {
      version.current++;
    },
    [],
  );
  const topic = themes[theme];
  function display(next: HTMLCanvasElement) {
    setPreview(next.toDataURL("image/jpeg", 0.86));
    setPhoto(next);
    onDirty(true);
  }
  async function load(selected?: File) {
    if (!selected) return;
    const ticket = ++version.current;
    setBusy(true);
    setError("");
    try {
      const next = await decode(selected);
      if (ticket === version.current) display(next);
    } catch (e) {
      if (ticket === version.current)
        setError(
          (e instanceof Error ? e.message : "无法读取这张图片。") +
            (photo ? " 已保留上一张预览。" : ""),
        );
    } finally {
      if (ticket === version.current) setBusy(false);
    }
  }
  function next() {
    const target = mode ? photo : canvas.current;
    if (!target || busy || !active) return;
    try {
      const art = inspect(target);
      setError("");
      submit(makeEntry(theme, art));
    } catch (e) {
      setError(e instanceof Error ? e.message : "无法处理这幅画，请重试。");
    }
  }
  return (
    <section className="stage">
      <div className="stageTitle">
        <div>
          <h1>{topic.name}</h1>
          <p>{topic.hint} 不必追求画得像，按自己的节奏来。</p>
        </div>
        <div className="switch">
          <button
            disabled={busy}
            aria-pressed={!mode}
            onClick={() => {
              setMode(false);
              setError("");
            }}
          >
            <PencilLine />
            在线画
          </button>
          <button
            disabled={busy}
            aria-pressed={mode}
            onClick={() => {
              setMode(true);
              setError("");
            }}
          >
            <Upload />
            传画作
          </button>
        </div>
      </div>
      <div className="sheet drawing">
        <div hidden={mode}>
          <DrawingCanvas
            canvasRef={canvas}
            onChange={(v) => {
              setInk(v);
              setError("");
              onDirty(v || !!photo);
            }}
          />
        </div>
        <div hidden={!mode}>
          <input
            ref={file}
            hidden
            type="file"
            accept="image/png,image/jpeg"
            onChange={(e) => {
              void load(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            className={"drop " + (dragging ? "over" : "")}
            disabled={busy}
            onClick={() => file.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void load(e.dataTransfer.files[0]);
            }}
          >
            {preview ? (
              <>
                <img src={preview} alt="画作预览" />
                <span>点击或拖放更换画作</span>
              </>
            ) : (
              <>
                <ImagePlus />
                <strong>
                  {busy ? "正在本机读取…" : "点击选择或拖放一张画作"}
                </strong>
                <span>支持 JPG、PNG，最大 10 MB</span>
                <span>请正对画纸拍摄，避开阴影和个人信息。</span>
              </>
            )}
          </button>
          {photo && (
            <button
              disabled={busy}
              className="textButton"
              onClick={() => {
                display(normalize(photo, true));
                setError("");
              }}
            >
              <RotateCw />
              顺时针旋转
            </button>
          )}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <small>
            <ShieldCheck /> 默认仅在本机处理，保存由你决定
          </small>
          <button
            className="primary"
            disabled={busy || !(mode ? photo : ink)}
            onClick={next}
          >
            观察画面 <ArrowRight />
          </button>
        </div>
      </div>
    </section>
  );
}
