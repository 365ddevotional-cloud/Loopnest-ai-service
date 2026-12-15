import type { Express } from "express";
import { raw } from "express";
import { createHash, verify } from "node:crypto";
import { S3Client, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import songs from "./christmas-motion.json";

// Temporary delivery of the 14 approved assets. This only stages immutable
// content. It cannot select a storage path, publish, or grant read access.
const publicKey = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEA2z3hoA8YrGU51tE+RSLIIrH0ZYpfZo+Yf8ih17kKEHE=
-----END PUBLIC KEY-----
`;
const expected = songs.flatMap(song=>[song.mp3,song.mp4]);
export function seasonalDelivery(app:Express) {
  const route="/api/music-releases/christmas-in-motion/assets/:digest";
  app.put(route,(req,res,next)=>{
    const file=expected.find(x=>x.sha===req.params.digest);
    const signature=req.get("x-release-signature")||"";
    if (!file || Date.now()>Date.parse("2026-12-15T22:00:00Z") ||
       signature.length!==88 || !verify(null, Buffer.from("motion-2026:"+file.sha),publicKey,Buffer.from(signature,"base64")))
      return res.sendStatus(403);
    if(!req.is("application/octet-stream")||Number(req.get("content-length"))!==file.bytes)return res.sendStatus(400);
    next();
  },raw({type:"application/octet-stream",limit:"24mb",inflate:false}),async(req,res)=>{
    const file=expected.find(x=>x.sha===req.params.digest);
    if(!file || !Buffer.isBuffer(req.body) || req.body.length!==file.bytes ||
        createHash("sha256").update(req.body).digest("hex")!==file.sha)return res.sendStatus(422);
    const env=process.env;
    const accessKeyId=env.SHOP_IMPORT_R2_ACCESS_KEY_ID ?? env.SHOP_R2_ACCESS_KEY_ID;
    const secretAccessKey=env.SHOP_IMPORT_R2_SECRET_ACCESS_KEY ?? env.SHOP_R2_SECRET_ACCESS_KEY;
    const Bucket=env.SHOP_R2_PRIVATE_BUCKET;
    if(!Bucket || Bucket===env.R2_BUCKET_NAME || !accessKeyId || !secretAccessKey || !env.R2_ACCOUNT_ID)
      return res.sendStatus(503);
    const client=new S3Client({region:"auto",endpoint:"https://"+env.R2_ACCOUNT_ID+".r2.cloudflarestorage.com",
      credentials:{accessKeyId,secretAccessKey},requestChecksumCalculation:"WHEN_REQUIRED"});
    const target={Bucket,Key:"music-releases/"+file.sha+"."+file.format};
    try {
      await client.send(new PutObjectCommand({...target,Body:req.body,IfNoneMatch:"*",Metadata:{sha256:file.sha},
        ContentType:file.format==="mp3"?"audio/mpeg":"video/mp4"})).catch(e=>{
          if(e?.$metadata?.httpStatusCode!==412) throw e;
        });
      const meta=await client.send(new HeadObjectCommand(target));
      if(meta.ContentLength!==file.bytes || meta.Metadata?.sha256!==file.sha)return res.sendStatus(409);
      res.status(201).json({sha256:file.sha,bytes:file.bytes});
    }catch(e:any){console.error("Music delivery failed",e?.name,e?.$metadata?.httpStatusCode);res.sendStatus(502);}
    finally{client.destroy();}
  });
}
