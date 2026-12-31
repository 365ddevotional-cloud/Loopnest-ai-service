// Client-only ZIP STORE writer. No server-side copies, compression or upload.
export function makeZip(entries) {
  const enc = new TextEncoder();
  const table = new Uint32Array(256);
  for (let i=0;i<256;i++) { let c=i; for(let j=0;j<8;j++) c=(c>>>1)^((c&1)?0xedb88320:0); table[i]=c; }
  const parts=[], central=[];
  let offset=0, centralSize=0;
  for(const {name,bytes} of entries) {
    const n=enc.encode(name);
    if(!n.length||n.length>255||bytes.length>0x7fffffff||offset+bytes.length>0x7fffffff) throw Error('Package too large');
    let crc=0xffffffff;
    for(const b of bytes) crc=table[(crc^b)&255]^(crc>>>8);
    crc=(crc^0xffffffff)>>>0;
    const h=new Uint8Array(30+n.length), v=new DataView(h.buffer);
    v.setUint32(0,0x04034b50,true); v.setUint16(4,20,true); v.setUint16(6,0x800,true);
    v.setUint16(12,33,true); v.setUint32(14,crc,true); v.setUint32(18,bytes.length,true);
    v.setUint32(22,bytes.length,true); v.setUint16(26,n.length,true); h.set(n,30);
    const d=new Uint8Array(46+n.length), w=new DataView(d.buffer);
    w.setUint32(0,0x02014b50,true); w.setUint16(4,20,true); w.setUint16(6,20,true);
    w.setUint16(8,0x800,true); w.setUint16(14,33,true); w.setUint32(16,crc,true);
    w.setUint32(20,bytes.length,true); w.setUint32(24,bytes.length,true); w.setUint16(28,n.length,true);
    w.setUint32(42,offset,true); d.set(n,46);
    parts.push(h,bytes); central.push(d); centralSize+=d.length; offset+=h.length+bytes.length;
  }
  const end=new Uint8Array(22), e=new DataView(end.buffer);
  e.setUint32(0,0x06054b50,true); e.setUint16(8,entries.length,true); e.setUint16(10,entries.length,true);
  e.setUint32(12,centralSize,true); e.setUint32(16,offset,true);
  return new Blob([...parts,...central,end],{type:"application/zip"});
}
