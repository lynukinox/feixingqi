import {COLORS,FINISH,finishGoal} from './engine.js';
import {planeSvg} from './plane-model.js';
import './championship-point.css';

export function mountChampionshipPoint(){
  let match=null,counts=new Map(),timer=null,hideTimer=null,overlay=null;
  function clear(){clearTimeout(timer);clearTimeout(hideTimer);overlay?.remove();overlay=null;}
  function prime(state){clear();match=state.matchId;counts=new Map(state.players.map(p=>[p.id,p.pieces.filter(v=>v===FINISH).length]));}
  return {
    prime,
    observe(state,delay=0){
      if(state.matchId!==match){prime(state);return;}
      if(state.phase==='won'){clear();return;}
      for(const player of state.players){
        const arrived=player.pieces.filter(v=>v===FINISH).length,previous=counts.get(player.id)??arrived;counts.set(player.id,arrived);
        if(previous>=finishGoal(state)-1||arrived!==finishGoal(state)-1)continue;
        clear();
        timer=setTimeout(()=>{
          overlay=document.createElement('div');overlay.className='championship-point';overlay.setAttribute('role','status');overlay.style.setProperty('--point-color',COLORS[player.id]);
          overlay.innerHTML='<div class="point-medal" aria-hidden="true">'+planeSvg(COLORS[player.id])+'</div><small>CHAMPIONSHIP POINT</small><strong>冠军点出现了</strong><span class="point-player"></span><span class="point-progress">'+ '✓　'.repeat(finishGoal(state)-1) +'<span>✈</span></span><p>再归航一架，即可获胜</p>';
          overlay.querySelector('.point-player').textContent=`${player.name} · 已归航 ${arrived} / ${finishGoal(state)}`;
          document.querySelector('#board').append(overlay);
          hideTimer=setTimeout(()=>{overlay?.remove();overlay=null;},3000);
        },delay);
      }
    }
  };
}
