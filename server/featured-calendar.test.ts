import {test} from "node:test";
import assert from "node:assert/strict";
import {dailySongs,protectedSongs,houstonDate} from "../shared/featured-calendar";
import {musicAlbumSchema} from "../shared/music-albums";
const library=[...protectedSongs].map(slug=>({slug,isActive:true,audioUrl:"recording"}));
test("the seven selections play exactly once without filling vacant dates",()=>{
  const schedule = new Map([[15,"leave-a-light-in-the-window"],[16,"pull-up-one-more-chair"],[18,"the-shepherds-couldnt-keep-still"],[20,"come-and-see-what-love-has-done"],[22,"bethlehem-pass-the-joy-along"],[24,"manger-light-midnight-groove"],[27,"we-went-home-another-way"]] as [number,string][]);
  const seen=new Set<string>();
  for(let i=0;i<20;i++){
    const d=new Date(Date.UTC(2026,11,15+i,12));
    const date=houstonDate(d);
    const title=schedule.get(15+i);
    const picks=dailySongs(library,date);
    assert.deepEqual(picks.map(s=>s.slug),title?[title]:[]);
    assert.deepEqual(dailySongs(library.filter(s=>s.slug!==title),date),[]);
    for(const pick of picks) seen.add(pick.slug);
  }
  assert.equal(seen.size,7);
  assert.deepEqual(dailySongs(library,houstonDate(new Date("2027-01-04T05:59:59Z"))),[]);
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
