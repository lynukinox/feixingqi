// Lightweight synthesized sounds: no downloads, and a shared limiter for stacked effects.
let context,master,enabled=false;
const voices=new Set();
function ready(){return enabled&&context?.state==='running'&&!document.hidden;}
function tone(frequency,duration=.15,delay=0,type='sine',end=frequency,volume=.13){
  if(!ready()||voices.size>=48)return;
  const time=context.currentTime+delay,osc=context.createOscillator(),gain=context.createGain();
  osc.type=type;osc.frequency.setValueAtTime(frequency,time);osc.frequency.exponentialRampToValueAtTime(Math.max(20,end),time+duration);
  gain.gain.setValueAtTime(0,time);gain.gain.linearRampToValueAtTime(volume,time+.012);gain.gain.exponentialRampToValueAtTime(.0001,time+duration);
  osc.connect(gain);gain.connect(master);voices.add(osc);
  osc.onended=()=>{voices.delete(osc);osc.disconnect();gain.disconnect();};osc.start(time);osc.stop(time+duration+.02);
}
function notes(values,spacing=.085,type='sine',delay=0){values.forEach((f,i)=>tone(f,.22,delay+i*spacing,type));}
function stop(){for(const voice of voices){try{voice.stop();}catch{}}voices.clear();}
export const sounds={
  async enable(value){
    enabled=value;if(!value){stop();return;}
    try{
      if(!context){context=new (window.AudioContext||window.webkitAudioContext)();master=context.createGain();master.gain.value=.45;const limiter=context.createDynamicsCompressor();limiter.threshold.value=-16;limiter.ratio.value=8;master.connect(limiter);limiter.connect(context.destination);}
      await context.resume();if(enabled)notes([440,660]);
    }catch{/* Audio must never interrupt play. */}
  },
  stop,
  dice(){for(let i=0;i<5;i++)tone(180+i*37,.055,i*.065,'triangle',90,.12);},
  move(points,duration){
    if(points.length<2)return;
    const count=Math.min(12,points.length-1),seconds=duration/1000;
    for(let i=0;i<count;i++)tone(370+(i%3)*45,.07,i*seconds/count,'sine',280,.08);
    points.slice(1).forEach((point,i)=>{if(Math.hypot(point[0]-points[i][0],point[1]-points[i][1])>100)tone(260,.2,i*seconds/(points.length-1),'triangle',740,.09);});
  },
  finish(){notes([523,659,784,1047],.11);},
  victory(){
    notes([523,659,784,1047,784,1047],.14);
    for(const f of [262,392,523,659])tone(f,.96,.7,'triangle',f,.065);
    notes([1047,1319,1568],.085,'sine',.87);
  },
  effects(effects,duration=0){
    const card=effects.find(e=>e.kind==='card-play')?.card;
    const palettes={bomb:[220,440,220],sacrifice:[180,270,360],dice:[440,660,880],barrier:[150,110],missile:[180,350,700],shield:[660,880,1320],disrupt:[620,430,280],recycle:[784,659,523,659],double:[330,440,660,880],triple:[220,440,880],retreat:[740,587,440,330],cruise:[392,523,784,1047],steal:[880,660,990]};
    if(card)notes(palettes[card]||[440,660],.08,['barrier','missile','disrupt'].includes(card)?'triangle':'sine');
    const delay=duration/1000;
    if(effects.some(e=>e.kind==='bomb-explode'||e.kind==='capture'||e.kind==='crash'||e.kind==='missile'&&!e.blocked)){
      const hit=card==='missile'?.5:delay;
      tone(150,.24,hit,'triangle',35,.24);tone(760,.09,hit,'triangle',160,.1);
    }
    if(effects.some(e=>e.kind==='bomb-explode'&&e.blocked||e.kind==='blocked'||e.kind==='missile'&&e.blocked))notes([1200,800],.07,'sine',card==='missile'?.5:delay);
  }
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
document.addEventListener('pointerdown',()=>{if(enabled&&context?.state==='suspended')void context.resume().catch(()=>{});},{passive:true});
