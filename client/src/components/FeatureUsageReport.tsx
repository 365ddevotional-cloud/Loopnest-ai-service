import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { featureUsageLabels, type FeatureUsageEvent } from "@shared/feature-usage";
import { READING_LANGUAGES } from "@shared/reading-languages";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type UsageRow = { event: FeatureUsageEvent; language: string; total: number; browserDays: number };

export function FeatureUsageReport({ owner }: {
  owner?: { uid: string; getIdToken: () => Promise<string | null> };
}) {
  const [days, setDays] = useState(30);
  const usage = useQuery<UsageRow[]>({
    queryKey: ["feature-usage", owner?.uid ?? "admin-session", days],
    gcTime: 0,
    refetchOnMount: "always",
    retry: false,
    queryFn: async () => {
      const token = owner && await owner.getIdToken();
      if (owner && !token) throw new Error("Owner sign-in expired");
      const response = await fetch(`/api/admin/feature-usage?days=${days}`, {
        cache: "no-store",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!response.ok) throw new Error("Could not load feature usage");
      return response.json();
    },
  });

  function row(label: string, event: FeatureUsageEvent, language = "") {
    const counts = usage.data?.find(item => item.event === event && item.language === language);
    return (
      <tr key={language || event} className="border-t">
        <th scope="row" className="py-2 pr-2 text-left font-medium">{label}</th>
        <td className="px-2 text-right tabular-nums">{(counts?.total ?? 0).toLocaleString()}</td>
        <td className="pl-2 text-right tabular-nums">{(counts?.browserDays ?? 0).toLocaleString()}</td>
      </tr>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Feature usage</CardTitle>
        <label className="flex items-center gap-2 text-sm">Date range
          <select className="rounded border bg-background p-1" value={days} onChange={e => setDays(Number(e.target.value))}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        </label>
      </CardHeader>
      <CardContent>
        {usage.isPending && <p role="status">Loading statistics…</p>}
        {usage.isError && <p role="alert">Statistics couldn’t load. <button className="underline" onClick={() => void usage.refetch()}>Try again</button></p>}
        {usage.data && <>
          <table className="w-full text-sm">
            <thead><tr><th scope="col" className="text-left">Activity</th><th scope="col" className="px-2 text-right">Total</th><th scope="col" className="text-right">Browser-days</th></tr></thead>
            <tbody>
              {(Object.keys(featureUsageLabels) as FeatureUsageEvent[]).filter(event => event !== "language_select").map(event => row(featureUsageLabels[event], event))}
              <tr><th scope="colgroup" colSpan={3} className="pt-4 pb-2 text-left">Language selections</th></tr>
              {READING_LANGUAGES.map(language => row(language.label, "language_select", language.code))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-muted-foreground">Browser-days count a browser once per day for each activity. Repeat activity on another day counts again.</p>
        </>}
      </CardContent>
    </Card>
  );
}
