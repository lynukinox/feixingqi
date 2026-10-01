import {COLORS,FINISH,position} from './engine.js';
import {planeSvg} from './plane-model.js';
import './victory-focus.css';
import {sounds} from './sound.js';

export function mountVictoryFocus(){
  const board=document.querySelector('#board');let cancel=null;
  return {
    reset(){cancel?.();cancel=null;},
    async play(player,piece){
      cancel?.();
      sounds.victory();
      const overlay=document.createElement('div');overlay.className='victory-focus';overlay.setAttribute('role','status');overlay.setAttribute('aria-label',`${player.name}的 ${piece+1} 号飞机归航，获得皇冠`);
      const [x,y]=position(player,FINISH,piece);overlay.style.setProperty('--focus-x',`${x/9.5}%`);overlay.style.setProperty('--focus-y',`${y/9.5}%`);overlay.style.setProperty('--winner-color',COLORS[player.id]);
      overlay.innerHTML='<div class="victory-plane"><div class="victory-crown"><svg viewBox="0 0 90 60" aria-hidden="true"><path d="m10 17 18 14L45 7l17 24 18-14-8 34H18Z" fill="#efbf55" stroke="#a97822" stroke-width="2"/><path d="M20 42h50M45 16v15" stroke="#fff0ad" stroke-width="3"/><circle cx="45" cy="7" r="4" fill="#ffdf7c"/><circle cx="10" cy="17" r="4" fill="#ffdf7c"/><circle cx="80" cy="17" r="4" fill="#ffdf7c"/></svg></div><div class="victory-plane-art"></div><span class="victory-piece"></span><strong>荣耀归航</strong></div>';
      overlay.querySelector('.victory-plane strong').textContent='我是冠军你们是什么';
      overlay.querySelector('.victory-plane-art').innerHTML=planeSvg(COLORS[player.id]);overlay.querySelector('.victory-piece').textContent=`${piece+1} 号飞机`;
      board.append(overlay);board.scrollIntoView({behavior:'smooth',block:'center'});
      const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      const animations=[];
      if(!reduced){
        animations.push(overlay.animate([{opacity:0},{opacity:1}],{duration:280,fill:'forwards'}));
        animations.push(overlay.querySelector('.victory-plane').animate([{transform:'translate(-50%,-50%) scale(.35)'},{transform:'translate(-50%,-50%) scale(1)'}],{duration:550,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'}));
        animations.push(overlay.querySelector('.victory-crown').animate([{opacity:0,transform:'translateY(-20px) rotate(-10deg)'},{opacity:1,transform:'translateY(0) rotate(0)'}],{delay:400,duration:450,fill:'both',easing:'ease-out'}));
      }
      await new Promise(resolve=>{
        const done=()=>{clearTimeout(timer);animations.forEach(a=>a.cancel());overlay.remove();if(cancel===done)cancel=null;resolve();};
        const timer=setTimeout(done,reduced?1100:2100);cancel=done;
      });
    }
  };
}
