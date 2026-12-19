import {
  ArrowUpRight,
  ArrowRight,
  Upload,
  Clock3,
  Leaf,
  ShieldCheck,
} from "lucide-react";
import { online } from "../lib/api";
import hero from "../assets/countryside.webp";
import { themes } from "../lib/journal";

function Miniature({ index }: { index: number }) {
  const drawings = [
    <g>
      <path
        fill="#9abb79"
        stroke="none"
        d="M1 68Q22 50 53 60T103 65 Q60 80 1 68"
      />
      <path
        fill="#9dbd75"
        d="M74 53C46 51 63 32 63 31C60 12 83 5 87 22Q107 27 92 44Q94 53 74 53Z"
      />
      <path d="M77 65L76 30M76 44L67 35M77 39L87 29" />
      <path fill="#ffefd2" d="M14 63V40L31 24L50 40V63Z" />
      <path fill="#e68b62" d="M6 43L30 20L55 42H49L30 27L13 44Z" />
      <path fill="#ad825a" d="M21 63V48H31V63" />
      <path fill="#9dc9cb" d="M36 47H44V55H36Z" />
    </g>,
    <g>
      <circle cx="75" cy="20" r="12" fill="#f6bb56" stroke="none" />
      <path
        fill="#99cfcf"
        stroke="none"
        d="M4 53Q26 48 45 55T100 54L83 67Q50 74 11 65Z"
      />
      <path fill="#f2c975" d="M14 56Q48 35 80 56Q60 66 14 56Z" />
      <path strokeWidth="4" stroke="#9b6e42" d="M47 50Q46 32 35 21" />
      <path
        fill="#6da889"
        d="M35 21Q14 15 8 36L32 23Q18 28 27 43L36 24L52 37Q57 27 40 21L63 21Q55 7 38 18Q25 2 17 13Z"
      />
      <path stroke="#437880" d="M3 61L15 62M64 65L83 63M85 57L98 56" />
    </g>,
    <g>
      <path d="M51 69Q58 50 49 29M51 69L24 40M53 68L76 40" />
      <path
        fill="#729965"
        d="M51 67Q41 47 29 52Q38 66 51 67M55 66Q70 46 83 53Q74 65 55 66M53 52Q55 36 66 35Q64 46 53 52"
      />
      {[
        [23, 37],
        [48, 21],
        [80, 33],
      ].map(([x, y], i) => (
        <g key={i} transform={"translate(" + x + " " + y + ")"}>
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse
              key={a}
              fill={["#f5bd52", "#ed8c72", "#fff9db"][i]}
              cx="0"
              cy="-8"
              rx="6"
              ry="9"
              transform={"rotate(" + a + ")"}
            />
          ))}
          <circle r="5" fill="#d59539" />
        </g>
      ))}
    </g>,
    <g>
      <path
        d="M9 56C53 84 16 35 69 59T83 39"
        stroke="#ce805b"
        strokeWidth="3"
      />
      <g transform="rotate(34 53 40)">
        <rect x="43" y="8" width="17" height="49" fill="#f7c766" />
        <path d="M43 57L52 73L60 57Z" fill="#f8e5c7" />
        <path d="M49 68L52 73L55 68Z" fill="#344347" />
        <path d="M43 19H60V10Q54 5 43 10Z" fill="#e58977" />
        <path d="M43 22H60M49 26V54" />
      </g>
      <path d="M16 21H30M23 14V28M77 22H87M82 17V27" stroke="#be8245" />
    </g>,
  ];
  return (
    <svg
      className="mini"
      aria-hidden="true"
      viewBox="0 0 105 80"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      stroke="#394e40"
      fill="none"
    >
      {drawings[index]}
    </svg>
  );
}
export default function WelcomePage({
  start,
}: {
  start: (theme: number, upload?: boolean) => void;
}) {
  return (
    <>
      <section className="hero">
        <div className="intro">
          <div className="eyebrow">
            <span /> 绘画探索手记
          </div>
          <h1>
            画一幅画，
            <br />
            <em>
              和自己聊聊天
              <svg
                aria-hidden="true"
                viewBox="0 0 360 24"
                preserveAspectRatio="none"
              >
                <path
                  d="M4 17Q153 -3 354 11Q223 7 32 21"
                  fill="none"
                  stroke="#ecb55d"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </svg>
            </em>
            。
          </h1>
          <p>
            画下此刻的风景，标记打动你的细节，
            <br className="desktop" />
            用自己的话写一页心情手记。
          </p>
          <div className="row heroButtons">
            <button className="primary" onClick={() => start(0)}>
              开始画画 <ArrowRight />
            </button>
            <button className="secondary" onClick={() => start(0, true)}>
              <Upload />
              上传画作
            </button>
          </div>
          <small>
            <ShieldCheck />{" "}
            {online
              ? "先画画或上传，下一步可用申请码进行 Kimi 识图"
              : "默认本机处理 · 无需登录"}
          </small>
        </div>
        <figure className="heroPaper">
          <img
            src={hero}
            width="1152"
            height="768"
            alt="彩铅示例画，黄衣人沿小路走向树旁的红顶房子"
          />
          <figcaption>
            <span>01 / 房树人</span>
            <span>示例画作</span>
          </figcaption>
        </figure>
      </section>
      <section className="topics">
        <div className="row spread">
          <h2>
            <Leaf />
            今天想画什么？
          </h2>
          <small>选择一个主题开始</small>
        </div>
        <div className="themeGrid">
          {themes.map((t, i) => (
            <button
              className={"topic t" + i}
              key={t.name}
              onClick={() => start(i)}
            >
              <div className="row spread">
                <Miniature index={i} />
                <ArrowUpRight />
              </div>
              <h3>{t.name}</h3>
              <span>{t.hint}</span>
              <small>
                <Clock3 />
                {t.time}
              </small>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
