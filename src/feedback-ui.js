import {COLORS,standings,teamName,finishGoal,CARDS,matchSummary} from './engine.js';
import {escapeHTML} from './dom.js';

export function mountFeedback(){
  const notices=document.createElement('div');notices.id='card-notices';notices.setAttribute('role','status');
  document.querySelector('#skills-panel').before(notices);
  const results=document.createElement('div');results.id='match-results';document.querySelector('#win-description').after(results);
  let lastSeq=0,lastRound=1,timer,resultMatch=null;
  function render(state){
    if((state.noticeSeq||0)<lastSeq||state.round<lastRound){lastSeq=0;notices.replaceChildren();}
    lastRound=state.round;
    const fresh=(state.notices||[]).filter(n=>n.id>lastSeq);lastSeq=state.noticeSeq||0;
    if(fresh.length){
      const opening=fresh.length===state.players.length && fresh.every(n=>
        n.reason==='开局发卡' && n.added===2 && !n.pending && !n.missed);
      notices.innerHTML=opening ? '<div class="deal-summary">开局发卡 · 每人获得 2 张技能卡</div>' : fresh.slice(-4).map(n=>{
        const p=state.players.find(p=>p.id===n.player);
        return `<div style="--notice-color:${COLORS[n.player]}"><b>${escapeHTML(p?.name||'玩家')}</b> ${escapeHTML(n.reason)}${n.added?` +${n.added}`:''}${n.pending?` · ${n.pending} 张待选择弃牌`:''}${n.missed?` · 手牌已满${n.added?'，其余不补发':''}`:''}</div>`;
      }).join('');clearTimeout(timer);timer=setTimeout(()=>notices.replaceChildren(),6500);
    }
    if(state.phase==='won'&&resultMatch!==state.matchId){
      resultMatch=state.matchId;
      const summary=matchSummary(state),seconds=summary.durationMs===null?null:Math.floor(summary.durationMs/1000);
      const timing=seconds===null?'未记录':`${Math.floor(seconds/60)} 分 ${seconds%60} 秒`;
      const totals=Object.entries(summary.skillKills).map(([kind,count])=>`<span>${CARDS[kind].name}<b>${count}</b></span>`).join('');
      const overview=`<div class="result-overview"><strong>${finishGoal(state)===3?'快速局 · 3 架获胜':'标准局 · 4 架获胜'}</strong><span>对局时长 ${timing}</span><span>${state.round} 轮 · 全场 ${state.turn} 个回合</span></div>`;
      const detail=state.rules==='skills'?`<div class="result-skill-stats"><h4>各技能击毁飞机 · 全场合计</h4><p>${state.statsVersion===1?'包含误伤；护盾抵挡和摧毁城墙不计入。':'旧对局仅记录更新后的击毁，非完整数据。'}</p><div>${totals}</div></div>`:'';
      const ranked=standings(state);
      const groups=state.teamMode ? [state.winner%2,1-state.winner%2] : [null];
      const rows=groups.map((team,index)=>{
        const players=ranked.filter(p=>team===null||p.id%2===team);
        const total=key=>players.reduce((sum,p)=>sum+(p[key]||0),0);
        const heading=team===null?'':`<tr class="result-team"><th colspan="5">${index===0?'胜方 · ':''}${teamName(team)}<small>打掉 ${total('captures')}　坠机 ${total('destroyed')}</small></th></tr>`;
        return heading+players.map((p,i)=>`<tr class="${p.id===state.winner?'finisher':''}"><th><span style="background:${COLORS[p.id]};color:white">${team===null?i+1:p.id===state.winner?'★':'•'}</span> ${escapeHTML(p.name)}</th><td>${p.arrived}/${finishGoal(state)}</td><td>${p.captures||0}</td><td>${p.destroyed||0}</td><td>${p.cardsUsed||0}</td></tr>`).join('');
      }).join('');
      const markup=overview+(state.teamMode?'':'<p>本局排名 · 按归航数、航程进度排序</p>')+
        '<table><thead><tr><th>玩家</th><th>归航</th><th>打掉</th><th>坠机</th><th>用卡</th></tr></thead><tbody>'+rows+'</tbody></table>'+
        (detail?'<details class="result-breakdown"><summary>查看全场技能击杀</summary>'+detail+'</details>':'');
      if(results.innerHTML!==markup)results.innerHTML=markup;
    }
  }
  function reset(){resultMatch=null;lastSeq=0;lastRound=1;clearTimeout(timer);notices.replaceChildren();results.replaceChildren();}
  function steal(effect){
    const start=document.querySelector(`[data-seat="${effect.fromPlayer}"]`),panel=document.querySelector('#skills-panel');
    const end=panel?.dataset.owner===String(effect.toPlayer)?panel.querySelector('.skill-hand'):document.querySelector(`[data-seat="${effect.toPlayer}"]`);
    if(!start||!end||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const a=start.getBoundingClientRect(),b=end.getBoundingClientRect(),card=document.createElement('div');
    card.className='flying-card';card.textContent='技能卡';document.body.append(card);
    const animation=card.animate([{left:`${a.left+a.width/2}px`,top:`${a.top}px`,transform:'rotate(-15deg) scale(.6)',opacity:0},{offset:.2,opacity:1},{left:`${b.left+b.width/2}px`,top:`${b.top}px`,transform:'rotate(12deg) scale(1)',opacity:0}],{duration:850,easing:'ease-in-out'});
    animation.finished.finally(()=>card.remove());
  }
  function prime(state){reset();lastSeq=state.noticeSeq||0;lastRound=state.round;}
  return {render,reset,steal,prime};
}
