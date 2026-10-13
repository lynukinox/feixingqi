import {existsSync,readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {dirname} from 'node:path';
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
const hash=value=>createHash('sha256').update(value).digest();
export function loadInboxKey(path){
  if(process.env.IDEA_ADMIN_KEY)return process.env.IDEA_ADMIN_KEY;
  if(existsSync(path))return readFileSync(path,'utf8').trim();
  mkdirSync(dirname(path),{recursive:true});const key=randomBytes(32).toString('hex');
  writeFileSync(path,key+'\n',{mode:0o600,flag:'wx'});return key;
}
export function createIdeaInbox(path,adminKey){
  let items=[];
  if(path&&existsSync(path)){const data=JSON.parse(readFileSync(path,'utf8'));if(data.version!==1||!Array.isArray(data.items))throw Error('统一收件箱存档格式无效');items=data.items;}
  function save(next){if(path){mkdirSync(dirname(path),{recursive:true});writeFileSync(path+'.tmp',JSON.stringify({version:1,items:next}));renameSync(path+'.tmp',path);}items=next;}
  const owner=token=>{if(typeof token!=='string'||!/^[a-f0-9]{48}$/.test(token))throw Error('投稿凭据无效');return hash(token).toString('hex');};
  const admin=key=>{if(!adminKey||typeof key!=='string'||key.length>256||!timingSafeEqual(hash(key),hash(adminKey)))throw Error('管理密钥无效');};
  const clean=({ownerHash,requestId,...item})=>item;
  return {
    submit({token,name,title,effect,requestId}){
      const ownerHash=owner(token);
      if(typeof requestId!=='string'||!/^[a-zA-Z0-9-]{8,64}$/.test(requestId))throw Error('提交标识无效');
      const previous=items.find(i=>i.ownerHash===ownerHash&&i.requestId===requestId);if(previous)return {id:previous.id};
      for(const [value,max] of [[name,12],[title,24],[effect,500]])if(typeof value!=='string'||!value.trim()||value.trim().length>max)throw Error('昵称限12字、卡名限24字、效果限500字');
      if(items.length>=5000)throw Error('收件箱已满，请稍后再试');
      if(items.filter(i=>i.ownerHash===ownerHash&&i.createdAt>Date.now()-86400000).length>=10)throw Error('每天最多提交10条创意');
      const item={id:randomBytes(16).toString('hex'),ownerHash,requestId,author:name.trim(),title:title.trim(),effect:effect.trim(),status:'pending',createdAt:Date.now()};
      save([...items,item]);return {id:item.id};
    },
    list({token,key,status='all',page=0}){
      let rows;if(key!==undefined){admin(key);rows=items;}else {const who=owner(token);rows=items.filter(i=>i.ownerHash===who);}
      if(!['all','pending','accepted','implemented','declined'].includes(status)||!Number.isInteger(page)||page<0)throw Error('筛选参数无效');
      rows=rows.filter(i=>status==='all'||i.status===status).slice().reverse();return {items:rows.slice(page*30,page*30+30).map(clean),total:rows.length};
    },
    review({key,id,status}){admin(key);if(!['pending','accepted','implemented','declined'].includes(status))throw Error('审核状态无效');if(!items.some(i=>i.id===id))throw Error('创意不存在');save(items.map(i=>i.id===id?{...i,status,updatedAt:Date.now()}:i));return {};}
  };
}
