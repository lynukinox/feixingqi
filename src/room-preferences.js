import {normalizeCardPool} from './engine.js';
const KEY='flight-room-preferences-v1';
export function readPreferences(storage){
 try{storage??=globalThis.localStorage;const p=JSON.parse(storage.getItem(KEY)||'{}'),out={};
 if(!p||typeof p!=='object')return out;
 if(typeof p.name==='string'&&/^[-\p{L}\p{N}_ .]{1,12}$/u.test(p.name.trim()))out.name=p.name.trim();
 if(['classic','skills','skills2v2'].includes(p.rules))out.rules=p.rules;
 if([3,4].includes(p.finishGoal))out.finishGoal=p.finishGoal;
 try{if(p.cardPool)out.cardPool=normalizeCardPool(p.cardPool);}catch{}
 return out;}catch{return {};}
}
export function savePreferences(value,storage){try{storage??=globalThis.localStorage;const previous=readPreferences(storage);const candidate=readPreferences({getItem:()=>JSON.stringify(value)});storage.setItem(KEY,JSON.stringify({...previous,...candidate}));return true;}catch{return false;}}
