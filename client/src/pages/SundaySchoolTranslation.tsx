import { Helmet } from "react-helmet-async";
import { Link, useLocation } from "wouter";
import { MobileLanguageSwitcher } from "@/components/LanguageSwitcher";
import { ReadingLanguageNotice } from "@/components/ReadingLanguageNotice";

export default function SundaySchoolTranslation({ today = false }: { today?: boolean } = {}) {
  const [, navigate] = useLocation();
  const destination = today ? "/" : "/sunday-school";
  const title = today ? "Today’s Devotional Translation" : "Sunday School Translation";

  return (
    <section className="mx-auto max-w-xl space-y-4">
      <Helmet><title>{title + " - 365 Daily Devotional"}</title></Helmet>
      <Link href={destination} className="inline-block text-sm font-semibold text-primary underline">
        {today ? "Back to Today’s Devotional" : "Back to Sunday School"}
      </Link>
      <h1 className="font-serif text-3xl font-bold text-primary">{title}</h1>
      <ReadingLanguageNotice showSwitcher={false} />
      <MobileLanguageSwitcher onSelect={() => navigate(destination)} />
    </section>
  );
}
