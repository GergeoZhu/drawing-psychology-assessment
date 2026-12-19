import { useState, type ReactNode } from "react";
import { BookOpen, Sun, Moon, ShieldCheck, Sprout } from "lucide-react";
import Dialog from "./Dialog";
import { online } from "../lib/api";

export default function Layout({
  children,
  album,
  navigate,
  progress,
}: {
  children: ReactNode;
  album: boolean;
  navigate: (to: "home" | "album") => void;
  progress: number;
}) {
  const [help, setHelp] = useState(false);
  const [dark, setDark] = useState(false);
  return (
    <div className={"site" + (dark ? " dark" : "")}>
      <header className="noPrint">
        <nav className="wrapWidth">
          <button
            className="brand"
            onClick={() => navigate("home")}
            aria-label="拾画首页"
          >
            <span>
              <Sprout />
            </span>
            拾画 <b>DrawingPsych</b>
          </button>
          <div className="links">
            <button
              aria-current={!album ? "page" : undefined}
              onClick={() => navigate("home")}
            >
              绘画探索
            </button>
            <button
              aria-current={album ? "page" : undefined}
              onClick={() => navigate("album")}
            >
              <BookOpen />
              我的画册
            </button>
          </div>
          <div className="navTools">
            <button
              className="icon"
              title="切换明暗"
              aria-label="切换深色模式"
              aria-pressed={dark}
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              className="privacy"
              aria-label="隐私说明"
              onClick={() => setHelp(true)}
            >
              <ShieldCheck /> <span>隐私说明</span>
            </button>
          </div>
        </nav>
      </header>
      <main className="wrapWidth" tabIndex={-1}>
        {progress > 0 && (
          <ol className="steps noPrint">
            {["创作", "观察与记录", "手记"].map((s, i) => (
              <li
                key={s}
                className={i < progress ? "done" : ""}
                aria-current={i + 1 === progress ? "step" : undefined}
              >
                <span>{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        )}
        {children}
      </main>
      <footer className="wrapWidth siteFoot noPrint">
        <span>拾画 · DrawingPsych</span>
        {online && (
          <a href="/admin" target="_blank" rel="noopener noreferrer">
            管理后台
          </a>
        )}
        <span>仅供自我探索，不作心理测评或医疗诊断。</span>
      </footer>
      {help && (
        <Dialog title="你的画作由你保管" close={() => setHelp(false)}>
          <p>
            默认在本机读取画面并计算色系和明暗。未保存的本机手记在刷新或结束后会丢弃。
          </p>
          {online && (
            <p>
              仅在你主动使用一次性申请码并同意后，画面会发送给
              Kimi，管理员会收到昵称、可选联系方式、主题、画作和识别结果。保存天数以提交页为准。清除本机画册不会删除后台资料。
            </p>
          )}
          <p>
            主动保存后，画作和文字会留在此浏览器的本机数据库。共用设备的其他使用者也可能看到。可在“我的画册”中逐篇删除或全部删除。
          </p>
          <p>
            导出会生成独立文件，请自行妥善保管。本工具不会根据画作推断人格或健康状况。
          </p>
          <button className="primary" onClick={() => setHelp(false)}>
            知道了
          </button>
        </Dialog>
      )}
    </div>
  );
}
