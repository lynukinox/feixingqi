import {HAND_LIMIT,CARDS,cardOptions,RING,moveMultiplier,tripleLayers} from './engine.js';
import {escapeHTML} from './online.js';
import './skills.css';
import {createBoardPicker} from './board-picker.js';
import {cardArt,cardFace} from './card-art.js';

export function mountSkills({getState,getOnline,isBusy,play,discard}) {
  const panel=document.createElement('section');panel.id='skills-panel';panel.className='skills-panel';
  document.querySelector('#piece-actions').after(panel);
  const teammatePanel=document.createElement('section');teammatePanel.className='teammate-hand';teammatePanel.hidden=true;panel.before(teammatePanel);
  let teammateKey='';
  const dialog=document.createElement('dialog');dialog.id='card-dialog';
  dialog.innerHTML='<button class="close" aria-label="取消出牌">×</button><div class="eyebrow">FLIGHT SKILL</div><h2></h2><p class="card-description"></p><form><label for="card-target">选择目标</label><select id="card-target"></select><div id="barrier-map"></div><p class="modal-note">确认后消耗此卡，掷骰前还可继续使用其他卡。</p><button class="primary-button" type="submit">确认使用</button></form>';
  document.body.append(dialog);
  const preview=document.createElement('div');preview.className='card-preview';
  dialog.querySelector('h2').before(preview);
  const picker=createBoardPicker();
  const boardButton=document.createElement('button');boardButton.id='pick-on-board';boardButton.type='button';boardButton.className='secondary-button';boardButton.textContent='在棋盘上选择目标';dialog.querySelector('form').prepend(boardButton);
  let selection=null,lastKey='',renderedKey=null;
  let handScope='';
  function setPanel(markup){
    const state=getState(),scope=`${state.matchId}:${panel.dataset.owner}`,old=panel.querySelector('.skill-hand');
    const template=document.createElement('template');template.innerHTML=markup;const next=template.content.querySelector('.skill-hand');
    if(old&&next&&scope===handScope){
      const scroll=old.scrollLeft,focused=old.contains(document.activeElement)?document.activeElement:null;
      const available=new Map();
      for(const button of old.querySelectorAll('.skill-card')){
        const key=`${button.dataset.kind}:${button.hasAttribute('data-discard')?'discard':'play'}`;
        if(!available.has(key))available.set(key,[]);available.get(key).push(button);
      }
      for(const button of [...next.querySelectorAll('.skill-card')]){
        const key=`${button.dataset.kind}:${button.hasAttribute('data-discard')?'discard':'play'}`,existing=available.get(key)?.shift();
        if(!existing)continue;
        for(const attr of [...existing.attributes])if(!button.hasAttribute(attr.name))existing.removeAttribute(attr.name);
        for(const attr of button.attributes)if(existing.getAttribute(attr.name)!==attr.value)existing.setAttribute(attr.name,attr.value);
        const action=existing.querySelector('.card-action'),label=button.querySelector('.card-action');
        if(action&&label&&action.textContent!==label.textContent)action.textContent=label.textContent;
        button.replaceWith(existing);
      }
      old.replaceChildren(...next.childNodes);next.replaceWith(old);panel.replaceChildren(template.content);old.scrollLeft=scroll;
      if(focused?.isConnected&&!focused.disabled)focused.focus({preventScroll:true});
    }else panel.replaceChildren(template.content);
    handScope=scope;
  }
  dialog.querySelector('.close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{if(!picker.active)selection=null;});
  const confirm=dialog.querySelector('[type=submit]');
  const target=dialog.querySelector('#card-target'),map=dialog.querySelector('#barrier-map');
  function mark(){map.querySelectorAll('[data-option]').forEach(c=>c.classList.toggle('selected',c.dataset.option===target.value));}
  target.onchange=mark;
  dialog.querySelector('form').onsubmit=async e=>{
    e.preventDefault();if(!selection)return;
    const {index,options}=selection,option=target.value===''?null:options[Number(target.value)];if(!option||confirm.disabled)return;
    dialog.close();await play(index,option.args);
  };
  function open(index){
    const state=getState(),options=cardOptions(state,index),kind=state.players[state.current].hand[index];
    if(!options.length)return;
    selection={index,options};
    boardButton.hidden=!['missile','shield','barrier','cruise','bomb'].includes(kind);
    boardButton.onclick=()=>{
      picker.begin({kind,state,options,onBack:()=>dialog.showModal(),onPick:args=>{
        target.value=String(selection.options.findIndex(o=>Object.keys(o.args).every(k=>o.args[k]===args[k])));mark();dialog.showModal();
      }});dialog.close();
    };
    dialog.querySelector('h2').textContent=CARDS[kind].name;
    dialog.dataset.kind=kind;preview.innerHTML=cardArt(kind);
    dialog.querySelector('.modal-note').textContent=kind==='recycle'?'确认后消耗此卡，抽两张牌并直接结束本回合。':'确认后消耗此卡，掷骰前还可继续使用其他卡。';
    dialog.querySelector('.card-description').textContent=CARDS[kind].description;
    confirm.disabled=false;target.disabled=false;
    dialog.querySelector('label[for=card-target]').textContent=kind==='missile'?'选择发射飞机（将命中列出的飞机和城墙）':kind==='dice'?'选择飞机和额外步数':'选择目标';
    target.innerHTML=options.map((o,i)=>`<option value="${i}">${escapeHTML(o.label)}</option>`).join('');
    map.innerHTML=kind==='barrier'?`<p>点击小棋盘选格，也可用上方列表选择。</p><svg viewBox="0 0 950 950" role="group" aria-label="选择城墙位置"><image href="/board.svg" width="950" height="950"/>${options.map((o,i)=>{const [x,y]=RING[o.args.cell];return `<g data-option="${i}" role="button" tabindex="0" aria-label="${o.label}"><circle cx="${x}" cy="${y}" r="24"/><text x="${x}" y="${y+7}" text-anchor="middle">${o.args.cell+1}</text></g>`;}).join('')}</svg>`:'';
    map.querySelectorAll('[data-option]').forEach(g=>{
      const choose=()=>{target.value=g.dataset.option;mark();};g.onclick=choose;
      g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose();}};
    });mark();dialog.showModal();
  }
  function render(){
    const state=getState(),online=getOnline(),room=online?.room;
    panel.hidden=state.rules!=='skills'||(room&&!room.state);
    const viewer=room?.state?state.players[room.members.findIndex(m=>m.id===online.memberId)]:null;
    const teammate=viewer&&state.teamMode?state.players.find(p=>p.id!==viewer.id&&p.id%2===viewer.id%2):null;
    teammatePanel.hidden=!teammate;
    const nextTeammateKey=JSON.stringify(teammate?[teammate.id,teammate.name,teammate.hand]:null);
    if(nextTeammateKey!==teammateKey){
      teammateKey=nextTeammateKey;
      teammatePanel.innerHTML=teammate?`<div class="players-title"><h3>队友 · ${escapeHTML(teammate.name)}</h3><span>${teammate.hand.length} 张手牌</span></div><div class="teammate-cards">${teammate.hand.map(kind=>`<span class="teammate-card" data-team-card="${kind||'hidden'}" title="${escapeHTML(CARDS[kind]?.description||'')}" >${escapeHTML(CARDS[kind]?.name||'隐藏手牌')}</span>`).join('')||'<span class="skill-hint">队友暂无手牌</span>'}</div><p class="teammate-note">手牌互相可见，由队友本人使用</p>`:'';
    }
    const key=JSON.stringify([state.matchId,state.current,state.phase,state.die,state.barriers,state.monsters,state.bombs,state.players.map(p=>[p.ai,p.pieces,p.hand,p.pendingCards,p.shields,p.cruise,p.triple]),!!room,online?.connected,room?online.canPlay():true,isBusy()]);
    if(key!==lastKey){picker.clear();if(dialog.open)dialog.close();}lastKey=key;
    if(panel.hidden)return;
    const owner=room?state.players[room.members.findIndex(m=>m.id===online.memberId)]:state.players[state.current];
    if(!owner)return;panel.dataset.owner=String(owner.id);
    const canPlay=!isBusy()&&!owner.ai&&state.phase==='roll'&&!owner.pendingCards?.length&&(!room||online.canPlay());
    const hidden=!room&&owner.ai;
    const viewKey=JSON.stringify([state.matchId,state.current,state.phase,state.round,state.teamMode,state.barriers,state.monsters,state.bombs,state.players.map(p=>[p.name,p.ai,p.pieces,p.hand,p.pendingCards,p.shields,p.cruise,p.triple,p.completedTurns]),owner.id,!!room,canPlay,hidden,isBusy()]);
    if(viewKey===renderedKey)return;renderedKey=viewKey;
    if(owner.pendingCards?.length&&!hidden){
      const choices=[...owner.hand,owner.pendingCards[0]];
      setPanel(`<div class="players-title"><h3>${escapeHTML(owner.name)} · 选择弃牌</h3><span>${owner.hand.length} / ${HAND_LIMIT}</span></div><p class="skill-hint">手牌已满，还有 ${owner.pendingCards.length} 张新卡待选择。点击弃掉一张旧牌换入新卡，或放弃新卡。</p><div class="skill-hand">${[choices.length-1,...choices.slice(0,-1).map((_,i)=>i)].map(index=>{const kind=choices[index];return `<button class="skill-card" type="button" data-kind="${kind}" data-discard="${index}" ${isBusy()?'disabled':''}>${cardFace(kind,CARDS[kind]?.name||'技能卡',index===owner.hand.length?'新获得 · 放弃此卡':'弃掉此卡，换入新卡')}</button>`;}).join('')}</div>`);
      panel.querySelectorAll('[data-discard]').forEach(b=>b.onclick=()=>discard(owner.id,Number(b.dataset.discard)));
      return;
    }
    const hint=state.phase==='won'?'本局已结束':canPlay?'掷骰前可连续出牌，也可直接掷骰':'等待自己的掷骰阶段出牌';
    const ownBombs=(state.bombs||[]).filter(b=>b.owner===owner.id);
    setPanel(`<div class="players-title"><h3>${room?'我的':escapeHTML(owner.name)+'的'}技能卡</h3><span>${owner.hand.length} / ${HAND_LIMIT}</span></div><p class="skill-hint">${hint}${owner.triple?' · 强行顶 '+tripleLayers(owner)+'/2 层，下一次移动 ×'+moveMultiplier(owner):''}</p><div class="skill-hand">${owner.hand.map((kind,index)=>{
      const card=hidden?null:CARDS[kind],enabled=canPlay&&cardOptions(state,index).length>0;
      return `<button type="button" class="skill-card" data-kind="${card?kind:'hidden'}" data-card="${index}" ${enabled?'':'disabled'} title="${card?escapeHTML(card.description):'对手的手牌'}">${cardFace(card?kind:'hidden',card?.name||'隐藏手牌',enabled?'点击使用 ↗':canPlay?'暂无有效目标':'等待使用')}</button>`;
    }).join('')||'<p class="skill-empty">暂无手牌，归航或被撞毁可补卡。</p>'}</div>${ownBombs.length?`<p class="skill-hint bomb-countdown">我的炸弹：${ownBombs.map(b=>`${b.cell+1} 号格 · ${b.remaining} 回合`).join('；')}。棋盘数字表示最近引爆倒计时，× 表示同格数量。</p>`:''}<p class="skill-round">第 ${state.round} 轮 · 再完成 ${4-(owner.completedTurns??Math.max(0,state.round-1))%4} 个自己的完整回合补卡</p>`);
    if(canPlay&&owner.hand.length){
      const button=document.createElement('button');button.className='secondary-button';button.textContent='主动弃牌';
      button.onclick=()=>{
        panel.querySelector('.skill-hint').textContent='选择要弃掉的牌（不会补牌）；点击取消可返回。';
        panel.querySelectorAll('[data-card]').forEach(b=>{b.disabled=false;b.querySelector('small').textContent='弃掉此卡';b.onclick=()=>discard(owner.id,Number(b.dataset.card));});
        button.textContent='取消弃牌';button.onclick=()=>{renderedKey=null;render();};
      };panel.append(button);
    }
    panel.querySelectorAll('[data-card]').forEach(b=>b.onclick=()=>open(Number(b.dataset.card)));
  }
  return {render};
}
