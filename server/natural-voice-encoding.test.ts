import {test} from 'node:test';import assert from 'node:assert/strict';import {compactNarration} from './natural-voice-encoding';
test('natural narration is saved as compact mobile-compatible MP3',async()=>{
 const pcm=Buffer.alloc(48000),head=Buffer.alloc(44);head.write('RIFF');head.writeUInt32LE(36+pcm.length,4);head.write('WAVEfmt ',8);head.writeUInt32LE(16,16);head.writeUInt16LE(1,20);head.writeUInt16LE(1,22);head.writeUInt32LE(24000,24);head.writeUInt32LE(48000,28);head.writeUInt16LE(2,32);head.writeUInt16LE(16,34);head.write('data',36);head.writeUInt32LE(pcm.length,40);
 const result=await compactNarration(Buffer.concat([head,pcm]));assert.ok(result.length<pcm.length);assert.ok(result.length>100);assert.ok(result.subarray(0,3).toString()==='ID3'||result[0]===255);
});
