import type { Observation, Point } from "./image-utils";

export const themes = [
  {
    name: "房树人",
    hint: "画一栋房子、一棵树和一个人。",
    time: "约 10 分钟",
    tags: ["房子", "树", "人", "小路"],
    question: "画里的人接下来会去哪里？",
  },
  {
    name: "我的小岛",
    hint: "想象一座只属于你的小岛。",
    time: "约 8 分钟",
    tags: ["海", "岛屿", "船", "灯塔"],
    question: "你愿意邀请谁登上这座岛？",
  },
  {
    name: "心情花园",
    hint: "用植物和颜色画出今天的心情。",
    time: "约 5 分钟",
    tags: ["花", "叶子", "阳光", "雨滴"],
    question: "今天，你最想照顾花园里的什么？",
  },
  {
    name: "自由创作",
    hint: "画下浮现的第一个画面。",
    time: "不限时间",
    tags: ["线条", "色块", "留白", "细节"],
    question: "如果这一刻有声音，你会听见什么？",
  },
] as const;
export type Mark = Point & { label: string; note: string };
export type Entry = {
  id: string;
  time: number;
  theme: number;
  image: string;
  stats: Observation;
  marks: Mark[];
  title: string;
  mood: string;
  answers: string[];
  receipt?: { id: string; points: import("./vision").Suggestion[] };
};
export function makeEntry(
  theme: number,
  art: Pick<Entry, "image" | "stats">,
): Entry {
  return {
    ...art,
    theme,
    id:
      crypto.randomUUID?.() ??
      Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
    time: Date.now(),
    title: "",
    marks: [],
    mood: "",
    answers: ["", "", ""],
  };
}
export const dateLabel = (entry: Entry) =>
  new Date(entry.time).toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
export const titleOf = (entry: Entry) =>
  entry.title.trim() || themes[entry.theme].name;
export function askAbout(label: string) {
  const prompts: Record<string, string> = {
    房子: "打开这扇门，你希望看到什么？",
    树: "如果这棵树能说话，它会告诉你什么？",
    人: "这个人正准备去哪里？",
    小路: "沿着这条小路走下去，会到哪里？",
    海: "这片海今天听起来是什么声音？",
    船: "你想让这艘船驶向哪里？",
    花: "你愿意给这朵花起个什么名字？",
    阳光: "这束阳光落在了哪里？",
    岛屿: "你最想在岛上的哪里停一会儿？",
    叶子: "这片叶子让你想到哪个季节？",
  };
  return Object.hasOwn(prompts, label) ? prompts[label] : "它让你想到了什么？";
}
export const questions = (entry: Entry) => [
  "这幅画里，什么最吸引你的目光？",
  themes[entry.theme].question,
  "此刻，你想给自己留一句什么话？",
];
export const feedback = (entry: Entry) =>
  entry.answers
    .map((a, i) => ({ answer: a.trim(), question: questions(entry)[i] }))
    .filter((a) => a.answer);
export function describe(stats: Observation) {
  return (
    "把画面分成九格后，明暗变化最集中的区域在" +
    stats.focus +
    "。" +
    (stats.colors.length ? "常见色系有" + stats.colors.join("、") + "。" : "")
  );
}

export function forgetLegacy() {
  try {
    for (const key of ["drawing_analysis_image", "drawing_analysis_result"])
      localStorage.removeItem(key);
  } catch {
    /* Browsers blocking storage can still use the in-memory journal. */
  }
}

function transaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open("drawingpsych-journal-v2", 1);
    open.onupgradeneeded = () =>
      open.result.createObjectStore("entries", { keyPath: "id" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction("entries", mode);
        const request = run(tx.objectStore("entries"));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}
export const library = {
  save: (entry: Entry) => transaction("readwrite", (s) => s.put(entry)),
  list: async () =>
    (await transaction<Entry[]>("readonly", (s) => s.getAll())).sort(
      (a, b) => b.time - a.time,
    ),
  remove: (id: string) => transaction("readwrite", (s) => s.delete(id)),
  clear: () => transaction("readwrite", (s) => s.clear()),
};
