import { CARDS, CARD_KEYS, CARD_WEIGHTS, finishGoal, normalizeCardPool } from './engine.js';
import { cardArt } from './card-art.js';

const aliases = {barrier:'路障',missile:'导弹',disrupt:'干扰 过河拆桥',recycle:'回收',double:'全机起飞',
  triple:'三倍推进',retreat:'倒退四格',steal:'窃取',sacrifice:'牺牲 怪兽'};
const byId = id => document.getElementById(id);

export function mountGuide() {
  const dialog=byId('rules-dialog'), list=byId('guide-list'), search=byId('guide-search');
  function section(name) {
    for(const button of dialog.querySelectorAll('[data-guide]')) {
      const selected=button.dataset.guide===name;
      byId('guide-'+button.dataset.guide).hidden=!selected;
      button.setAttribute('aria-pressed',String(selected));
    }
    dialog.scrollTop=0;
  }
  byId('guide-nav').onclick=e=>{
    if(e.target.dataset.guide)section(e.target.dataset.guide);
  };
  search.oninput=()=>{
    let count=0;
    for(const row of list.children) {
      row.hidden=!row.dataset.keywords.includes(search.value.trim());
      if(!row.hidden)count++;
    }
    byId('guide-empty').hidden=count>0;
  };
  return state=>{
    const skill=state.rules==='skills', pool=skill?normalizeCardPool(state.cardPool):[];
    const total=pool.reduce((sum,k)=>sum+CARD_WEIGHTS[k],0);
    const mode=state.teamMode?'双人局 · 2v2':skill?'技能自由对战':'经典模式';
    byId('guide-summary').textContent=mode+' · '+(state.teamMode?'组内任一人':'个人')+'归航 '+finishGoal(state)+' 架获胜';
    byId('pool-probabilities').textContent=skill?'本局启用 '+pool.length+' 种卡，标注为每次抽到该卡的概率。':'经典模式不抽卡。可在新对局中选择技能模式。';
    list.replaceChildren();
    for(const kind of [...pool,...CARD_KEYS.filter(k=>!pool.includes(k))]){
      const card=CARDS[kind], row=document.createElement('details');
      const status=pool.includes(kind)?(100*CARD_WEIGHTS[kind]/total).toFixed(2)+'%':skill?'未启用':'';
      row.dataset.kind=kind;
      row.dataset.keywords=[card.name,aliases[kind],card.description].join(' ');
      row.innerHTML='<summary>'+cardArt(kind)+'<b>'+card.name+'</b><small>'+status+'</small></summary><p></p>';
      row.querySelector('p').textContent=card.description;
      list.append(row);
    }
    search.value='';
    search.oninput();
    section('basic');
  };
}
