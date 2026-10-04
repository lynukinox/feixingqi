import {CARDS,CARD_KEYS,CARD_WEIGHTS} from './engine.js';
import './card-pool.css';

export function mountCardPool(rules,anchor,id){
  const box=document.createElement('details');box.id=id;box.className='card-pool';anchor.before(box);
  box.innerHTML=`<summary>自定义卡池 <span></span></summary><p>勾选本局可抽到的技能卡，至少保留一种。保留原权重比例，所有补牌均使用此卡池。</p><div class="pool-actions"><button type="button" data-all>全选</button><button type="button" data-clear>清空重选</button></div><div class="pool-options">${CARD_KEYS.map(kind=>`<label><input type="checkbox" value="${kind}" checked><span>${CARDS[kind].name}<small>权重 ${CARD_WEIGHTS[kind]}</small></span></label>`).join('')}</div><p class="pool-error" role="status"></p>`;
  const read=()=>Array.from(box.querySelectorAll('input:checked'),input=>input.value);
  const update=()=>{box.hidden=rules.value==='classic';const count=read().length;box.querySelector('summary span').textContent=`${count} / ${CARD_KEYS.length}`;box.querySelector('.pool-error').textContent=count?'':'请至少选择一种卡牌';};
  box.addEventListener('change',update);rules.addEventListener('change',update);
  for(const [selector,checked] of [['[data-all]',true],['[data-clear]',false]])box.querySelector(selector).onclick=()=>{box.querySelectorAll('input').forEach(input=>input.checked=checked);update();box.dispatchEvent(new Event('change',{bubbles:true}));};
  update();
  return {read,set(pool){box.querySelectorAll('input').forEach(input=>input.checked=pool.includes(input.value));update();},valid(){if(rules.value==='classic'||read().length)return true;box.open=true;update();box.querySelector('input').focus();return false;}};
}
