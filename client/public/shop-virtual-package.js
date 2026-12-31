import {makeZip} from './virtual-zip.js';
const prepare=document.getElementById('prepare'), status=document.getElementById('status'), progress=document.getElementById('progress'), save=document.getElementById('save');
const token=location.hash.slice(1);history.replaceState(null,'',location.pathname);
let objectUrl;
prepare.addEventListener('click',async()=>{
  prepare.disabled=true;save.hidden=true;progress.value=0;
  if(objectUrl)URL.revokeObjectURL(objectUrl);
  try{
    status.textContent='Checking your download access…';
    const r=await fetch('/api/ministry-shop/virtual-manifest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),cache:'no-store',credentials:'same-origin'});
    if(!r.ok)throw new Error('Download link expired or unavailable. Return to your purchases or membership and request a fresh link.');
    const p=await r.json();
    const entries=[];
    progress.max=p.files.length;
    for(const f of p.files){
      status.textContent='Downloading '+f.name+'…';
      const response=f.url?await fetch(f.url,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'}):null;
      if(response&&!response.ok)throw Error('A source file is temporarily unavailable. Please retry.');
      const bytes=response?new Uint8Array(await response.arrayBuffer()):new TextEncoder().encode(f.text);
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
      if(bytes.length!==f.size||hash!==f.sha)throw Error('A file did not pass its integrity check. Please contact support.');
      entries.push({name:f.name,bytes});progress.value++;
    }
    status.textContent='Creating your ZIP…';
    const zip=makeZip(entries);
    if(zip.size!==p.size)throw Error('Package integrity check failed.');
    objectUrl=URL.createObjectURL(zip);
    save.href=objectUrl;save.download=p.name;save.textContent='Save '+p.name;save.hidden=false;
    status.textContent='Ready. Tap the link to save your ZIP.';
  }catch(e){status.textContent=e.message||'Download could not be prepared. Please try again.';prepare.disabled=false;}
});
