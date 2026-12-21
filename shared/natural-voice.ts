export const NATURAL_VOICE_MONTHLY_CENTS=899;
export const NATURAL_VOICE_PLAN='365-natural-voice-books-v1';
export const NATURAL_VOICE_NAME='Sola';
export const NATURAL_VOICE_PATH='/shop/natural-voice';
export type NaturalVoiceStatus={enabled:boolean;active:boolean;owner?:boolean;cancelAtPeriodEnd?:boolean;paidUntil?:string;voice:string;monthlyCents:number;currency:'USD';trialDays:0};
