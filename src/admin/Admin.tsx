import { useCallback, useEffect, useState } from "react";
import {
  Sprout,
  Image as Picture,
  Ticket,
  Power,
  RefreshCw,
  KeyRound,
  Copy,
  Plus,
  ShieldCheck,
  ArrowUpRight,
  Trash2,
  Check,
  LockKeyhole,
} from "lucide-react";
import { api, ApiFailure, errorText, type Config } from "../lib/api";
import type { Suggestion } from "../lib/vision";
import { regionName } from "../lib/vision";
import Dialog from "../components/Dialog";
import "./admin.css";

const states = {
  ready: "未使用",
  pending: "处理中",
  used: "已使用",
  disabled: "已停用",
  expired: "已过期",
};
type Code = {
  id: string;
  memo: string;
  created: number;
  expires: number | null;
  used: number | null;
  suffix: string;
  state: keyof typeof states;
};
type Profile = {
  id: string;
  created: number;
  purgeAt: number;
  nickname: string;
  contact: string;
  suffix: string;
  theme: string;
  codeId: string;
};
type Detail = Profile & { image: string; points: Suggestion[]; model: string };
type Dashboard = Config & {
  codes: Code[];
  records: Profile[];
  managedKey: boolean;
};
type Session = Config & { authenticated: boolean; setup: boolean };
type Action = (job: () => Promise<void>) => Promise<void>;
const date = (stamp: number) =>
  new Date(stamp).toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
const receipt = (id: string) => id.slice(0, 8).toUpperCase();
const tabs = ["提交记录", "申请码", "Kimi 设置"] as const;

function SignIn({
  setup,
  enter,
  busy,
}: {
  setup: boolean;
  enter: (pwd: string) => void;
  busy: boolean;
}) {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  return (
    <div className="signin sheet">
      <div className="keyIcon">
        <LockKeyhole />
      </div>
      <h1>{setup ? "设置管理员密码" : "登录管理后台"}</h1>
      <p>
        {setup
          ? "初次使用，请先设置登录密码。进入后台后，在 Kimi 设置中填写 API Key。"
          : "登录后可管理提交资料和一次性申请码。"}
      </p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          enter(password);
        }}
      >
        <label>
          管理员密码
          <input
            autoComplete={setup ? "new-password" : "current-password"}
            required
            minLength={12}
            maxLength={128}
            placeholder="至少 12 个字符"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {setup && (
          <label>
            再次输入密码
            <input
              required
              type="password"
              autoComplete="new-password"
              maxLength={128}
              value={again}
              onChange={(e) => setAgain(e.target.value)}
            />
          </label>
        )}
        {setup && again && password !== again && (
          <small className="danger">两次输入不一致</small>
        )}
        <button
          className="primary"
          disabled={busy || (setup && again !== password)}
        >
          {setup ? "设置密码并进入" : "登录"}
        </button>
      </form>
    </div>
  );
}

function Settings({
  data,
  act,
  notice,
  busy,
}: {
  data: Dashboard;
  act: Action;
  notice: (s: string) => void;
  busy: boolean;
}) {
  const [secret, setSecret] = useState("");
  return (
    <section className="sheet settings">
      <h2>
        <KeyRound /> Kimi 设置
      </h2>
      <p>
        当前模型 <b>{data.model}</b> ·{" "}
        {data.region === "cn" ? "国内站" : "国际站"} ·{" "}
        {data.enabled ? "已配置" : "未配置"}
      </p>
      {data.managedKey ? (
        <p>密钥由服务器环境变量管理。</p>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void act(async () => {
              await api("admin/key", { secret: secret.trim() });
              setSecret("");
              notice("已验证模型访问权限并保存密钥。");
            });
          }}
        >
          <label>
            {data.enabled ? "更换" : "填写"} Kimi API Key
            <input
              type="password"
              autoComplete="off"
              value={secret}
              placeholder="仅在这里填写，不要发到聊天或写进前端"
              maxLength={512}
              minLength={16}
              required
              onChange={(e) => setSecret(e.target.value)}
            />
          </label>
          <small>
            保存前会向 Kimi 查询可用模型。此操作不提交图片，已有密钥不会回显。
          </small>
          <div className="row wrap">
            <button disabled={busy || !secret.trim()} className="primary">
              验证并保存
            </button>
            {data.enabled && (
              <button
                disabled={busy}
                className="textButton danger"
                type="button"
                onClick={() => {
                  if (confirm("移除后将暂停新测试，确定继续？"))
                    void act(async () => {
                      await api("admin/key", { clear: true });
                      notice("密钥已移除。");
                    });
                }}
              >
                移除密钥
              </button>
            )}
          </div>
        </form>
      )}
      {data.enabled && (
        <button
          className="secondary"
          disabled={busy}
          onClick={() =>
            act(async () => {
              await api("admin/verify", {});
              notice("当前密钥可以访问所选模型。");
            })
          }
        >
          测试连接
        </button>
      )}
      <div className="consent">
        <strong>
          <ShieldCheck />
          资料范围
        </strong>
        <p>
          后台保留昵称、可选联系方式、画作、主题和识别结果 {data.days}{" "}
          天。仅画面发送给 Kimi。识别结果供用户核对，不能作为心理诊断。
        </p>
      </div>
    </section>
  );
}

