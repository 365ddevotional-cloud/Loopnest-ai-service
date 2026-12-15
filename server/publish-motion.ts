import {createHash} from 'node:crypto';
import {pool} from './db';
import {getMusicDownloadUrl} from './integrations/object_storage/routes';
import {musicRegions, readMusicPrices, regionalMusicPrice} from './music-regions';
import {getMusicProduct} from '../shared/music-products';
import {musicAlbumSchema} from '../shared/music-albums';
import release from './christmas-motion.json';
import lyrics from './christmas-motion-lyrics.json';

const slug="christmas-in-motion";
const revision=createHash("sha256").update(JSON.stringify(release)).digest("hex").slice(0,32);
const audioPath=(uuid:string)=>"/objects/uploads/"+uuid;
const tracks=release.map(s=>({slug:s.slug,title:s.title,audio:audioPath(s.mp3.uuid),video:audioPath(s.mp4.uuid)}));

async function verifyFile(file:typeof release[number]["mp3"],format:"mp3"|"mp4"){
  const url=await getMusicDownloadUrl(audioPath(file.uuid),"Christmas in Motion",format,180);
  const response=await fetch(url,{signal:AbortSignal.timeout(90000),redirect:"error"});
  if(response.status!==200 || !response.body || Number(response.headers.get("content-length"))!==file.bytes){
    await response.body?.cancel();
    throw new Error("delivery "+response.status);
  }
  const hash=createHash("sha256");
  const reader=response.body.getReader();
  for(;;){const {value,done}=await reader.read();if(done)break;hash.update(value);}
  if(hash.digest("hex")!==file.sha)throw new Error("checksum");
}

// Release only once, without overwriting a subsequent admin revision or a
// different recording. Validate the exact private objects before going live.
export async function publishMotion(){
  if((await pool.query("SELECT 1 FROM music_album_revisions WHERE album_slug=$1",[slug])).rowCount)return;
  const prices=readMusicPrices(process.env.MUSIC_REGIONAL_PRICES_JSON);
  const mp3:Record<string,number>={},mp4:Record<string,number>={};
  for(const [country,price] of Object.entries(prices)){
    if(!musicRegions[country]?.stripe)continue;
    const video=regionalMusicPrice(country,1,prices,getMusicProduct("video:standard"));
    if(6*price.single>=50 && 6*price.single<=10000000)mp3[country]=6*price.single;
    if(video.ready && video.cents && 6*video.cents>=50 && 6*video.cents<=10000000)mp4[country]=6*video.cents;
  }
  const album=musicAlbumSchema.parse({slug,title:"Christmas in Motion",slugs:tracks.map(t=>t.slug),
    description:"Seven Christmas songs from SpiritTone Records, from the shepherds’ first glimpse of glory to an extra chair at the family table.",
    cover:"/music/christmas-in-motion.png",mp3,mp4,published:true});
  if(tracks.length!==7 || mp3.US!==300 || mp4.US!==750)throw new Error("release validation");
  for(const song of release){
    await Promise.all([verifyFile(song.mp3,"mp3"),verifyFile(song.mp4,"mp4")]);
  }
  console.log("Motion import verified all 14 checksums");
  const client=await pool.connect();
  try{
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))",[slug]);
    if((await client.query("SELECT 1 FROM music_album_revisions WHERE album_slug=$1",[slug])).rowCount){
      await client.query("ROLLBACK");return;
    }
    const oldIds=[149,150,152,154];
    for(const [i,t] of tracks.entries()){
      const cover="/music/"+t.slug+".png";
      const prior=await client.query("SELECT id,slug,title FROM songs WHERE slug=$1 OR lower(title)=lower($2) FOR UPDATE",[t.slug,t.title]);
      if(i<3){
        const details=lyrics.find(x=>x.slug===t.slug);
        if(prior.rowCount || !details)throw new Error("new title conflict");
        const row=await client.query(`INSERT INTO songs
          (title,slug,scripture_reference,lyrics,audio_url,video_url,download_status,video_download_status,
           artist,producer,label_name,language,genre,song_type,release_year,is_active,cover_image_url,short_description)
          VALUES ($1,$2,$3,$4,$5,$6,'paid','paid','SpiritTone Records','Moses Afolabi','SpiritTone Records',
          'English','Gospel reggae and rap','Christmas',2026,true,$7,$8) RETURNING id`,
          [t.title,t.slug,details.scripture,details.lyrics,t.audio,t.video,cover,"Track "+(i+1)+" from Christmas in Motion."]);
        const id="st"+String(row.rows[0].id).padStart(3,"0");
        const product={id,title:t.title,author:"SpiritTone Records",kind:"Music",sourcePrice:"$0.50",
          requiredFileCount:1,packageFormat:"zip",spiritToneSlug:t.slug,spiritToneSongId:row.rows[0].id,
          description:"Track "+(i+1)+" from Christmas in Motion.",postedAt:"2026-12-15T10:00:00-06:00"};
        await client.query("INSERT INTO ministry_shop_managed_products (id,payload,published) VALUES ($1,$2::jsonb,true)",[id,JSON.stringify(product)]);
      }else{
        if(prior.rowCount!==1||prior.rows[0].id!==oldIds[i-3]||prior.rows[0].slug!==t.slug||prior.rows[0].title!==t.title)throw new Error("existing title conflict");
        const changed=await client.query(`UPDATE songs SET audio_url=$1,video_url=$2,cover_image_url=$3,
          download_status='paid',video_download_status='paid',updated_at=now() WHERE id=$4 AND is_active`,[t.audio,t.video,cover,oldIds[i-3]]);
        if(changed.rowCount!==1)throw new Error("inactive song");
      }
    }
    await client.query("INSERT INTO music_album_revisions (revision,album_slug,payload) VALUES ($1,$2,$3::jsonb)",[revision,slug,JSON.stringify({...album,revision,tracks})]);
    await client.query("INSERT INTO music_albums (slug,revision) VALUES ($1,$2)",[slug,revision]);
    const listing={id:"christmasinmotion",title:album.title,kind:"Music",sourcePrice:"$3.00",useBasePrice:true,author:"SpiritTone Records",description:album.description,postedAt:"2026-12-15T10:01:00-06:00"};
    await client.query("INSERT INTO ministry_shop_managed_products (id,payload,published) VALUES ($1,$2::jsonb,true)",[listing.id,JSON.stringify(listing)]);
    await client.query("COMMIT");
    console.log("Motion import published seven tracks and two album editions");
  }catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
}
