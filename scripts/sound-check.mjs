import {chromium} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const page=await browser.newPage();
 const result=await page.evaluate(async source=>{
   let count=0;const original=AudioContext.prototype.createOscillator;
   AudioContext.prototype.createOscillator=function(){count++;return original.call(this);};
   const {sounds}=await import(URL.createObjectURL(new Blob([source],{type:'text/javascript'})));
   sounds.dice();const muted=count;
   await sounds.enable(true);
   const counts=[];
   for(const card of ['dice','barrier','missile','shield','disrupt','recycle','double','triple','retreat','cruise','steal']){
     sounds.stop();const before=count;sounds.effects([{kind:'card-play',card}]);counts.push(count-before);
   }
   sounds.stop();sounds.move([[0,0],[20,0],[180,0]],400);sounds.effects([{kind:'capture'},{kind:'blocked'}]);sounds.victory();
   await sounds.enable(false);const before=count;sounds.dice();sounds.finish();
   return {muted,counts,staysMuted:before===count};
 },await readFile('src/sound.js','utf8'));
 assert.equal(result.muted,0);assert(result.counts.every(n=>n>0));assert(result.staysMuted);
 console.log('PASS: all 11 card sounds, movement/capture effects, and mute gating in browser AudioContext.');
}finally{await browser.close();}
