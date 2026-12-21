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

// Light positions follow the fairy lights in the 1672 x 941 photograph.
const treeLights = [
  [206, 309], [240, 355], [193, 385], [144, 421], [208, 434],
  [263, 427], [295, 471], [228, 490], [161, 495], [115, 549],
  [188, 573], [263, 553], [315, 537], [348, 613], [255, 629],
  [153, 641], [78, 680], [160, 714], [262, 706], [353, 684],
  [370, 765], [263, 793], [152, 800], [72, 770],
];

function WinterChapel({ lights }: { lights: boolean }) {
  return (
    <div className="ttp-winter-scene">
      {lights && (
        <svg viewBox="0 0 1672 941" preserveAspectRatio="none" width="100%" height="100%">
          {treeLights.map(([cx, cy], i) => (
            <circle key={i} className="devotional-holiday-bulb" cx={cx} cy={cy} r="5"
              style={{ animationDelay: `-${i * .19}s` }}
              fill={["#fff1ba", "#ff6254", "#8cfcdc", "#fff2ba"][i % 4]} />
          ))}
        </svg>
      )}
    </div>
  );
}

export function PromiseScenery({ screen }: { screen: Screen }) {
  const { stage, paused, reducedMotion } = useHolidaySeason();
  const newYear = stage === "fireworks";
  return (
    <>
      <div className="ttp-scenery" data-holiday-static={paused || reducedMotion || screen === "playing"} aria-hidden="true">
        <WinterChapel lights={stage === "lights"} />
        <div className="ttp-stars" />
        {stage === "lights" && <SideLights count={12} />}
        {newYear && <><div className="ttp-burst"><Fireworks /></div><div className="ttp-burst"><Fireworks /></div></>}
      </div>
      {screen !== "playing" && !reducedMotion && <div className="ttp-effects"><HolidayMotionButton /></div>}
    </>
  );
}
