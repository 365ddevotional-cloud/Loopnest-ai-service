// Formatting only. Regional price tables must remain on the server.
export function formatMusicPrice(amount: number, currency: string) {
  const divisor = ['XOF','XAF','RWF','KRW','VUV','MGA'].includes(currency) ? 1 : ['KWD','OMR'].includes(currency) ? 1000 : 100;
  if (currency === "NGN") return "₦" + new Intl.NumberFormat("en-NG", {minimumFractionDigits:2, maximumFractionDigits:2}).format(amount / 100);
  const locale = currency === 'GHS' ? 'en-GH' : 'en';
  return new Intl.NumberFormat(locale, {style:'currency', currency, currencyDisplay:'symbol', maximumFractionDigits: currency === 'UGX' ? 0 : undefined}).format(amount / divisor);
}
