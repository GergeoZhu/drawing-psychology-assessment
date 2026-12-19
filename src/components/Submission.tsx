import { useState, useEffect } from "react";
import { Send, ShieldCheck, ScanSearch, CheckCircle2 } from "lucide-react";
import { api, errorText, type Config } from "../lib/api";
import { type Entry, themes } from "../lib/journal";
import { responseSchema, regionName, type Suggestion } from "../lib/vision";

export default function Submission({
  entry,
  onDone,
  choose,
  locked,
}: {
  entry: Entry;
  onDone: (next: NonNullable<Entry["receipt"]>) => void;
  choose: (point: Suggestion) => void;
  locked: (state: boolean) => void;
}) {
  const [config, setConfig] = useState<Config>();
  const [code, setCode] = useState("");
  const [nickname, setNickname] = useState("");
  const [contact, setContact] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    api<Config>("config")
      .then((data) => {
        if (alive) setConfig(data);
      })
      .catch((e) => {
        if (alive) setError(errorText(e));
      });
    return () => {
      alive = false;
    };
  }, []);
  const receipt = entry.receipt;
  if (receipt)
    return (
      <div className="sheet onlineBox">
        <h2>
          <CheckCircle2 />
          Kimi 识图完成
        </h2>
        <p>
          已提交给管理员，本次申请码已使用。点击候选物件，核对位置和名称后再加入手记。
        </p>
        <div className="chips">
          {receipt.points.map((point, i) => (
            <button key={i} onClick={() => choose(point)}>
              {point.label} · {regionName(point)}
            </button>
          ))}
        </div>
        <small>
          回执 {receipt.id.slice(0, 8).toUpperCase()} · 位置仅供核对
        </small>
      </div>
    );
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !config?.enabled || !accepted) return;
    setBusy(true);
    locked(true);
    setError("");
    try {
      const result = await api<{ id: string; points: Suggestion[] }>("submit", {
        code,
        nickname,
        contact,
        accepted,
        theme: themes[entry.theme].name,
        image: entry.image,
        requestId: entry.id,
      });
      const { points } = responseSchema.parse({ points: result.points });
      onDone({ id: result.id, points });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
      locked(false);
    }
  }
  return (
    <div className="sheet onlineBox">
      <div className="row spread wrap">
        <h2>
          <ScanSearch />
          Kimi 识图
        </h2>
        <span className="mood">一码一次</span>
      </div>
      <p>
        使用管理员发给你的申请码，提交画作并获取物件位置建议。也可以直接在下方手动标记。
      </p>
      {config?.enabled && (
        <button
          className="primary"
          disabled={busy}
          onClick={() => setOpen(!open)}
        >
          {open ? "收起提交表单" : "使用申请码"}
        </button>
      )}
      {config && !config.enabled && (
        <small>管理员尚未启用 Kimi，当前可使用本机记录。</small>
      )}
      {open && config && (
        <form className="stack compact" onSubmit={submit}>
          <label>
            一次性申请码
            <input
              autoComplete="off"
              spellCheck={false}
              disabled={busy}
              required
              maxLength={48}
              placeholder="输入或粘贴 5 组申请码"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <label>
            昵称
            <input
              required
              disabled={busy}
              maxLength={32}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="可以使用化名"
            />
          </label>
          <label>
            联系方式（选填）
            <input
              disabled={busy}
              maxLength={90}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="方便管理员联系你"
            />
          </label>
          <div className="consent">
            <strong>
              <ShieldCheck />
              提交前请确认
            </strong>
            <p>
              管理员将收到昵称、填写的联系方式、处理后的画作、主题和 Kimi
              结果，后台保存 {config.days} 天。可凭回执联系管理员提前删除。
            </p>
            <p>
              仅画面会发送至 Kimi（
              {config.region === "cn" ? "国内站" : "国际站"}
              ）识别，请先移除图片里的个人信息。你的心情、回答和另填的标记说明不会上传。Kimi
              对图片的处理遵循其平台规则。
            </p>
            <label className="check">
              <input
                required
                type="checkbox"
                disabled={busy}
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
              />
              我同意上述资料保存和 Kimi 识别
            </label>
          </div>
          <button
            className="primary"
            disabled={busy || !accepted || !nickname.trim() || !code.trim()}
          >
            {busy ? (
              "识别中，请勿关闭此页…"
            ) : (
              <>
                <Send />
                提交并识别
              </>
            )}
          </button>
        </form>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
