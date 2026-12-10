import { useChristmasBackground } from "@/hooks/useChristmasBackground";
import { useState } from "react";
import { Link } from "wouter";
import { Helmet } from "react-helmet-async";

const readings = [
  { date: "2026-01-18", title: "A Prayer for Spiritual Insight", reflection: "Ask God to help you see one situation with greater wisdom." },
  { date: "2026-05-06", title: "House of Prayer", reflection: "Set aside a particular time and place to pray today." },
  { date: "2026-05-24", title: "Prayer Covering", reflection: "Pray by name for someone you care for." },
  { date: "2026-06-08", title: "Praying in the Spirit", reflection: "Take a few quiet minutes to pray and listen." },
  { date: "2026-06-19", title: "Spirit Intercession", reflection: "Bring a concern to God even if you struggle to find the words." },
  { date: "2026-03-13", title: "Standing Strong Through Prayer", reflection: "Choose one challenge and pray about it again today." },
  { date: "2026-11-26", title: "Anointed Purpose | Thanksgiving Day", reflection: "Name three things for which you can thank God." },
] as const;

const prayerBooks = [
  { id: "6cd8c9e3280740b09b8d03051bca95d8", title: "Let’s Pray Ahead", detail: "2,000 prayers for the year ahead and what comes next" },
  { id: "3ac26146b37f4f5090cd08848cbf2156", title: "5,000 Targeted Prayers — Volume I", detail: "Faith, family, work, and everyday life" },
  { id: "01473b3527d7449990da4a7f345e8871", title: "5,000 Targeted Prayers — Volume II", detail: "Protection, freedom, restoration, and legacy" },
] as const;

const storageKey = "reading-plan-learning-to-pray";

function readProgress(): string[] | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(saved) ? readings.filter(({ date }) => saved.includes(date)).map(({ date }) => date) : [];
  } catch {
    return null;
  }
}

export default function PrayerReadingPlan() {
  const christmas = useChristmasBackground();
  const [completed, setCompleted] = useState(() => readProgress() ?? []);

  function toggleDay(date: string) {
    const current = readProgress() ?? completed;
    const next = current.includes(date) ? current.filter(item => item !== date) : [...current, date];
    setCompleted(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5 pb-12">
      <Helmet><title>Learning to Pray – 365 Daily Devotional</title></Helmet>
      <div className={`space-y-5 ${christmas.className}`} style={christmas.style}>
        <Link href="/" className="text-sm font-semibold text-primary underline">Back to Today</Link>
        <h1 className="font-serif text-3xl font-bold text-primary">Learning to Pray</h1>
        <p>Seven devotionals, each with a simple way to put the reading into practice.</p>
      </div>
      <p aria-live="polite" className="text-sm font-semibold" data-testid="prayer-plan-progress">{completed.length} of 7 days completed</p>
      <ol className="space-y-3">
        {readings.map(({date, title, reflection}, index) => (
          <li key={date} className="space-y-2 rounded-lg border bg-card p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Day {index + 1}</p>
            <Link href={`/devotional/${date}`} className="block font-serif text-xl font-bold text-primary underline">{title}</Link>
            <p className="text-sm">{reflection}</p>
            <label className="flex w-fit cursor-pointer items-center gap-2 py-1 text-sm font-semibold">
              <input type="checkbox" checked={completed.includes(date)} onChange={() => toggleDay(date)} aria-label={`Mark day ${index + 1} complete`} />
              Mark complete
            </label>
          </li>
        ))}
      </ol>
      <section aria-labelledby="prayer-plan-books">
        <h2 id="prayer-plan-books" className="mb-3 font-serif text-xl font-bold text-primary">Books for Your Prayer Life</h2>
        <ul className="grid gap-2 sm:grid-cols-3">
          {prayerBooks.map(({ id, title, detail }) => (
            <li key={id}>
              <Link href={`/shop/${id}`} className="flex h-full items-center gap-3 rounded-lg border bg-card p-3 hover:bg-accent focus-visible:ring-2 focus-visible:ring-primary">
                <img src={`/api/ministry-shop/art/${id}`} alt="" width={42} height={56} loading="lazy" className="h-14 w-[42px] shrink-0 rounded object-cover" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{title}</span>
                  <span className="block text-xs text-muted-foreground">{detail}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}
