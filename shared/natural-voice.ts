export const NATURAL_VOICE_MONTHLY_CENTS=499;
export const NATURAL_VOICE_LEGACY_MONTHLY_CENTS=899;
export const NATURAL_VOICE_MONTHLY_LABEL='$'+(NATURAL_VOICE_MONTHLY_CENTS/100).toFixed(2);
export const NATURAL_VOICE_PLAN='365-natural-voice-books-v1';
export const NATURAL_VOICE_NAME='Sola';
export const NATURAL_VOICE_PATH='/shop/natural-voice';
export type NaturalVoiceStatus={enabled:boolean;active:boolean;owner?:boolean;cancelAtPeriodEnd?:boolean;paidUntil?:string;voice:string;monthlyCents:number;currency:'USD';trialDays:0};

export const AUDIOBOOK_MUSIC_COMBO_MONTHLY_CENTS=799;
export const AUDIOBOOK_MUSIC_COMBO_MONTHLY_LABEL='$'+(AUDIOBOOK_MUSIC_COMBO_MONTHLY_CENTS/100).toFixed(2);
// This is a display-only preview. Checkout must not accept these estimates.
export type ComboPreviewQuote={currency:string;estimateMajor?:number;available:false};
export function comboPreviewQuote(currency:string,rate?:number):ComboPreviewQuote {
 if(currency==='NGN')return {currency,estimateMajor:11100,available:false};
 if(currency==='USD')return {currency,estimateMajor:AUDIOBOOK_MUSIC_COMBO_MONTHLY_CENTS/100,available:false};
 return {currency,...(typeof rate==='number'&&Number.isFinite(rate)&&rate>0?{estimateMajor:AUDIOBOOK_MUSIC_COMBO_MONTHLY_CENTS/100*rate}:{}),available:false};
}
