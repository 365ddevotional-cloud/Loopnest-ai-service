import {test} from "node:test";
import assert from "node:assert/strict";
import {dailySongs,protectedSongs,houstonDate} from "../shared/featured-calendar";
import {musicAlbumSchema} from "../shared/music-albums";
const library=[...protectedSongs].map(slug=>({slug,isActive:true,audioUrl:"recording"}));
test("Christmas calendar through January 3 is unique with or without new songs",()=>{
  for (const items of [library,library.filter(s=>!["pull-up-one-more-chair","bethlehem-pass-the-joy-along","we-went-home-another-way"].includes(s.slug))]){
    const seen=new Set<string>();
    for(let i=0;i<20;i++){
      const d=new Date(Date.UTC(2026,11,15+i,12));
      const picks=dailySongs(items,houstonDate(d));
      assert.equal(picks.length,i<=12&&d.getUTCDate()%2===0?2:1);
      for(const pick of picks){assert.ok(!seen.has(pick.slug));seen.add(pick.slug);}
    }
    assert.equal(seen.size,26);
  }
  assert.equal(houstonDate(new Date("2027-01-04T05:59:59Z")),"2027-01-03");
  const next=Array.from({length:42},(_,i)=>dailySongs(library,houstonDate(new Date(Date.UTC(2027,0,4+i,6))))[0].slug);
  assert.equal(new Set(next).size,42);
  assert.match(next[0],/^the-fruit/);
  assert.ok(next.every(s=>!s.includes("christmas")));
});
test("seven distinct tracks qualify, six or duplicates do not",()=>{
 const album={title:"Season",description:"Christmas",slug:"season",published:true,mp3:{US:300},mp4:{US:750},cover:"/objects/uploads/11111111-1111-1111-1111-111111111111"};
 const slugs=library.slice(0,7).map(s=>s.slug);
 assert.ok(musicAlbumSchema.safeParse({...album,slugs}).success);
 assert.ok(!musicAlbumSchema.safeParse({...album,slugs:slugs.slice(1)}).success);
 assert.ok(!musicAlbumSchema.safeParse({...album,slugs:[...slugs,slugs[0]]}).success);
});
