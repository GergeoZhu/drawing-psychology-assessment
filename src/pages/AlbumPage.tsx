import { useState, useEffect } from "react";
import { ArrowLeft, BookOpen, Trash2, Columns2 } from "lucide-react";
import {
  library,
  titleOf,
  dateLabel,
  themes,
  type Entry,
} from "../lib/journal";
import { RecordView } from "./ResultPage";

export default function AlbumPage({
  open,
  start,
}: {
  open: (v: Entry) => void;
  start: () => void;
}) {
  const [entries, setEntries] = useState<Entry[]>();
  const [ids, setIds] = useState<string[]>([]);
  const [compare, setCompare] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    function refresh() {
      library
        .list()
        .then((rows) => {
          if (live) {
            setEntries(rows);
            setError("");
          }
        })
        .catch(() => {
          if (live)
            setError("当前浏览器不支持或已禁用本机存储。仍可创作与导出。");
        });
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      window.removeEventListener("focus", refresh);
    };
  }, []);
  async function remove(one?: Entry) {
    if (
      !confirm(
        one
          ? "从本机永久删除这篇手记和画作？"
          : "永久删除这台设备当前浏览器中保存的所有拾画手记和画作？",
      )
    )
      return;
    try {
      if (one) await library.remove(one.id);
      else await library.clear();
      setEntries(await library.list());
      setIds([]);
      setCompare(false);
    } catch {
      setError("操作未完成，请检查浏览器存储设置后再试。");
    }
  }
  const picked = entries?.filter((e) => ids.includes(e.id)) ?? [];
  if (compare && picked.length === 2)
    return (
      <section>
        <div className="stageTitle">
          <h1>两幅画，两段时光</h1>
          <button className="textButton" onClick={() => setCompare(false)}>
            <ArrowLeft />
            返回画册
          </button>
        </div>
        <div className="compare">
          {picked.map((entry) => (
            <RecordView entry={entry} key={entry.id} />
          ))}
        </div>
      </section>
    );
  return (
    <section>
      <div className="stageTitle">
        <div>
          <h1>我的画册</h1>
          <p>仅保存在此浏览器。清除网站数据也会移除这些手记。</p>
        </div>
        {entries && entries.length > 0 && (
          <div className="row wrap">
            <button
              className="primary"
              disabled={picked.length !== 2}
              onClick={() => {
                setCompare(true);
                window.scrollTo(0, 0);
              }}
            >
              <Columns2 />
              并排回顾 {picked.length}/2
            </button>
            <button className="textButton danger" onClick={() => remove()}>
              全部删除
            </button>
          </div>
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {entries?.length === 0 ? (
        <div className="sheet empty">
          <BookOpen />
          <h2>留一页给今天</h2>
          <p>画完后选择“保存到本机”，就能在这里回看和对比。</p>
          <button className="primary" onClick={start}>
            去画一幅
          </button>
        </div>
      ) : (
        <div className="cards">
          {entries?.map((e) => (
            <article key={e.id} className="sheet">
              <button className="saved" onClick={() => open(e)}>
                <img alt="" loading="lazy" src={e.image} />
                <h3>{titleOf(e)}</h3>
                <small>
                  {dateLabel(e)} · {themes[e.theme].name}
                </small>
              </button>
              <div className="row spread">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={ids.includes(e.id)}
                    disabled={picked.length >= 2 && !ids.includes(e.id)}
                    onChange={(ev) =>
                      setIds(
                        ev.target.checked
                          ? [...picked.map((i) => i.id), e.id]
                          : ids.filter((id) => id !== e.id),
                      )
                    }
                  />
                  加入对比
                </label>
                <button
                  aria-label={"删除 " + titleOf(e)}
                  className="icon danger"
                  onClick={() => remove(e)}
                >
                  <Trash2 />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
