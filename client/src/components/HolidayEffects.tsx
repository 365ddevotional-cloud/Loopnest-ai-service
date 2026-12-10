import type { CSSProperties } from "react";
import { useHolidaySeason } from "@/contexts/HolidaySeasonContext";
import "./holiday-effects.css";

const bulbColors = ["#ff485c", "#ffcf55", "#61ef98", "#589fff", "#e98aff"];
const treeBulbs = [
  [-58, 114], [-32, 116], [-6, 114], [22, 109], [51, 101],
  [35, 71], [11, 78], [-14, 82], [-39, 81], [-20, 46], [1, 46], [19, 40], [0, 0],
];
const treeTransforms = [
  "translate(203 81) scale(.64)", "translate(310 38)", "translate(398 91) scale(.61)",
];

function bulbStyle(index: number, offset = 0): CSSProperties {
  return {
    color: bulbColors[index % bulbColors.length],
    animationDelay: `${((index * .29 + offset) % 4.64 - 4.64).toFixed(2)}s`,
  };
}

function TreeLights() {
  return (
    <svg className="devotional-holiday-trees" viewBox="145 0 315 196" aria-hidden="true" focusable="false">
      <image href="/branding/holiday-effect-trees.svg" width="460" height="196" />
      {treeTransforms.map((transform, tree) => (
        <g key={transform} transform={transform}>
          {treeBulbs.map(([x, y], index) => (
            <g className="devotional-holiday-bulb" key={index} style={bulbStyle(index, tree * .39)}>
              <circle cx={x} cy={y} r={13} fill="currentColor" opacity=".25" />
              <circle cx={x} cy={y} r={7.5} fill="currentColor" />
              <circle cx={x - 2} cy={y - 2} r={2} fill="#fff7df" />
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}

function SideLights({ count }: { count: number }) {
  return (
    <div className="devotional-holiday-rails" aria-hidden="true">
      {[0, 1].map(side => (
        <div key={side} className="devotional-holiday-rail">
          {Array.from({ length: count }, (_, index) => (
            <span className="devotional-holiday-bulb" key={index} style={bulbStyle(index, side * .58)} />
          ))}
        </div>
      ))}
    </div>
  );
}

const bursts = [
  { x: 41, y: 47, color: "#f69abd", scale: .63, delay: "-1.2s" },
  { x: 113, y: 74, color: "#ffd676", scale: .91, delay: "-5.7s" },
  { x: 181, y: 48, color: "#93ddff", scale: .68, delay: "-3.1s" },
];
const rays = Array.from({ length: 12 }, (_, i) => {
  const angle = i * Math.PI / 6;
  const r = i % 2 ? 40 : 50;
  return [Math.cos(angle) * 14, Math.sin(angle) * 14, Math.cos(angle) * r, Math.sin(angle) * r];
});

function Fireworks() {
  return (
    <svg className="devotional-holiday-fireworks" viewBox="0 0 220 137" aria-hidden="true" focusable="false">
      {bursts.map(({ x, y, color, scale, delay }) => (
        <g key={color} transform={`translate(${x} ${y}) scale(${scale})`}>
          <g className="devotional-holiday-firework" style={{ color, animationDelay: delay }}>
            {rays.map(([x1, y1, x2, y2], index) => (
              <g key={index}>
                <line x1={x1} y1={y1} x2={x2 * .87} y2={y2 * .87} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                <circle cx={x2} cy={y2} r={2.4} fill="currentColor" />
              </g>
            ))}
          </g>
        </g>
      ))}
    </svg>
  );
}

export function HolidayMotionButton() {
  const { paused, reducedMotion, togglePause } = useHolidaySeason();
  if (reducedMotion) return <span className="devotional-holiday-static-label">Effects are static</span>;
  return <button type="button" className="devotional-holiday-pause" onClick={togglePause}>
    {paused ? "Resume effects" : "Pause effects"}
  </button>;
}

export function HolidayEffects({ card = false, controls = true }: { card?: boolean; controls?: boolean }) {
  const { stage, paused, reducedMotion } = useHolidaySeason();
  if (stage !== "lights" && stage !== "fireworks") return null;
  const newYear = stage === "fireworks";
  return (
    <div
      className={card ? "devotional-holiday-card-effects" : "devotional-holiday-effects"}
      data-holiday-stage={stage}
      data-holiday-static={paused || reducedMotion}
    >
      {!newYear && <SideLights count={card ? 10 : 15} />}
      {(!card || newYear || controls) && (
        <div className="devotional-holiday-banner">
          {newYear && <Fireworks />}
          {!newYear && !card && <TreeLights />}
          <div className="devotional-holiday-banner-copy">
            {(!card || newYear) && <p>{newYear ? "Happy New Year" : "Merry Christmas"}</p>}
            {controls && <HolidayMotionButton />}
          </div>
        </div>
      )}
    </div>
  );
}
