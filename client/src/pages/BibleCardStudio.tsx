import { useLocation } from "wouter";
import { VerseCardDialog } from "@/components/VerseCardDialog";
import { getChristmasBackground } from "@/hooks/useChristmasBackground";
import { getCardCampaign } from "@/share/cardCampaign";

export default function BibleCardStudio() {
  const [, navigate] = useLocation();
  const preset = getCardCampaign(!!getChristmasBackground());

  return <VerseCardDialog
    mode="card"
    verseText={preset.verseText}
    reference={preset.reference}
    translation={preset.translation}
    initialTheme={preset.theme}
    initialTitle={preset.title}
    onClose={() => navigate("/bible")}
  />;
}
