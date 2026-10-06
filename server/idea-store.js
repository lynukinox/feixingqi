import {existsSync,readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {dirname} from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
const digest=token=>createHash('sha256').update(token).digest('hex');
export function createIdeaStore(path){
 let books=[];
 if(path&&existsSync(path)){const data=JSON.parse(readFileSync(path,'utf8'));if(data.version!==1||!Array.isArray(data.books))throw Error('创意存档格式无效，请保留原文件');books=data.books;}
 const save=()=>{if(!path)return;mkdirSync(dirname(path),{recursive:true});writeFileSync(path+'.tmp',JSON.stringify({version:1,books}),'utf8');renameSync(path+'.tmp',path);};
 function ensure(room){
  let book=books.find(b=>b.id===room.ideaArchiveId);
  if(!book){book={id:randomBytes(16).toString('hex'),code:room.code,createdAt:Date.now(),hostId:room.hostId||room.members[0]?.id,members:[],items:room.ideas||[]};books.push(book);room.ideaArchiveId=book.id;}
  for(const member of room.members){const tokenHash=digest(member.token);if(!book.members.some(m=>m.tokenHash===tokenHash))book.members.push({id:member.id,tokenHash,name:member.name});else book.members.find(m=>m.tokenHash===tokenHash).name=member.name;}
  book.hostId=room.hostId||book.hostId;room.ideas=book.items;save();return book;
 }
 function authorize(id,token){if(typeof id!=='string'||typeof token!=='string'||token.length>128)throw Error('收藏访问凭据无效');const book=books.find(b=>b.id===id),member=book?.members.find(m=>m.tokenHash===digest(token));if(!member)throw Error('无法访问此收藏，请使用原来的浏览器或备份');return {book,member};}
 function discover(tokens){if(!Array.isArray(tokens)||tokens.length>100||tokens.some(t=>typeof t!=='string'||!/^[a-f0-9]{48}$/.test(t)))throw Error('收藏访问凭据无效');const credentials=new Map(tokens.map(token=>[digest(token),token]));return books.flatMap(book=>{const member=book.members.find(m=>credentials.has(m.tokenHash));return member?[{archiveId:book.id,code:book.code,token:credentials.get(member.tokenHash),personal:!!book.personal}]:[];});}
 function personal(token,name){if(typeof token!=='string'||!/^[a-f0-9]{48}$/.test(token)||typeof name!=='string'||!name.trim()||name.trim().length>12)throw Error('请填写 1–12 字昵称');const tokenHash=digest(token);let book=books.find(b=>b.personal&&b.members.some(m=>m.tokenHash===tokenHash));if(!book){if(books.length>=2000)throw Error('收藏库已满，请联系管理员');const id=randomBytes(8).toString('hex');book={id:randomBytes(16).toString('hex'),code:'个人收藏',personal:true,createdAt:Date.now(),hostId:id,members:[{id,tokenHash,name:name.trim()}],items:[]};books.push(book);save();}return {archiveId:book.id,code:book.code,personal:true,token};}
 return {ensure,authorize,save,discover,personal};
}
