// Only the public USD rate table is requested. Never send visitor location,
// customer information or product data. Estimates are never checkout quotes.
let cached: { rates: Record<string, number>; date: number } | undefined;
let flight: Promise<void> | undefined;
let retryAfter = 0;
export async function shopRate(currency: string) {
  if (currency === "USD") return 1;
  if (!flight && Date.now() >= retryAfter) {
    retryAfter = Date.now() + 900_000;
    flight = (async () => {
      const response = await fetch("https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json",
        {signal: AbortSignal.timeout(3500)});
      if (!response.ok) return;
      const {date, usd} = await response.json();
      const day = Date.parse(date);
      if (!Number.isFinite(day) || day > Date.now()+86400000 || usd?.usd !== 1) return;
      cached = {rates:usd, date:day};
      retryAfter = Date.now()+12*3600000;
    })().catch(()=>{}).finally(()=>{flight=undefined;});
  }
  await flight;
  if (!cached || Date.now()-cached.date > 7*86400000) return;
  const rate = cached.rates[currency.toLowerCase()];
  if (Number.isFinite(rate) && rate > 0) return rate;
}
export function estimateShopPrice(item: {sourcePrice:string; kind:string; replacedBy?:string[]}, country:string, currency:string, rate?:number) {
  if (!rate || item.kind==="Membership" || item.replacedBy || !/^\$\d+\.\d{2}$/.test(item.sourcePrice)) return null;
  const major = Number(item.sourcePrice.slice(1))*rate;
  if (!Number.isFinite(major) || major<=0) return null;
  return { country, currency, estimateMajor:major, ready:false, stripeSupported:false };
}
