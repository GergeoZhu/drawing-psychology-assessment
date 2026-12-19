import type { Entry } from "../lib/journal";
import type { Point } from "../lib/image-utils";

export default function Artwork({
  entry,
  select,
  point,
  active,
  pending,
  showFocus,
}: {
  showFocus?: boolean;
  entry: Entry;
  select?: (n: number) => void;
  point?: (p: Point) => void;
  active?: number;
  pending?: Point;
}) {
  return (
    <div className="artWrap">
      <div className={"art " + (point ? "editable" : "")}>
        <img
          src={entry.image}
          alt="我的画作"
          draggable={false}
          onClick={
            point
              ? (e) => {
                  const box = e.currentTarget.getBoundingClientRect();
                  point({
                    x: (e.clientX - box.left) / box.width,
                    y: (e.clientY - box.top) / box.height,
                  });
                }
              : undefined
          }
        />
        {showFocus && (
          <div className="focusGrid" aria-hidden="true">
            {Array.from({ length: 9 }, (_, i) => (
              <span
                key={i}
                className={
                  i ===
                  Math.floor(entry.stats.regions[0].y * 3) * 3 +
                    Math.floor(entry.stats.regions[0].x * 3)
                    ? "lit"
                    : ""
                }
              />
            ))}
          </div>
        )}
        {entry.marks.map((m, i) => (
          <button
            key={i}
            className={"pin " + (active === i ? "highlight" : "")}
            aria-label={"定位 " + m.label}
            title={m.label}
            style={{ left: m.x * 100 + "%", top: m.y * 100 + "%" }}
            onClick={() => select?.(i)}
          >
            {i + 1}
          </button>
        ))}
        {pending && (
          <span
            className="pin pending"
            style={{ left: pending.x * 100 + "%", top: pending.y * 100 + "%" }}
          >
            +
          </span>
        )}
      </div>
    </div>
  );
}
