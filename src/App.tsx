import { useEffect, useState, useLayoutEffect } from "react";
import Layout from "./components/Layout";
import ErrorBoundary from "./components/ErrorBoundary";
import WelcomePage from "./pages/WelcomePage";
import DrawingPage from "./pages/DrawingPage";
import ReflectPage from "./pages/ReflectPage";
import ResultPage from "./pages/ResultPage";
import AlbumPage from "./pages/AlbumPage";
import { library, type Entry } from "./lib/journal";

type Page = "home" | "draw" | "reflect" | "result" | "album";

function Journal() {
  const [page, setPage] = useState<Page>("home");
  const [source, setSource] = useState({ theme: 0, upload: false });
  const [entry, setEntry] = useState<Entry>();
  const [archived, setArchived] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useLayoutEffect(() => {
    document.querySelector("main")?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [page]);

  function leave(to: "home" | "album") {
    if (saving) return;
    if (dirty && !confirm("离开会清除本次未保存的画作或修改，确定离开吗？"))
      return;
    setPage(to);
    setEntry(undefined);
    setArchived(false);
    setDirty(false);
    setSaved(false);
    setError("");
  }
  // The browser must not restore the old page's scroll position after a route change.
  useEffect(() => {
    const previous = history.scrollRestoration;
    history.scrollRestoration = "manual";
    return () => {
      history.scrollRestoration = previous;
    };
  }, []);
  // No images, answers or IDs in URLs/history. A back action never starts a new analysis.
  useEffect(() => {
    function back() {
      if (page === "home") return;
      if (saving) {
        history.pushState({ exploring: true }, "", location.href);
        return;
      }
      if (page === "result" && !archived) setPage("reflect");
      else if (page === "reflect") setPage(archived ? "result" : "draw");
      else leave(archived ? "album" : "home");
      history.pushState({ exploring: true }, "", location.href);
    }
    function warn(e: BeforeUnloadEvent) {
      if (dirty || saving) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    function restored(e: PageTransitionEvent) {
      if (e.persisted) window.location.reload();
    }
    window.addEventListener("popstate", back);
    window.addEventListener("pageshow", restored);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("popstate", back);
      window.removeEventListener("pageshow", restored);
      window.removeEventListener("beforeunload", warn);
    };
  });
  function start(theme = 0, upload = false) {
    if (page === "home" && !history.state?.exploring)
      history.pushState({ exploring: true }, "", location.href);
    setSource({ theme, upload });
    setPage("draw");
  }
  function submit(next: Entry) {
    if (entry?.image !== next.image) {
      if (entry && !confirm("画面已改变，继续将为新画面重新开始标记和记录。"))
        return;
      setEntry(next);
      setDirty(true);
      setSaved(false);
    }
    setPage("reflect");
  }
  async function save() {
    if (!entry) return;
    setSaving(true);
    setError("");
    try {
      await library.save(entry);
      setDirty(false);
      setSaved(true);
    } catch {
      setError("保存失败，请检查浏览器存储权限或剩余空间。你仍可打印或导出。");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Layout
      album={page === "album" || archived}
      navigate={(to) => {
        if (page === to) return;
        if (page === "home" && !history.state?.exploring)
          history.pushState({ exploring: true }, "", location.href);
        leave(to);
      }}
      progress={["home", "draw", "reflect", "result"].indexOf(page)}
    >
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {page === "home" && <WelcomePage start={start} />}
      {page === "album" && (
        <AlbumPage
          start={start}
          open={(v) => {
            setEntry(v);
            setArchived(true);
            setSaved(true);
            setPage("result");
          }}
        />
      )}
      {!archived && page !== "home" && page !== "album" && (
        <div hidden={page !== "draw"}>
          <DrawingPage
            {...source}
            submit={submit}
            active={page === "draw"}
            onDirty={(v) => setDirty(v || (!!entry && !saved))}
          />
        </div>
      )}
      {page === "reflect" && entry && (
        <ReflectPage
          locked={setSaving}
          entry={entry}
          change={(v) => {
            setEntry(v);
            setDirty(true);
            setSaved(false);
          }}
          back={() => setPage(archived ? "result" : "draw")}
          finish={() => setPage("result")}
        />
      )}
      {page === "result" && entry && (
        <ResultPage
          entry={entry}
          saved={saved}
          save={save}
          edit={() => {
            if (!saving) setPage("reflect");
          }}
          leave={() => leave(archived ? "album" : "home")}
          archived={archived}
        />
      )}
    </Layout>
  );
}
export default function App() {
  return (
    <ErrorBoundary>
      <Journal />
    </ErrorBoundary>
  );
}
