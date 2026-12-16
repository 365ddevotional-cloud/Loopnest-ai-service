import { useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { translateAppText as tx } from "@/utils/i18n";

export function ShopShelf({title,children,count,wide=false,grid=false}:{
  title:string;children:ReactNode;count:number;wide?:boolean;grid?:boolean
}) {
  const ref=useRef<HTMLUListElement>(null);
  const [open,setOpen]=useState(false);
  if (!count) return null;
  const expand=grid||open;
  const shift=(direction:number)=>{
    const el=ref.current;
    if (el) el.scrollBy({left:direction*el.clientWidth*.87,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  };
  return <section className="min-w-0" aria-label={title}>
    <div className="mb-2 flex items-center justify-between gap-2">
      <h2 className="break-words font-serif text-xl font-bold leading-tight text-[#713c2f] dark:text-amber-100 sm:text-2xl">{title}</h2>
      <div className="flex shrink-0 items-center gap-1">
        {!expand && count>2 && <><button type="button" className="hidden rounded-full border p-2 hover:bg-muted sm:block" onClick={()=>shift(-1)} aria-label={tx("Previous")+" · "+title}><ChevronLeft size={18}/></button>
          <button type="button" className="hidden rounded-full border p-2 hover:bg-muted sm:block" onClick={()=>shift(1)} aria-label={tx("Next")+" · "+title}><ChevronRight size={18}/></button></>}
        {!grid && count>1 && <button type="button" className="min-h-11 px-1 text-sm font-semibold text-primary" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?tx("Show less"):tx("See all")+" ("+count+") ›"}</button>}
      </div>
    </div>
    <ul ref={ref} tabIndex={expand?undefined:0} aria-label={title} className={expand
      ? "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      : "grid snap-x snap-mandatory grid-flow-col items-start gap-2.5 overflow-x-auto overscroll-x-contain pb-2 [scrollbar-width:thin] [&>li]:snap-start"}
      style={expand?undefined:{gridAutoColumns:wide?"min(69%, 18rem)":"min(44%, 13rem)"}}>
      {children}
    </ul>
  </section>;
}

export function FeatureArt({image,title,label,credit,book,price}:{
  image?:string|null;title:string;label:string;credit?:string|null;book?:boolean;price?:string
}) {
  const poster = image && !book;
  return <div className={`relative isolate min-h-48 items-center overflow-hidden rounded-2xl bg-teal-950 text-white shadow-sm sm:min-h-64 ${poster?"flex flex-col-reverse sm:flex-row":"flex"}`}>
    {image && <img src={image} alt="" aria-hidden className="absolute inset-0 -z-20 h-full w-full scale-110 object-cover opacity-70 blur-sm" />}
    <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/95 via-black/65 to-transparent" />
    <div className={`min-w-0 flex-1 pl-4 pr-2 sm:pl-8 ${poster?"w-full space-y-1 bg-black/70 py-2.5 sm:space-y-2 sm:bg-transparent sm:py-5":"space-y-2 py-5"}`}>
      <p className="text-[11px] font-bold uppercase tracking-widest text-amber-300 sm:text-sm">{label}</p>
      <h2 className="break-words font-serif text-xl font-bold leading-tight text-white sm:text-3xl md:text-4xl">{title}</h2>
      {credit && <p className="text-sm italic text-white sm:text-lg">{credit}</p>}
      {price && <span className="inline-block rounded-lg bg-black/65 px-2 py-1 font-bold text-white">{price}</span>}
    </div>
    {image && <img src={image} alt="" className={book?"mr-3 my-3 w-[39%] max-w-48 rounded-md shadow-xl":"w-full max-h-[48svh] object-contain sm:w-[48%] sm:max-w-md sm:rounded-lg sm:shadow-xl"} />}
  </div>;
}

export function Features({children,label}:{children:ReactNode[];label:string}) {
  const ref=useRef<HTMLDivElement>(null);
  const [page,setPage]=useState(0);
  if (!children.length) return null;
  return <section aria-label={label}>
    <div ref={ref} className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
      onScroll={e=>{const el=e.currentTarget; setPage(Math.round(Math.abs(el.scrollLeft)/Math.max(1,el.clientWidth)))}}>
      {children.map((child,i)=><div key={i} className="w-full min-w-0 shrink-0 snap-start">{child}</div>)}
    </div>
    {children.length>1 && <div className="flex justify-center">
      {children.map((_,i)=><button type="button" key={i} aria-label={label+" "+(i+1)} aria-pressed={page===i} className="grid h-10 w-10 place-items-center"
        onClick={()=>ref.current?.children[i]?.scrollIntoView({inline:"start",block:"nearest"})}>
        <span className={page===i?"h-2 w-5 rounded-full bg-primary":"size-2 rounded-full bg-muted-foreground/60"} /></button>)}
    </div>}
  </section>;
}
