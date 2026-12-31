export const NATURAL_VOICE_MONTHLY_CENTS=499;
export const NATURAL_VOICE_LEGACY_MONTHLY_CENTS=899;
export const NATURAL_VOICE_MONTHLY_LABEL='$'+(NATURAL_VOICE_MONTHLY_CENTS/100).toFixed(2);
export const NATURAL_VOICE_PLAN='365-natural-voice-books-v1';
export const NATURAL_VOICE_NAME='Sola';
export const NATURAL_VOICE_PATH='/shop/natural-voice';
export type NaturalVoiceStatus={enabled:boolean;active:boolean;owner?:boolean;cancelAtPeriodEnd?:boolean;paidUntil?:string;voice:string;monthlyCents:number;currency:string;trialDays:0};

export const AUDIOBOOK_MUSIC_COMBO_MONTHLY_CENTS=799;
export const AUDIOBOOK_MUSIC_COMBO_MONTHLY_LABEL='$'+(AUDIOBOOK_MUSIC_COMBO_MONTHLY_CENTS/100).toFixed(2);

export const COMBO_PLAN='365-audiobook-gold-combo-v1';
export const GOLD_PLAN='365-gold-regional-v1';
export type MembershipPlan='audiobook'|'gold'|'combo';
export function membershipTag(plan:MembershipPlan){return plan==='combo'?COMBO_PLAN:plan==='gold'?GOLD_PLAN:NATURAL_VOICE_PLAN;}
export function membershipOffer(plan:MembershipPlan,country:string|null){
 const combo=plan==='combo';
 if(country==='NG')return {currency:'NGN',amount:combo?800000:400000};
 // GHS is not a supported checkout currency on this account; use the existing Ghana USD fallback pattern.
 if(country==='GH')return {currency:'USD',amount:combo?449:249};
 return {currency:'USD',amount:combo?799:499};
}
export function membershipPriceAllowed(tag:string,currency:string,amount:number){
 const plan=tag===COMBO_PLAN?'combo':tag===GOLD_PLAN?'gold':tag===NATURAL_VOICE_PLAN?'audiobook':null;
 return !!plan&&(['US','NG','GH'].some(country=>{const offer=membershipOffer(plan,country);return offer.currency.toLowerCase()===currency&&offer.amount===amount;})||(plan==='audiobook'&&currency==='usd'&&amount===899));
}
export type ComboPreviewQuote={currency:string;estimateMajor?:number;available:boolean;country?:string;offers?:Record<MembershipPlan,{currency:string;amount:number}>;goldAvailable?:boolean};
export function comboPreviewQuote(currency:string,rate?:number):ComboPreviewQuote {
 if(currency==='NGN')return {currency,estimateMajor:8000,available:false};
 if(currency==='GHS')return {currency,estimateMajor:55,available:false};
 if(currency==='USD')return {currency,estimateMajor:7.99,available:false};
 return {currency,...(typeof rate==='number'&&Number.isFinite(rate)&&rate>0?{estimateMajor:7.99*rate}:{}),available:false};
}
