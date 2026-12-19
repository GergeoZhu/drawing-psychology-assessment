import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Check,
  Plus,
  Trash2,
  MapPin,
  ScanEye,
} from "lucide-react";
import {
  themes,
  describe,
  questions,
  askAbout,
  type Entry,
  type Mark,
} from "../lib/journal";
import { service, retention, suggest, type Suggestion } from "../lib/vision";
import Artwork from "../components/Artwork";

const positions = [
  "左上",
  "上方",
  "右上",
  "左侧",
  "中央",
  "右侧",
  "左下",
  "下方",
  "右下",
];
const regionName = (m: { x: number; y: number }) =>
  positions[
    Math.min(2, Math.floor(m.x * 3)) + Math.min(2, Math.floor(m.y * 3)) * 3
  ];
export default function ReflectPage({
  entry,
  change,
  back,
  finish,
}: {
  entry: Entry;
  change: (v: Entry) => void;
  back: () => void;
  finish: () => void;
}) {
  const [draft, setDraft] = useState<Mark>();
  const [editing, setEditing] = useState(-1);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [message, setMessage] = useState("");
  const [focus, setFocus] = useState(false);
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  const editor = useRef<HTMLDivElement>(null);
  useEffect(
    () => () => {
      request.current?.abort();
    },
    [],
  );
  const topic = themes[entry.theme];
  function edit(v: Mark, index = -1) {
    if (
      draft &&
      index !== editing &&
      (draft.note || draft.label) &&
      !confirm("放弃正在编辑的标记？")
    )
      return;
    setDraft(v);
    setEditing(index);
    requestAnimationFrame(() =>
      editor.current?.scrollIntoView({ block: "nearest" }),
    );
  }
  function cancel() {
    setDraft(undefined);
    setEditing(-1);
  }
  function confirmMark() {
    if (!draft?.label.trim()) return;
    const marks = entry.marks.slice();
    marks[editing < 0 ? marks.length : editing] = {
      ...draft,
      label: draft.label.trim(),
      note: draft.note.trim(),
    };
    change({ ...entry, marks });
    cancel();
  }
  async function detect() {
    if (
      !confirm(
        "只发送当前处理后的画面给“" +
          service +
          "”。保留规则：" +
          retention +
          "。可能含有手写信息，请检查后再同意。本次是否发送？",
      )
    )
      return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setMessage("");
    setSuggestions([]);
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const points = await suggest(entry.image, controller.signal);
      if (!controller.signal.aborted) {
        setSuggestions(points);
        setMessage(
          points.length
            ? "选择建议并确认后才会加入手记。"
            : "未识别到明确对象，仍可手动标记。",
        );
      }
    } catch {
      setMessage("未取得可靠结果，请直接在图上标记。");
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }
  return (
    <section className="stage">
      <div className="stageTitle">
        <div>
          <h1>看看画里的细节</h1>
          <p>点一下画面，记录在意的地方。所有标记和问题都可以跳过。</p>
        </div>
      </div>
      <div className="columns">
        <div className="sticky">
          <div className="sheet">
            <Artwork
              showFocus={focus}
              entry={entry}
              active={editing}
              pending={draft}
              point={(p) =>
                edit(
                  {
                    ...draft,
                    label: draft?.label ?? "",
                    note: draft?.note ?? "",
                    ...p,
                  },
                  editing,
                )
              }
              select={(i) => edit(entry.marks[i], i)}
            />
            <div className="readout">
              <h3>
                <ScanEye />
                画面观察 · 本机计算
              </h3>
              <p>{describe(entry.stats)}</p>
              <small>明暗和颜色会受拍摄光线影响，仅用于寻找细节。</small>
              <button
                className="textButton"
                aria-pressed={focus}
                onClick={() => setFocus(!focus)}
              >
                {focus ? "收起九宫格" : "查看明暗集中区域"}
              </button>
            </div>
          </div>
        </div>
        <div className="stack">
          <div className="sheet">
            <h2>
              <MapPin />
              我的标记 <small>{entry.marks.length} / 12</small>
            </h2>
            <div className="stack compact">
              {entry.marks.map((m, i) => (
                <div key={i} className="markRow">
                  <button onClick={() => edit(m, i)}>
                    <b>{i + 1}</b>
                    {m.label}
                    <small>{regionName(m)}</small>
                  </button>
                  <button
                    className="icon"
                    aria-label={"删除 " + m.label}
                    onClick={() => {
                      change({
                        ...entry,
                        marks: entry.marks.filter((_, n) => n !== i),
                      });
                      cancel();
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </div>
            {draft ? (
              <div className="stack compact" ref={editor}>
                <label>
                  标记名称
                  <input
                    autoFocus
                    maxLength={24}
                    placeholder="例如：院子里的小狗"
                    value={draft.label}
                    onChange={(e) =>
                      setDraft({ ...draft, label: e.target.value })
                    }
                  />
                </label>
                <div className="chips">
                  {topic.tags.map((tag) => (
                    <button
                      key={tag}
                      onClick={() => setDraft({ ...draft, label: tag })}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
                <label>
                  {askAbout(draft.label.trim())}
                  <textarea
                    value={draft.note}
                    maxLength={240}
                    onChange={(e) =>
                      setDraft({ ...draft, note: e.target.value })
                    }
                  />
                </label>
                <details>
                  <summary>调整标记位置 · {regionName(draft)}</summary>
                  {(["x", "y"] as const).map((axis) => (
                    <label key={axis}>
                      {axis === "x" ? "水平位置" : "垂直位置"}
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(draft[axis] * 100)}
                        onChange={(e) =>
                          setDraft({ ...draft, [axis]: +e.target.value / 100 })
                        }
                      />
                    </label>
                  ))}
                </details>
                {editing < 0 && entry.marks.length >= 12 && (
                  <small>标记已满，请先删除一个。</small>
                )}
                <div className="row">
                  <button
                    className="primary"
                    disabled={
                      !draft.label.trim() ||
                      (editing < 0 && entry.marks.length >= 12)
                    }
                    onClick={confirmMark}
                  >
                    <Check />
                    确认标记
                  </button>
                  <button className="textButton" onClick={cancel}>
                    取消
                  </button>
                </div>
              </div>
            ) : (
              entry.marks.length < 12 && (
                <>
                  <p>从明暗变化较多的区域开始，或直接点画面。</p>
                  <div className="chips">
                    {entry.stats.regions.map((p) => (
                      <button
                        key={regionName(p)}
                        onClick={() => edit({ ...p, label: "", note: "" })}
                      >
                        <Plus />
                        {regionName(p)}
                      </button>
                    ))}
                  </div>
                  {service && retention && (
                    <div>
                      <button
                        className="textButton"
                        disabled={busy}
                        onClick={detect}
                      >
                        {busy ? "正在识别…" : "可选 · 联网识别画中物件"}
                      </button>
                      <p role="status">{message}</p>
                      <div className="chips">
                        {suggestions.map((p, i) => (
                          <button
                            key={i}
                            onClick={() =>
                              edit({ x: p.x, y: p.y, label: p.label, note: "" })
                            }
                          >
                            {p.label}？ · {regionName(p)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )
            )}
          </div>
          <div className="sheet stack">
            <h2>此刻的我</h2>
            <div className="chips">
              {["平静", "轻快", "期待", "疲惫", "紧张", "说不清"].map((m) => (
                <button
                  key={m}
                  aria-pressed={entry.mood === m}
                  onClick={() =>
                    change({ ...entry, mood: entry.mood === m ? "" : m })
                  }
                >
                  {m}
                </button>
              ))}
            </div>
            {questions(entry).map((q, i) => (
              <label key={q}>
                {q}
                <textarea
                  maxLength={600}
                  placeholder="写几句话，或留空…"
                  value={entry.answers[i]}
                  onChange={(e) =>
                    change({
                      ...entry,
                      answers: entry.answers.map((a, j) =>
                        j === i ? e.target.value : a,
                      ),
                    })
                  }
                />
              </label>
            ))}
            <label>
              给作品取个名字
              <input
                maxLength={42}
                value={entry.title}
                onChange={(e) => change({ ...entry, title: e.target.value })}
                placeholder={topic.name}
              />
            </label>
          </div>
        </div>
      </div>
      {draft && <p className="error">还有标记未确认。请先确认或取消该标记。</p>}
      <div className="actions">
        <button className="textButton" onClick={back}>
          <ArrowLeft />
          返回
        </button>
        <button className="primary" onClick={finish} disabled={!!draft}>
          查看手记
          <ArrowRight />
        </button>
      </div>
    </section>
  );
}
