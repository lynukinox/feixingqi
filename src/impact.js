// Aggregate visual feedback only. The engine has already resolved each plane.
export function impactGroups(effects) {
  const groups = new Map();
  function add(at, kind, from) {
    const key = at.join(':');
    if (!groups.has(key)) groups.set(key, {at, hits:0, guards:0, walls:0, crashes:0, monsters:0});
    const group = groups.get(key);
    group[kind]++;
    if (from) group.from = from;
  }
  for (const e of effects) {
    if (e.kind === 'bomb-explode') {
      for (const t of e.targets) add(t.at, t.blocked ? 'guards' : 'hits');
    } else if (e.at) {
      if (e.kind === 'missile') add(e.at, e.wall ? 'walls' : e.blocked ? 'guards' : 'hits', e.from);
      if (e.kind === 'capture') add(e.at, e.monster ? 'monsters' : 'hits');
      if (e.kind === 'blocked') add(e.at, 'guards');
      if (e.kind === 'crash') add(e.at, 'crashes');
    }
  }
  return [...groups.values()];
}

export function showImpacts(scene, effects) {
  const occupied = [];
  for (const group of impactGroups(effects)) {
    const {at:[x,y], from, hits, guards, walls, crashes, monsters} = group;
    const words = [[hits,'击落'],[guards,'抵挡'],[walls,'破墙'],[crashes,'坠机'],[monsters,'怪兽消失']]
      .filter(([n])=>n).map(([n,name])=>n>1 ? name+' ×'+n : name);
    const guarded = guards && words.length===1;
    const ink = guarded ? 0x159cb8 : 0xe4582a;
    const delay = from ? 500 : 0;
    if (from) {
      const [sx,sy] = from;
      const rocket = scene.add.graphics().setPosition(sx,sy).setDepth(65);
      rocket.fillStyle(0xffbd47,.85).fillTriangle(-12,-6,-54,0,-12,6);
      rocket.fillStyle(0x263d55).fillRoundedRect(-17,-8,32,16,7);
      rocket.fillStyle(0xfff7db).fillRoundedRect(-14,-5,26,10,4);
      rocket.fillStyle(0xe64a30).fillTriangle(5,-8,20,0,5,8);
      rocket.setRotation(Math.atan2(y-sy,x-sx));
      scene.tweens.add({targets:rocket,x,y,duration:delay,ease:'Sine.easeIn',onComplete:()=>rocket.destroy()});
    }
    const rays = scene.add.graphics().setPosition(x,y).setDepth(62).setScale(.35).setAlpha(0);
    rays.lineStyle(4,ink).strokeCircle(0,0,26);
    rays.lineStyle(2,0xfffbee).strokeCircle(0,0,22);
    for (let i=0;i<10;i++) {
      const a=i*Math.PI/5, u=Math.cos(a), v=Math.sin(a);
      const length=i%2 ? 39 : 50;
      rays.fillStyle(i%2 ? ink : guarded ? 0xa9f6ff : 0xffbe39)
        .fillTriangle(30*u-4*v,30*v+4*u,30*u+4*v,30*v-4*u,length*u,length*v);
    }
    scene.tweens.add({targets:rays,delay,alpha:{from:1,to:0},scale:1.6,duration:430,
      ease:'Quad.easeOut',onComplete:()=>rays.destroy()});
    const label = scene.label(0,0,words.join(' · '),23,'#ffffff').setPadding(10,5)
      .setBackgroundColor(guarded?'#10647c':'#96391f').setDepth(67).setAlpha(0);
    const half=label.width/2+6;
    const lx=Math.max(half,Math.min(950-half,x));
    const ly=[-52,57,-98,103,-144,149].map(d=>y+d).find(top=>top>=45 && top<=925 &&
      occupied.every(p=>Math.abs(lx-p.x)>=half+p.half || Math.abs(top-p.y)>=42));
    if (ly===undefined) { label.destroy(); continue; }
    occupied.push({x:lx,y:ly,half});
    label.setPosition(lx,ly);
    scene.tweens.add({targets:label,delay,alpha:{from:1,to:0},y:ly-22,duration:900,
      ease:'Cubic.easeIn',onComplete:()=>label.destroy()});
  }
}
