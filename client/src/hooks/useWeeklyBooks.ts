import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getWeeklyBooks, type ShopBook } from "@/lib/shop-books";

export function useWeeklyBooks() {
  const [now, setNow] = useState(Date.now);
  const query = useQuery<ShopBook[]>({
    queryKey: ["/api/ministry-shop/catalog"],
    staleTime: 30_000,
  });
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return { ...query, books: getWeeklyBooks(query.data ?? [], now) };
}
