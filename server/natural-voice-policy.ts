import {createHash} from 'node:crypto';
import {NATURAL_VOICE_MONTHLY_CENTS,NATURAL_VOICE_LEGACY_MONTHLY_CENTS,NATURAL_VOICE_PLAN} from '../shared/natural-voice';
export const naturalHash=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
export function naturalParts(text:string,limit=1800):string[]{
 const result:string[]=[];
 for(const paragraph of text.split(/\n\s*\n/)){
  let rest=paragraph.replace(/\s+/g,' ').trim();
  while(rest.length>limit){let end=rest.lastIndexOf(' ',limit);if(end<limit/2)end=limit;if(/[\uD800-\uDBFF]/.test(rest[end-1]))end--;result.push(rest.slice(0,end).trim());rest=rest.slice(end).trim();}
  if(rest)result.push(rest);
 }
 return result;
}
// Stripe objects are read from Stripe after resolving a locally bound checkout.
// An active flag or a success redirect alone is never proof of payment.
export function naturalPaidPeriod(subscription:any,uid:string,now=Date.now()):number|null{
 const invoice=subscription?.latest_invoice;
 const item=subscription?.items?.data?.[0];const price=item?.price;
 if(subscription?.metadata?.app!==NATURAL_VOICE_PLAN||subscription.metadata.uid!==uid||subscription.status!=='active'||subscription.trial_end||subscription.items?.data?.length!==1||item.quantity!==1||![NATURAL_VOICE_MONTHLY_CENTS,NATURAL_VOICE_LEGACY_MONTHLY_CENTS].includes(price?.unit_amount)||price.currency!=='usd'||price.recurring?.interval!=='month'||price.recurring.interval_count!==1)return null;
 if(!invoice||typeof invoice==='string'||invoice.status!=='paid'||invoice.amount_paid<price.unit_amount||invoice.currency!=='usd')return null;
 const ends=invoice.lines?.data?.map((line:any)=>line.period?.end).filter((n:unknown)=>Number.isSafeInteger(n));
 const end=ends?.length?Math.min(...ends):0;
 return end*1000>now?end*1000:null;
}
