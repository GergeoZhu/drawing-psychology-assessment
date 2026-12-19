import { regionName } from "../lib/vision";
import { useState } from "react";
import {
  BookHeart,
  Check,
  Printer,
  Share2,
  PenLine,
  ArrowLeft,
} from "lucide-react";
import Artwork from "../components/Artwork";
import ShareCard from "../components/ShareCard";
import {
  dateLabel,
  themes,
  titleOf,
  describe,
  feedback,
  type Entry,
} from "../lib/journal";
export function RecordView({
  entry,
  hide = false,
}: {
  entry: Entry;
  hide?: boolean;
}) {
  const [active, setActive] = useState(-1);
  const answers = feedback(entry);
  const marks = entry.marks;
  return (
    <article className="sheet record">
      <small>
        {dateLabel(entry)} / {themes[entry.theme].name}
      </small>
      <h1>{titleOf(entry)}</h1>
      <div className="recordGrid">
        <div>
          {!hide && (
            <Artwork entry={entry} active={active} select={setActive} />
          )}
          <div className="readout">
            <h3>画面观察 · 本机计算</h3>
            <p>{describe(entry.stats)}</p>
            {entry.receipt && (
              <div className="onlineBox noPrint">
                <h3>Kimi 候选物件</h3>
                <p>
                  {entry.receipt.points
                    .map((p) => p.label + "（" + regionName(p) + "）")
                    .join("、")}
                </p>
                <small>
                  提交回执 {entry.receipt.id.slice(0, 8).toUpperCase()} ·
                  管理员已收到
                </small>
              </div>
            )}
          </div>
        </div>
        <div>
          {marks.length > 0 && (
            <>
              <h2>我标记的细节</h2>
              {marks.map((m, i) => (
                <button
                  className={"detail " + (active === i ? "selected" : "")}
                  onClick={() => setActive(i)}
                  key={i}
                >
                  <b>
                    {i + 1} {m.label}
                  </b>
                  {m.note && <span>{m.note}</span>}
                </button>
              ))}
            </>
          )}
          <h2>我的感受</h2>
          {entry.mood && <span className="mood">{entry.mood}</span>}
          {answers.map((a) => (
            <div key={a.question} className="answer">
              <small>{a.question}</small>
              <p>{a.answer}</p>
            </div>
          ))}
          {!answers.length && !entry.mood && <p>今天，留一幅画就好。</p>}
        </div>
      </div>
      <footer>拾画 · 个人绘画记录，仅供自我探索，不作心理测评或诊断。</footer>
    </article>
  );
}
export default function ResultPage({
  entry,
  saved,
  save,
  edit,
  leave,
  archived,
}: {
  entry: Entry;
  saved: boolean;
  save: () => Promise<void>;
  edit: () => void;
  leave: () => void;
  archived: boolean;
}) {
  const [hide, setHide] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <section className="stage">
      <div className="actions noPrint">
        <button className="textButton" onClick={edit}>
          <PenLine />
          编辑手记
        </button>
        <div className="row wrap">
          <button className="secondary" onClick={() => setSharing(true)}>
            <Share2 />
            分享卡
          </button>
          <button className="secondary" onClick={() => window.print()}>
            <Printer />
            打印 / 存为 PDF
          </button>
          <button
            className="primary"
            disabled={saved || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await save();
              } finally {
                setBusy(false);
              }
            }}
          >
            {saved ? (
              <>
                <Check />
                已保存至本机
              </>
            ) : (
              <>
                <BookHeart />
                {busy ? "保存中…" : archived ? "更新本机记录" : "保存到本机"}
              </>
            )}
          </button>
        </div>
      </div>
      <label className="check noPrint">
        <input
          type="checkbox"
          checked={hide}
          onChange={(e) => setHide(e.target.checked)}
        />
        隐藏画作（预览和打印）
      </label>
      <RecordView entry={entry} hide={hide} />
      <div className="actions noPrint">
        <small>
          {saved
            ? "已保存在此浏览器的「我的画册」，可随时删除。"
            : "未保存的个人手记会在刷新后丢失。"}
        </small>
        <button className="textButton" disabled={busy} onClick={leave}>
          <ArrowLeft />
          {archived ? "回到画册" : "结束本次探索"}
        </button>
      </div>
      {sharing && <ShareCard entry={entry} close={() => setSharing(false)} />}
    </section>
  );
}