export default function Admin() {
  const [session, setSession] = useState<Session>();
  const [data, setData] = useState<Dashboard>();
  const [tab, setTab] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [batch, setBatch] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [count, setCount] = useState("5");
  const [ttl, setTtl] = useState("30");
  const [memo, setMemo] = useState("");
  const [detail, setDetail] = useState<Detail>();
  const [copied, setCopied] = useState(false);
  const [limit, setLimit] = useState(40);
  const refresh = useCallback(async () => {
    const state = await api<Session>("admin/session");
    setSession(state);
    if (!state.authenticated) {
      setData(undefined);
      setDetail(undefined);
      setBatch([]);
      setSearch("");
      setMemo("");
      return;
    }
    setData(await api<Dashboard>("admin/dashboard"));
  }, []);
  useEffect(() => {
    document.title = "拾画 · 管理后台";
    function check() {
      refresh().catch((e) => setError(errorText(e)));
    }
    check();
    const timer = setInterval(() => {
      if (!document.hidden) check();
    }, 30000);
    function restore(e: PageTransitionEvent) {
      if (e.persisted) location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pageshow", restore);
    };
  }, [refresh]);
  const act: Action = async (job) => {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await job();
      await refresh();
    } catch (e) {
      setError(errorText(e));
      if (e instanceof ApiFailure && e.status === 401) {
        setData(undefined);
        setBatch([]);
        setDetail(undefined);
        await refresh().catch(() => {});
      }
    } finally {
      setBusy(false);
    }
  };
  function navigate(i: number) {
    setTab(i);
    setSearch("");
    setFilter("");
    setMessage("");
    setError("");
    setLimit(40);
  }
  function showCodes(v: string[]) {
    setBatch(v);
    setCopied(false);
  }
  const match = (...parts: string[]) =>
    parts.join(" ").toLowerCase().includes(search.trim().toLowerCase());
  const records =
    data?.records.filter((r) =>
      match(r.nickname, r.contact, r.theme, r.suffix, receipt(r.id)),
    ) ?? [];
  const codes =
    data?.codes.filter(
      (c) => (!filter || c.state === filter) && match(c.suffix, c.memo),
    ) ?? [];
  const amount = tab === 0 ? records.length : codes.length;
  return (
    <div className="site admin">
      <header>
        <nav className="wrapWidth">
          <div className="brand">
            <span>
              <Sprout />
            </span>
            拾画 <b>管理后台</b>
          </div>
          <a href="/" target="_blank" rel="noopener noreferrer">
            用户端
            <ArrowUpRight />
          </a>
          {data && (
            <button
              className="textButton"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  await api("admin/logout", {});
                  setData(undefined);
                  setDetail(undefined);
                  setBatch([]);
                  navigate(0);
                  setMemo("");
                })
              }
            >
              <Power />
              退出
            </button>
          )}
        </nav>
      </header>
      <main className="wrapWidth">
        {error && (
          <div role="alert" className="adminAlert">
            {error}
            <button onClick={() => setError("")}>关闭</button>
          </div>
        )}
        {message && (
          <div role="status" className="adminAlert ok">
            <Check />
            {message}
          </div>
        )}
        {!data ? (
          session && !session.authenticated ? (
            <SignIn
              setup={session.setup}
              busy={busy}
              enter={(password) =>
                act(async () => {
                  await api("admin/login", { password, setup: session.setup });
                  if (session.setup) navigate(2);
                })
              }
            />
          ) : (
            <button className="textButton" onClick={() => act(refresh)}>
              载入管理后台… 点击重试
            </button>
          )
        ) : (
          <>
            <div className="stageTitle">
              <div>
                <div className="eyebrow">
                  <span />
                  工作台
                </div>
                <h1>画作与申请码</h1>
              </div>
              <div className="row">
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => act(refresh)}
                >
                  <RefreshCw />
                  刷新
                </button>
                <button className="primary" onClick={() => navigate(1)}>
                  <Plus />
                  发放申请码
                </button>
              </div>
            </div>
            <div className="summaryGrid">
              <button className="sheet" onClick={() => navigate(0)}>
                <span>
                  <Picture />
                  已收画作
                </span>
                <b>{data.records.length}</b>
                <small>保留 {data.days} 天</small>
              </button>
              <button
                className="sheet"
                onClick={() => {
                  navigate(1);
                  setFilter("ready");
                }}
              >
                <span>
                  <Ticket />
                  未用申请码
                </span>
                <b>{data.codes.filter((c) => c.state === "ready").length}</b>
                <small>每码仅限一次</small>
              </button>
              <button
                className="sheet"
                onClick={() => {
                  navigate(1);
                  setFilter("used");
                }}
              >
                <span>
                  <Check />
                  已核销
                </span>
                <b>{data.codes.filter((c) => c.state === "used").length}</b>
                <small>累计完成次数</small>
              </button>
              <button className="sheet" onClick={() => navigate(2)}>
                <span>
                  <KeyRound />
                  Kimi 服务
                </span>
                <b>{data.enabled ? "已配置" : "待配置"}</b>
                <small>{data.model}</small>
              </button>
            </div>
            <div className="adminTabs">
              {tabs.map((label, i) => (
                <button
                  key={label}
                  aria-pressed={tab === i}
                  onClick={() => navigate(i)}
                >
                  {label}
                </button>
              ))}
            </div>
            {tab === 2 ? (
              <Settings data={data} act={act} notice={setMessage} busy={busy} />
            ) : (
              <>
                {tab === 1 && (
                  <form
                    className="sheet issue"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void act(async () => {
                        const v = await api<{ codes: string[] }>(
                          "admin/create",
                          { count: Number(count), days: Number(ttl), memo },
                        );
                        showCodes(v.codes);
                        setSearch("");
                        setFilter("");
                      });
                    }}
                  >
                    <label>
                      生成数量
                      <input
                        required
                        type="number"
                        min={1}
                        max={100}
                        value={count}
                        onChange={(e) => setCount(e.target.value)}
                      />
                    </label>
                    <label>
                      有效天数（0 为长期）
                      <input
                        required
                        type="number"
                        min={0}
                        max={3650}
                        value={ttl}
                        onChange={(e) => setTtl(e.target.value)}
                      />
                    </label>
                    <label>
                      批次备注（选填）
                      <input
                        placeholder="例如：周末绘画活动"
                        maxLength={50}
                        value={memo}
                        onChange={(e) => setMemo(e.target.value)}
                      />
                    </label>
                    <button className="primary" disabled={busy}>
                      <Ticket />
                      随机生成
                    </button>
                  </form>
                )}
                <section className="sheet tableSheet">
                  <div className="row spread wrap">
                    <h2>
                      {tabs[tab]} <small>{amount} 条</small>
                    </h2>
                    <div className="row filters">
                      {tab === 1 && (
                        <select
                          aria-label="按状态筛选"
                          value={filter}
                          onChange={(e) => setFilter(e.target.value)}
                        >
                          <option value="">全部状态</option>
                          {Object.entries(states).map(([v, s]) => (
                            <option key={v} value={v}>
                              {s}
                            </option>
                          ))}
                        </select>
                      )}
                      <input
                        type="search"
                        aria-label="搜索"
                        placeholder={
                          tab ? "搜备注、尾号" : "搜昵称、联系方式、回执或尾号"
                        }
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </div>
                  </div>
                  {amount === 0 ? (
                    <div className="empty">
                      {tab ? <Ticket /> : <Picture />}
                      <h3>
                        {search || filter
                          ? "没有匹配的记录"
                          : tab
                            ? "尚未生成申请码"
                            : "还没有收到画作"}
                      </h3>
                      <p>
                        {tab
                          ? "随机生成后，将不同的码分别发给用户。"
                          : "用户完成 Kimi 识图后，画作与资料会出现在这里。"}
                      </p>
                    </div>
                  ) : (
                    <div className="scrollTable">
                      <table>
                        <thead>
                          <tr>
                            {(tab
                              ? [
                                  "申请码尾号",
                                  "批次备注",
                                  "状态",
                                  "生成时间",
                                  "到期时间",
                                  "操作",
                                ]
                              : [
                                  "昵称",
                                  "联系方式",
                                  "主题",
                                  "回执",
                                  "提交时间",
                                  "操作",
                                ]
                            ).map((h) => (
                              <th key={h}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {tab === 0
                            ? records.slice(0, limit).map((r) => (
                                <tr key={r.id}>
                                  <td>
                                    <b>{r.nickname}</b>
                                  </td>
                                  <td>{r.contact || "—"}</td>
                                  <td>{r.theme}</td>
                                  <td>
                                    <code>{receipt(r.id)}</code>
                                  </td>
                                  <td>{date(r.created)}</td>
                                  <td>
                                    <button
                                      className="textButton"
                                      onClick={() =>
                                        act(async () =>
                                          setDetail(
                                            await api<Detail>(
                                              "admin/records/" + r.id,
                                            ),
                                          ),
                                        )
                                      }
                                    >
                                      查看画作
                                    </button>
                                  </td>
                                </tr>
                              ))
                            : codes.slice(0, limit).map((c) => (
                                <tr key={c.id}>
                                  <td>
                                    <code>•••• {c.suffix}</code>
                                  </td>
                                  <td>{c.memo || "—"}</td>
                                  <td>
                                    <span className={"state " + c.state}>
                                      {states[c.state]}
                                    </span>
                                  </td>
                                  <td>{date(c.created)}</td>
                                  <td>
                                    {c.expires ? date(c.expires) : "长期"}
                                  </td>
                                  <td>
                                    <div className="row">
                                      {c.state === "ready" && (
                                        <button
                                          className="textButton"
                                          onClick={() =>
                                            act(async () =>
                                              showCodes([
                                                (
                                                  await api<{ code: string }>(
                                                    "admin/reveal",
                                                    { id: c.id },
                                                  )
                                                ).code,
                                              ]),
                                            )
                                          }
                                        >
                                          查看码
                                        </button>
                                      )}
                                      {(c.state === "ready" ||
                                        c.state === "disabled") && (
                                        <button
                                          className="textButton"
                                          onClick={() =>
                                            act(async () => {
                                              await api("admin/toggle", {
                                                id: c.id,
                                                disabled: c.state === "ready",
                                              });
                                            })
                                          }
                                        >
                                          {c.state === "disabled"
                                            ? "恢复"
                                            : "停用"}
                                        </button>
                                      )}
                                      {c.used && (
                                        <small>{date(c.used)} 核销</small>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {amount > limit && (
                    <button
                      className="textButton"
                      onClick={() => setLimit(limit + 40)}
                    >
                      再显示 40 条
                    </button>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </main>
      {batch.length > 0 && (
        <Dialog
          title={"一次性申请码 · " + batch.length + " 个"}
          close={() => setBatch([])}
        >
          <p>每人发一个不同的码，完成识别后自动失效。请勿公开发布。</p>
          <textarea
            aria-label="本批申请码"
            className="codeList"
            readOnly
            value={batch.join("\n")}
            onFocus={(e) => e.target.select()}
          />
          <button
            className="primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(batch.join("\n"));
                setCopied(true);
              } catch {
                document
                  .querySelector<HTMLTextAreaElement>(".codeList")
                  ?.select();
              }
            }}
          >
            <Copy />
            {copied ? "已复制" : "复制申请码"}
          </button>
        </Dialog>
      )}
      {detail && (
        <Dialog
          title={detail.nickname + " · " + detail.theme}
          close={() => setDetail(undefined)}
        >
          <p>
            回执 {receipt(detail.id)} · {date(detail.created)}
            <br />
            联系方式 {detail.contact || "未填写"}
          </p>
          <div className="artWrap">
            <div className="art">
              <img alt="用户提交的画作" src={detail.image} />
              {detail.points.map((p, i) => (
                <span
                  key={i}
                  className="pin"
                  style={{ left: p.x * 100 + "%", top: p.y * 100 + "%" }}
                >
                  {i + 1}
                </span>
              ))}
            </div>
          </div>
          <h3>识别结果 · {detail.model}</h3>
          <p>
            {detail.points
              .map(
                (p, i) => i + 1 + " " + p.label + "（" + regionName(p) + "）",
              )
              .join("、")}
          </p>
          <small>计划清除时间 {date(detail.purgeAt)}</small>
          <button
            className="textButton danger"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  "永久删除这条资料、画作和识别结果？申请码仍保持已使用。",
                )
              )
                void act(async () => {
                  await api("admin/delete", { id: detail.id });
                  setDetail(undefined);
                  setMessage("记录已删除，申请码不会恢复。");
                });
            }}
          >
            <Trash2 />
            删除记录
          </button>
        </Dialog>
      )}
    </div>
  );
}
