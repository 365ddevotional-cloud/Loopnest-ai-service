import { translateAppText as tx } from "@/utils/i18n";
import { useI18n } from "@/hooks/useI18n";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GOOGLE_PLAY_URL } from "@/lib/google-play";

export function GooglePlayReviewLink({ christmas = false }: { christmas?: boolean } = {}) {
  useI18n();
  return (
    <Button asChild variant="outline" className={christmas ? "border-[#ad7c2a] bg-[#f6dfa1] font-semibold text-[#3a2910] hover:bg-[#efd083] hover:text-[#3a2910]" : undefined}>
      <a href={GOOGLE_PLAY_URL} target="_blank" rel="noopener noreferrer">
        <Star aria-hidden="true" /> {tx("Rate us on Google Play")} </a>
    </Button>
  );
}
