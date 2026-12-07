import { Helmet } from "react-helmet-async";
import { Link, useLocation } from "wouter";
import { MobileLanguageSwitcher } from "@/components/LanguageSwitcher";
import { ReadingLanguageNotice } from "@/components/ReadingLanguageNotice";

export default function SundaySchoolTranslation() {
  const [, navigate] = useLocation();

  return (
    <section className="mx-auto max-w-xl space-y-4">
      <Helmet><title>Sunday School Translation - 365 Daily Devotional</title></Helmet>
      <Link href="/sunday-school" className="inline-block text-sm font-semibold text-primary underline">
        Back to Sunday School
      </Link>
      <h1 className="font-serif text-3xl font-bold text-primary">Sunday School Translation</h1>
      <ReadingLanguageNotice showSwitcher={false} />
      <MobileLanguageSwitcher onSelect={() => navigate("/sunday-school")} />
    </section>
  );
}
