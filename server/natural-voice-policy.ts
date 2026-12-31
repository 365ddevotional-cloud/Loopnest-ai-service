import {createHash} from 'node:crypto';
import {membershipPriceAllowed} from '../shared/natural-voice';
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
 if(!membershipPriceAllowed(subscription?.metadata?.app,price?.currency,price?.unit_amount)||subscription.metadata.uid!==uid||subscription.status!=='active'||subscription.trial_end||subscription.items?.data?.length!==1||item.quantity!==1||price.recurring?.interval!=='month'||price.recurring.interval_count!==1)return null;
 if(!invoice||typeof invoice==='string'||invoice.status!=='paid'||invoice.amount_paid<price.unit_amount||invoice.currency!==price.currency)return null;
 const ends=invoice.lines?.data?.map((line:any)=>line.period?.end).filter((n:unknown)=>Number.isSafeInteger(n));
 const end=ends?.length?Math.min(...ends):0;
 return end*1000>now?end*1000:null;
}

export function paidGoldPeriod(sub:any,uid:string,now=Date.now()){
 const end=naturalPaidPeriod(sub,uid,now),invoice=sub?.latest_invoice,line=invoice?.lines?.data?.[0],price=sub?.items?.data?.[0]?.price;
 if(!end||!['365-audiobook-gold-combo-v1','365-gold-regional-v1'].includes(sub.metadata.app)||!invoice.id||!sub.id||invoice.amount_paid!==price.unit_amount||invoice.amount_remaining!==0||!['subscription_create','subscription_cycle'].includes(invoice.billing_reason)||invoice.lines.has_more||invoice.lines.data.length!==1||line.quantity!==1||line.pricing?.price_details?.price!==price.id||line.parent?.subscription_item_details?.proration!==false||!Number.isSafeInteger(line.period.start)||line.period.start>=line.period.end)return null;
 return {invoice:invoice.id,start:line.period.start,end:line.period.end};
}
