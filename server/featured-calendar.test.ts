import {test} from "node:test";
import assert from "node:assert/strict";
import {dailySongs,protectedSongs,houstonDate} from "../shared/featured-calendar";
import {musicAlbumSchema} from "../shared/music-albums";
import { publicSongTexts, shopSongText, withLyrics } from "./song-lyrics";
import archived from "./shop-lyrics.json";
import originals from "./recording-lyrics.json";
const library=[...protectedSongs].map(slug=>({slug,isActive:true,audioUrl:"recording",lyrics:"First verse"}));
test("December selections and the New Year weekend keep their intended calendar slots",()=>{
  const schedule = new Map([[15,"leave-a-light-in-the-window"],[16,"pull-up-one-more-chair"],[18,"the-shepherds-couldnt-keep-still"],[20,"come-and-see-what-love-has-done"],[22,"bethlehem-pass-the-joy-along"],[24,"manger-light-midnight-groove"],[27,"we-went-home-another-way"]] as [number,string][]);
  const seen=new Set<string>();
  for(let i=0;i<20;i++){
    const d=new Date(Date.UTC(2026,11,15+i,12));
    const date=houstonDate(d);
    const title=date.startsWith("2027-01-") ? "we-went-home-another-way" : schedule.get(15+i);
    const picks=dailySongs(library,date);
    assert.deepEqual(picks.map(s=>s.slug),title?[title]:[]);
    assert.deepEqual(dailySongs(library.filter(s=>s.slug!==title),date),[]);
    for(const pick of picks) seen.add(pick.slug);
  }
  assert.equal(seen.size,7);
  assert.deepEqual(dailySongs(library,houstonDate(new Date("2027-01-04T05:59:59Z"))).map(s=>s.slug),["we-went-home-another-way"]);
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


test("a missing lyric sheet leaves just that date empty", () => {
  const missing = library.map(s => ({ ...s, lyrics: s.slug.startsWith("the-fruit") ? " " : s.lyrics }));
  assert.deepEqual(dailySongs(missing, "2027-01-04"), []);
  assert.deepEqual(dailySongs(missing, "2027-01-05"), dailySongs(library, "2027-01-05"));
  assert.deepEqual(dailySongs(library.map(s => ({ ...s, lyrics: "Lyrics not yet available." })), "2026-12-15"), []);
});
test("weekly feature and shop resolve the same recording, respecting later corrections", () => {
  const song = { ...library[0], slug:"leave-a-light-in-the-window", title:"Leave a Light in the Window", id:149, lyrics:"" };
  const rows = publicSongTexts([song]);
  const pick = dailySongs(rows, "2026-12-15")[0];
  assert.match(pick.lyrics, /The last bus leaves the station/);
  assert.match(pick.lyrics, /light on the porch/);
  const product = {id:"st149", title:song.title, spiritToneSlug:song.slug};
  assert.equal(shopSongText(product, new Map([[song.slug, pick]])).lyrics, pick.lyrics);
  assert.equal(withLyrics({...song,lyrics:"Corrected text"}).lyrics,"Corrected text");
  assert.equal(withLyrics({...song,id:400}).lyrics,"");
});
test("archived song sheets have words without generation instructions or conversation", () => {
  for (const entry of [...Object.values(originals), ...Object.values(archived)]) {
    assert.ok(entry.lyrics.length > 120);
    assert.doesNotMatch(entry.lyrics,/ChatGPT said|Style Prompt:|You said:|Would you like|not yet available/i);
  }
  assert.equal(shopSongText({id:"x29Tw",title:"Other album"},new Map()).lyrics,"");
  assert.equal(archived.x29Tw.lyrics.match(/^[1-5]\. /gm)?.length,5);
});
