import {CARDS,COLORS,rotatePoint} from './engine.js';
import {cardArt} from './card-art.js';
import './card-playback.css';

export function mountCardPlayback(){
  const overlay=document.createElement('div');overlay.id='card-playback';overlay.setAttribute('aria-live','polite');
  document.querySelector('#board').append(overlay);
  const queues=new Map();let epoch=0;
  async function run(player,queue){
    const started=epoch;
    while(queue.cards.length&&started===epoch){
      const kind=queue.cards.shift(),card=CARDS[kind];
      const toast=document.createElement('div');toast.className='airport-card';toast.dataset.kind=kind;toast.dataset.player=String(player);
      toast.style.setProperty('--pilot',COLORS[player]);
      const [x,y]=rotatePoint([150,155],player);toast.style.left=`${x/9.5}%`;toast.style.top=`${y/9.5}%`;
      const icon=document.createElement('span');icon.className='airport-card-art';icon.innerHTML=cardArt(kind);
      const text=document.createElement('span'),label=document.createElement('small'),name=document.createElement('strong');
      label.textContent='使用技能卡';name.textContent=card.name;text.append(label,name);toast.append(icon,text);overlay.append(toast);
      const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      const animation=toast.animate(reduced?[{opacity:1},{opacity:1}]:[
        {opacity:0,transform:'translate(-50%,-25%) scale(.76) rotate(-5deg)'},
        {offset:.10,opacity:1,transform:'translate(-50%,-53%) scale(1.045) rotate(1deg)'},
        {offset:.18,opacity:1,transform:'translate(-50%,-50%) scale(1)'},
        {offset:.8,opacity:1,transform:'translate(-50%,-50%) scale(1)'},
        {opacity:0,transform:'translate(-50%,-65%) scale(.98)'}
      ],{duration:1800,easing:'ease-out'});
      queue.animation = animation;
      animation.playbackRate = Math.min(3, queue.cards.length + 1);
      try{await animation.finished;}catch{/* Reset cancels a previous game's effects. */}
      toast.remove();
    }
    if(started===epoch)queues.delete(player);
  }
  return {
    show({player,card}){
      if(!Number.isInteger(player)||player<0||player>3||!CARDS[card])return;
      const active = queues.get(player);
      if (active) {
        active.cards.push(card);
        // Let consecutive plays catch up in order without delaying the next action.
        active.animation.playbackRate = Math.min(3, active.cards.length + 1);
        return;
      }
      const queue = {cards: [card]};
      queues.set(player, queue);
      void run(player, queue);
    },
    reset(){
      epoch++;
      for (const queue of queues.values()) queue.animation?.cancel();
      queues.clear();
      overlay.replaceChildren();
    }
  };
}
