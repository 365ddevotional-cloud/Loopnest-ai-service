import { featureTileClass } from "./homeFeatureTile";
import { translateAppText as tx } from "@/utils/i18n";
import { useI18n } from "@/hooks/useI18n";
import { useWeeklyBooks } from "@/hooks/useWeeklyBooks";
import { Link } from "wouter";
import { BookOpen } from "lucide-react";
import { WEEKLY_BOOKS_PATH } from "@/lib/shop-books";

export function ShopFeature({ compact = false, christmas = false }: { compact?: boolean; christmas?: boolean } = {}) {
  useI18n();
  const { books } = useWeeklyBooks();
  return (
    <Link
      href={WEEKLY_BOOKS_PATH}
      className={`${compact ? featureTileClass : "mx-auto flex w-full max-w-xl flex-col items-center rounded-xl border bg-card p-3 font-semibold hover:bg-accent/40"} h-auto min-h-16 flex-col gap-0.5 text-center ${christmas ? "!bg-[#17603d] !text-white hover:!bg-[#134e33]" : ""}`}
      data-testid="home-shop-feature"
    >
      {books.length ? (
        <div className="relative mx-1 h-10 w-[5.1rem] max-w-full sm:h-12 sm:w-28" aria-hidden="true">
          {books.map((book, index) => {
            const offset = index - (books.length - 1) / 2;
            return (
              <img
                key={book.id}
                src={book.artworkUrl || book.image}
                alt=""
                className="absolute h-8 w-5 rounded-sm bg-background object-cover shadow-sm ring-1 ring-black/15 sm:h-10 sm:w-7"
                style={{
                  left: `${50 + offset * 17}%`,
                  top: Math.abs(offset) * 3,
                  transform: `translateX(-50%) rotate(${offset * 13}deg)`,
                  transformOrigin: "bottom center",
                  zIndex: 5 - Math.ceil(Math.abs(offset)),
                }}
              />
            );
          })}
        </div>
      ) : <BookOpen className="size-4" aria-hidden="true" />}
      <span>{tx("Books of the Week")}</span>
    </Link>
  );
}
