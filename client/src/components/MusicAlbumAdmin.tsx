import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useUpload } from "@/hooks/use-upload";
import type { MusicAlbum, StoredMusicAlbum } from "../../../shared/music-albums";

type Song = { slug: string; title: string; isActive: boolean };
const blank: MusicAlbum = { slug: "", title: "", description: "", cover: "", slugs: [], mp3: {}, mp4: {}, published: false };
const displayPrices = (prices: Record<string, number>) => Object.entries(prices).map(([region, cents]) => `${region}=${cents}`).join("\n");
function readPrices(value: string) {
  return Object.fromEntries(value.split(/\n/).filter(line => line.trim()).map(line => {
    const match = /^([A-Z]{2})\s*=\s*(\d+)$/.exec(line.trim());
    if (!match) throw new Error("Enter one region and price per line, such as US=550.");
    return [match[1], Number(match[2])];
  }));
}
export default function MusicAlbumAdmin({ songs }: { songs: Song[] }) {
  const [opened, setOpened] = useState(false);
  const [album, setAlbum] = useState<MusicAlbum>(blank);
  const [audio, setAudio] = useState("");
  const [video, setVideo] = useState("");
  const [track, setTrack] = useState("");
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const { uploadFile, isUploading } = useUpload();
  const { data, refetch } = useQuery<{ albums: StoredMusicAlbum[]; stats: { slug: string; format: string; sales: number; downloads: number }[] }>({
    queryKey: ["/api/admin/music-albums"], enabled: opened,
  });
  function edit(item?: StoredMusicAlbum) {
    if (item) {
      const { revision, tracks, ...fields } = item;
      setAlbum(fields);
      setAudio(displayPrices(fields.mp3)); setVideo(displayPrices(fields.mp4));
    } else { setAlbum(blank); setAudio(""); setVideo(""); }
    setStatus("");
  }
  async function save(published: boolean) {
    setPending(true); setStatus("");
    try {
      const response = await fetch("/api/admin/music-albums", { method: "PUT", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({ ...album, mp3: readPrices(audio), mp4: readPrices(video), published }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Album could not be saved.");
      setAlbum(current => ({ ...current, published }));
      setStatus(published ? "Album published." : "Album draft saved.");
      await refetch();
    } catch (error) { setStatus(error instanceof Error ? error.message : "Album could not be saved."); }
    finally { setPending(false); }
  }
  function move(index: number, offset: number) {
    const slugs = [...album.slugs];
    [slugs[index], slugs[index+offset]] = [slugs[index+offset], slugs[index]];
    setAlbum({ ...album, slugs });
  }
  return <details className="rounded-lg border p-4" onToggle={event => setOpened(event.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold">Manage Music Albums</summary>
    {opened && <div className="mt-4 space-y-3">
      <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => edit()}>New album</Button>
        {data?.albums.map(item => <Button variant="outline" key={item.slug} onClick={() => edit(item)}>{item.title} ({item.published ? "Published" : "Draft"})</Button>)}</div>
      <label className="block">Album title<input className="block w-full rounded border bg-background p-2" value={album.title} onChange={e => setAlbum({...album,title:e.target.value})} /></label>
      <label className="block">Album slug<input className="block w-full rounded border bg-background p-2" value={album.slug} onChange={e => setAlbum({...album,slug:e.target.value})} /></label>
      <label className="block">Description<textarea className="block w-full rounded border bg-background p-2" value={album.description} onChange={e => setAlbum({...album,description:e.target.value})} /></label>
      <label className="block">Album cover<input type="file" accept="image/jpeg,image/png,image/webp" disabled={isUploading} onChange={async e => {
        const file = e.target.files?.[0];
        if (!file) return;
        const uploaded = await uploadFile(file);
        if (uploaded) setAlbum(current => ({...current,cover:uploaded.objectPath}));
        else setStatus("Cover upload failed.");
      }} /></label>
      {album.cover && <img src={album.cover} alt="Album cover preview" className="h-24 w-24 rounded object-cover" />}
      <label className="block">Add a track<select className="block w-full bg-background" value={track} onChange={e => setTrack(e.target.value)}>
        <option value="">Select an active song</option>
        {songs.filter(s => s.isActive && !album.slugs.includes(s.slug)).map(s => <option key={s.slug} value={s.slug}>{s.title}</option>)}
      </select></label>
      <Button variant="outline" disabled={!track} onClick={() => {setAlbum({...album,slugs:[...album.slugs,track]});setTrack("");}}>Add track</Button>
      <ol className="list-decimal pl-7">{album.slugs.map((slug,index) => <li key={slug}>
        {songs.find(s => s.slug === slug)?.title ?? slug}
        <Button variant="ghost" size="sm" disabled={index === 0} onClick={() => move(index,-1)}>Up</Button>
        <Button variant="ghost" size="sm" disabled={index === album.slugs.length-1} onClick={() => move(index,1)}>Down</Button>
        <Button variant="ghost" size="sm" onClick={() => setAlbum({...album,slugs:album.slugs.filter(s => s !== slug)})}>Remove</Button>
      </li>)}</ol>
      <p>{album.slugs.length} tracks. Add at least 12. Enter regional prices in minor currency units, one per line. For example, US=550.</p>
      <Button variant="outline" onClick={() => { const units = Math.max(9, Math.round(album.slugs.length * 0.75)); setAudio(`US=${units*50}`); setVideo(`US=${units*125}`); }}>Use suggested U.S. prices</Button>
      <label className="block">MP3 prices<textarea className="block w-full rounded border bg-background p-2" value={audio} onChange={e => setAudio(e.target.value)} /></label>
      <label className="block">MP4 prices<textarea className="block w-full rounded border bg-background p-2" value={video} onChange={e => setVideo(e.target.value)} /></label>
      <details><summary>Preview album</summary><p className="font-semibold">{album.title}</p><p>{album.description}</p><p>{album.slugs.length} tracks</p></details>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={pending || isUploading} onClick={() => save(false)}>{album.published ? "Unpublish and save draft" : "Save draft"}</Button>
        <Button disabled={pending || isUploading} onClick={() => save(true)}>{album.published ? "Publish changes" : "Publish album"}</Button>
      </div>
      {status && <p role="status">{status}</p>}
      {data?.stats.filter(stat => stat.slug === album.slug).map(stat => <p key={stat.format}>{stat.format.toUpperCase()} paid orders: {stat.sales} · Orders with download links issued: {stat.downloads}</p>)}
    </div>}
  </details>;
}
