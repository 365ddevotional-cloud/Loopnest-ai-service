import { Fireworks, HolidayMotionButton, SideLights } from "@/components/HolidayEffects";
import { useHolidaySeason } from "@/contexts/HolidaySeasonContext";
import { useChristmasBackground } from "@/hooks/useChristmasBackground";
import { getHoustonDate } from "@/lib/holiday-season";
import type { Screen } from "./GameTypes";
import "./promise-season.css";

export function PromiseGreeting() {
  const { date, stage } = useHolidaySeason();
  const artwork = useChristmasBackground();
  return (
    <div className="ttp-greeting" style={artwork.style}>
      <svg width="88" height="42" viewBox="0 0 88 42" aria-hidden="true">
        <path fill="currentColor" d="M44 0l3 15 10-7-7 10 16 3-16 2 7 10-10-7-3 16-3-16-10 7 7-10-16-2 16-3-7-10 10 7z"/>
        <path fill="#fff4ad" d="M44 6l1 13 14 2-14 1-1 13-1-13-14-1 14-2z"/>
        <path fill="currentColor" d="M8 11l2 6 6 2-6 1-2 6-2-6-6-1 6-2zM80 15l2 6 6 2-6 1-2 6-2-6-6-1 6-2z"/>
      </svg>
      {stage === "fireworks" ? `Happy New Year ${getHoustonDate(date).year}` : "Merry Christmas"}
    </div>
  );
}

function WinterHills({ lights }: { lights: boolean }) {
  return (
    <svg className="ttp-hills" viewBox="0 0 1200 350" preserveAspectRatio="none">
      <defs>
        <linearGradient id="ttp-snow" x2="0" y2="1">
          <stop stopColor="#eefaff"/><stop offset="1" stopColor="#82aac8"/>
        </linearGradient>
        <radialGradient id="ttp-glow">
          <stop stopColor="#fff7c2"/><stop offset=".24" stopColor="#ffc46d" stopOpacity=".7"/>
          <stop offset="1" stopColor="#ffba5a" stopOpacity="0"/>
        </radialGradient>
        <g id="ttp-pine">
          <path fill="currentColor" d="M0 0L-16 33l7-2-16 26 11-3-19 29 11-3-22 29 39-4v10H5v-10l39 4-22-29 11 3-19-29 11 3L9 31l7 2Z"/>
          <path fill="#daefff" d="M0 0l12 26-11-7-5 5-9 2ZM-10 33l-11 19 13-5 6-7-10 4ZM10 36l12 18-15-7ZM-15 55l-14 23 13-6 8-13-10 6ZM-25 85l-14 20 15-7 9-15ZM22 80l16 23-14-8-9-11Z"/>
        </g>
        <g id="ttp-window">
          <path d="M0 0v-14q6-13 12 0V0Z" fill="#ffdb84" stroke="#78432d" strokeWidth="2"/>
          <path d="M6-19V0M0-10h12" stroke="#b86b38"/>
          <circle cx="6" cy="-9" r="24" fill="url(#ttp-glow)" opacity=".55"/>
        </g>
      </defs>
      <path fill="#7594b3" d="M0 108Q130 106 280 178Q490 230 650 194Q1030 106 1200 158V350H0Z"/>
      {Array.from({ length: 56 }, (_, i) => (
        <use key={i} href="#ttp-pine" color="#294d68"
          transform={`translate(${i * 22} ${119 + Math.sin(i / 17) * 59 - (i * 43 % 36)}) scale(${.4 + i % 4 * .12})`} />
      ))}
      <path fill="url(#ttp-snow)" d="M0 160Q260 227 548 228T1200 172V350H0Z"/>
      <g transform="translate(936 201)">
        <circle cx="52" cy="-59" r="152" fill="url(#ttp-glow)" opacity=".55"/>
        <path fill="#89513e" d="M0 0v-68l40-43 70 6 33 43V0Z"/>
        <path fill="#f8d7a3" d="M0 0v-67l40-44 40 44V0Z"/>
        <path fill="#35516d" d="M40-116h76l39 52H80Z"/>
        <path fill="none" stroke="#f2fbff" strokeWidth="9" strokeLinecap="round" d="M-6-65l46-52h75l39 50M40-117l43 51"/>
        <path fill="#ffe4b3" d="M23-94v-50h33v50L40-110Z"/>
        <path fill="#253754" d="M16-139l24-51 23 51Z"/>
        <path stroke="#ffe49a" strokeWidth="4" d="M40-185v-36m-12 12h24"/>
        <use href="#ttp-window" x="34" y="-114"/>
        <use href="#ttp-window" x="34" y="-62"/>
        {[9,59,90,113].map(x => <use key={x} href="#ttp-window" x={x} y="-26"/>)}
        <path fill="#ffcf76" stroke="#7e4c36" strokeWidth="4" d="M28 0v-35q12-24 24 0V0Z"/>
        <ellipse cx="40" cy="-3" rx="62" ry="46" fill="url(#ttp-glow)"/>
      </g>
      <path fill="url(#ttp-snow)" d="M0 264Q320 155 585 244Q802 180 1200 211V350H0Z"/>
      <path fill="#fff3c6" opacity=".68" d="M969 201Q837 217 918 248T864 350h111q126-67-12-94Q850 220 986 201Z"/>
      <g color="#103843">
        <use href="#ttp-pine" transform="translate(1138 60) scale(1.5)"/>
        <use href="#ttp-pine" transform="translate(1197 92) scale(2)"/>
        <use href="#ttp-pine" transform="translate(268 119) scale(1.05)"/>
        <use href="#ttp-pine" transform="translate(49 78) scale(1.7)"/>
        <use href="#ttp-pine" transform="translate(155 18) scale(2.28)"/>
        <path fill="#ffe596" d="M155 0l5 12 14 1-11 9 4 13-12-8-12 8 4-13-11-9 14-1Z"/>
        <circle cx="155" cy="18" r="42" fill="url(#ttp-glow)"/>
        {[3,5,7,9].map((count, row) => Array.from({ length: count }, (_, i) => {
          const x = (i - (count - 1) / 2) * 17;
          return (
            <g key={i} transform={`translate(${155+x} ${81 + row*49 - Math.abs(x)*.32})`}>
              <circle r="12" fill="url(#ttp-glow)" opacity=".65"/>
              <circle className={lights ? "devotional-holiday-bulb" : undefined}
                style={{ animationDelay: `-${(row*9 + i)*.22}s` }} r="4.5"
                fill={lights ? ["#ff6265","#ffec94","#7ae7ff","#71ffb3"][(row+i)%4] : "#fff3b4"}/>
            </g>
          );
        }))}
      </g>
      <path fill="url(#ttp-snow)" d="M0 243Q300 272 555 318T1200 264V350H0Z"/>
    </svg>
  );
}

export function PromiseScenery({ screen }: { screen: Screen }) {
  const { stage, paused, reducedMotion } = useHolidaySeason();
  const newYear = stage === "fireworks";
  return (
    <>
      <div className="ttp-scenery" data-holiday-static={paused || reducedMotion || screen === "playing"} aria-hidden="true">
        <div className="ttp-stars" />
        <WinterHills lights={stage === "lights"} />
        {stage === "lights" && <SideLights count={12} />}
        {newYear && <><div className="ttp-burst"><Fireworks /></div><div className="ttp-burst"><Fireworks /></div></>}
      </div>
      {screen !== "playing" && !reducedMotion && <div className="ttp-effects"><HolidayMotionButton /></div>}
    </>
  );
}
