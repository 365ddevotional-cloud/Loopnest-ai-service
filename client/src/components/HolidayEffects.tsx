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

export function SideLights({ count }: { count: number }) {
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

const gold = ["#ffefad", "#ffcf60", "#ffac3d", "#fff5da", "#ffc440"];

const approachSparks = Array.from({ length: 42 }, (_, i) => {
  const angle = i * 2.39996;
  const distance = 29 + (i * 59 % 151);
  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance * .68,
    size: 1 + (i % 5) * .32,
    color: gold[i % gold.length],
  };
});

const bursts = [
  { x: 250, y: 96, radius: 151, count: 39 },
  { x: 146, y: 55, radius: 83, count: 22 },
  { x: 369, y: 62, radius: 92, count: 25 },
  { x: 321, y: 153, radius: 66, count: 17 },
].map(({ x, y, radius, count }, cluster) => ({
  x, y,
  sparks: Array.from({ length: count }, (_, i) => {
    const angle = i * 2.39996 + cluster * .55;
    const distance = radius * (.34 + (i * 67 % 97) / 147);
    return {
      dx: Math.cos(angle) * distance,
      dy: Math.sin(angle) * distance * .87,
      size: 1.1 + (i % 6) * .28,
      color: gold[(i + cluster) % gold.length],
    };
  }),
}));

const glints = [
  [126, 94, 9], [182, 62, 6], [211, 135, 7], [247, 40, 9],
  [310, 66, 8], [343, 112, 10], [391, 82, 6], [287, 138, 7],
];

export function Fireworks() {
  return (
    <svg className="devotional-holiday-fireworks" viewBox="0 0 500 230" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <g transform="translate(250 98)">
        <g className="devotional-holiday-approach">
          {approachSparks.map(({ x, y, size, color }, i) => (
            <g className={i % 3 === 0 ? "devotional-holiday-late-spark" : undefined} key={i}>
              <line x1={x * .66} y1={y * .66} x2={x} y2={y} stroke={color} strokeWidth={size * .63} strokeLinecap="round" opacity=".54" />
              <circle cx={x} cy={y} r={size * 2.3} fill={color} opacity=".22" />
              <circle cx={x} cy={y} r={size} fill={color} />
            </g>
          ))}
        </g>
      </g>
      <g transform="translate(250 98)">
        <circle className="devotional-holiday-ignition" r="39" fill="none" stroke="#ffdb7c" strokeWidth="1.8" />
      </g>
      {bursts.map(({ x, y, sparks }) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <g className="devotional-holiday-firework">
            {sparks.map(({ dx, dy, size, color }, i) => (
              <g key={i}>
                <line x1={dx * .36} y1={dy * .36} x2={dx * .98} y2={dy * .98} stroke={color} strokeWidth={size * .48} strokeLinecap="round" opacity={i % 3 === 0 ? .57 : .29} />
                <circle cx={dx} cy={dy} r={size * 2.15} fill={color} opacity=".15" />
                <circle cx={dx} cy={dy} r={size} fill={color} />
              </g>
            ))}
          </g>
        </g>
      ))}
      <g className="devotional-holiday-glints" fill="#fff1bf">
        {glints.map(([x, y, size]) => (
          <path key={x} transform={`translate(${x} ${y}) scale(${size})`} d="M0-1 .15-.15 1 0 .15.15 0 1-.15.15-1 0-.15-.15Z" />
        ))}
      </g>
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
      {newYear ? (
        <div className="devotional-holiday-banner devotional-new-year-banner">
          <div className="devotional-new-year-display">
            <Fireworks />
            <p className="devotional-new-year-greeting">Happy New Year</p>
          </div>
          {controls && <div className="devotional-new-year-controls"><HolidayMotionButton /></div>}
        </div>
      ) : (!card || controls) && (
        <div className="devotional-holiday-banner">
          {!card && <TreeLights />}
          <div className="devotional-holiday-banner-copy">
            {!card && <p>Merry Christmas</p>}
            {controls && <HolidayMotionButton />}
          </div>
        </div>
      )}
    </div>
  );
}
