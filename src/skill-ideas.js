import {escapeHTML} from './online.js';
import './skill-ideas.css';
const labels={pending:'待考虑',accepted:'已采纳',declined:'不采用'};
export function mountSkillIdeas({getContext,request}){
 const dialog=document.createElement('dialog');dialog.id='skill-ideas-dialog';dialog.innerHTML='<button class="close" aria-label="关闭创意箱">×</button><div class="eyebrow">IDEAS FROM EVERYONE</div><h2>技能创意箱</h2><p>一起想新卡，由房主筛选。采纳只加入候选，不会自动改变游戏规则。</p><form id="idea-form"><label for="idea-title">卡牌名称</label><input id="idea-title" maxlength="24" required placeholder="给你的技能起个名字"><label for="idea-effect">技能效果</label><textarea id="idea-effect" maxlength="500" rows="3" required placeholder="对谁使用？有什么效果？持续多久？"></textarea><button type="submit" class="primary-button">提交创意</button></form><p class="idea-status" role="status"></p><div class="idea-list-heading"><h3>本房间的创意</h3><button id="ideas-export" type="button">导出收藏</button></div><div id="idea-list"></div><p class="idea-note">每人最多 10 个，本房间最多 50 个。房间过期后记录不再保留，喜欢的创意请及时导出。</p>';
 document.body.append(dialog);dialog.querySelector('.close').onclick=()=>dialog.close();
 const form=dialog.querySelector('form'),title=dialog.querySelector('#idea-title'),effect=dialog.querySelector('#idea-effect'),status=dialog.querySelector('.idea-status'),list=dialog.querySelector('#idea-list');
 let code=null,items=[],pending=false,submission=null,loaded=false,loadSerial=0,lastListKey='';
 function draw(){
  const context=getContext(),host=context.room?.host===context.memberId,enabled=context.connected&&context.room?.code===code;
  form.querySelector('button').disabled=pending||!enabled;dialog.querySelector('#ideas-export').disabled=!items.length;
  const listKey=JSON.stringify([code,items,host,pending,enabled,loaded]);if(listKey===lastListKey)return;lastListKey=listKey;
  list.innerHTML=items.length?[...items].reverse().map(idea=>`<article class="skill-idea"><header><strong>${escapeHTML(idea.title)}</strong><span data-status="${Object.hasOwn(labels,idea.status)?idea.status:'pending'}">${labels[idea.status]||labels.pending}</span></header><small>提出者：${escapeHTML(idea.author)}</small><p>${escapeHTML(idea.effect)}</p>${host?`<label>房主审核 <select data-review="${escapeHTML(idea.id)}" ${pending||!enabled?'disabled':''}>${Object.entries(labels).map(([value,text])=>`<option value="${value}" ${idea.status===value?'selected':''}>${text}</option>`).join('')}</select></label>`:''}</article>`).join(''):`<p class="idea-empty">${loaded?'还没有创意，来提交第一张吧。':'正在获取房间创意…'}</p>`;
 }
 function update(){const context=getContext();if(context.room?.code!==code){code=context.room?.code??null;items=[];loaded=false;submission=null;loadSerial++;form.reset();status.textContent='';if(dialog.open)dialog.close();}if(dialog.open)draw();}
 function receive(data){if(data.code!==getContext().room?.code)return;code=data.code;items=data.items||[];loaded=true;if(dialog.open)draw();}
 async function reload(){const serial=++loadSerial,current=code;try{const data=await request('idea-list',{});if(serial===loadSerial&&code===current)receive(data);}catch(e){if(serial===loadSerial)status.textContent=e.message;}}
 async function show(){update();if(!code)return;if(!dialog.open)dialog.showModal();draw();await reload();}
 form.addEventListener('input',()=>submission=null);
 form.onsubmit=async event=>{event.preventDefault();if(pending)return;const current=code,payload={title:title.value.trim(),effect:effect.value.trim()};if(!payload.title||!payload.effect){status.textContent='请填写卡牌名称和效果。';return;}
  submission??=crypto.randomUUID();pending=true;draw();status.textContent='正在提交…';
  try{await request('idea-submit',{...payload,requestId:submission});if(current!==code)return;form.reset();submission=null;status.textContent='已提交，等待房主筛选。';await reload();}catch(e){if(current===code)status.textContent=e.message;}finally{pending=false;draw();}
 };
 list.onchange=async event=>{const select=event.target;if(!select.matches('[data-review]')||pending)return;const current=code;pending=true;draw();try{await request('idea-review',{id:select.dataset.review,status:select.value});if(current===code){status.textContent='审核结果已同步给房间成员。';await reload();}}catch(e){if(current===code)status.textContent=e.message;}finally{pending=false;draw();}};
 dialog.querySelector('#ideas-export').onclick=()=>{const text=`飞行棋技能创意 · 房间 ${code}\n采纳仅代表候选，不代表已加入游戏。\n\n`+items.map(i=>`【${labels[i.status]||labels.pending}】${i.title}\n提出者：${i.author}\n${i.effect}`).join('\n\n');const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=`飞行棋技能创意-${code}.txt`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 return {show,update,receive,refresh(){update();if(dialog.open)void reload();}};
}
