import {showImpacts} from './impact.js';
import {piecePoint} from './board-position.js';
import Phaser from 'phaser';
import { planeSvg } from './plane-model.js';
import {animateRoute,routeDuration} from './motion.js';
import {sounds} from './sound.js';
import { COLORS, FINISH, BOMB_RADIUS, BOMB_TURNS, dragonFor, finishGoal, globalIndex, position, rotatePoint, legalPieces, roadRange, RING } from './engine.js';

const SIZE=950;
const xy=([x,y])=>({x,y});
const color=id=>Phaser.Display.Color.HexStringToColor(COLORS[id]).color;

export class Board extends Phaser.Scene {
  constructor(onPiece) {super('board');this.onPiece=onPiece;this.ready=false;this.tokens=[];this.skillMarkers=[];}
  preload() {
    this.load.svg('traditional-board','/board.svg?v=dc35d5ee',{width:1425,height:1425});
    this.load.image('nailong','/assets/nailong-v1.png');
  }
  create() {
    let loaded=0;
    const onLoad=key=>{
      if(!key.startsWith('plane-'))return;
      if (++loaded === 4) {
        this.textures.off(Phaser.Textures.Events.LOAD,onLoad);
        this.ready = true;
        if (this.pending) this.sync(this.pending,this.controllableId);
        if (this.preview) this.showRoute(this.preview);
      }
    };
    this.textures.on(Phaser.Textures.Events.LOAD,onLoad);
    for(let id=0;id<4;id++) {
      const svg=planeSvg(COLORS[id]);
      this.textures.addBase64(`plane-${id}`,`data:image/svg+xml;base64,${btoa(svg)}`);
    }
    this.drawBoard();
  }
  label(x,y,text,size=17,fill='#ffffff') {
    return this.add.text(x,y,text,{fontFamily:'Microsoft YaHei, sans-serif',fontSize:`${size}px`,fontStyle:'bold',color:fill}).setOrigin(.5);
  }
  drawBoard() {
    this.add.image(475,475,'traditional-board').setDisplaySize(SIZE,SIZE);
    const g=this.add.graphics();
    for(let id=0;id<4;id++) {
      const name=['红方机场','黄方机场','蓝方机场','绿方机场'][id];
      const base=rotatePoint([150,150],id);
      this.label(base[0],base[1],name,18,id===1?'#72560e':'#ffffff');
      const launch=xy(position({id},0));
      g.fillStyle(0xffffff).fillCircle(launch.x,launch.y,24);
      g.lineStyle(2,color(id)).strokeCircle(launch.x,launch.y,24);
      this.label(launch.x,launch.y,'起飞',14,COLORS[id]);
      const first=xy(position({id},1));
      const dx=first.x-launch.x,dy=first.y-launch.y,length=Math.hypot(dx,dy);
      const a={x:launch.x+dx/length*27,y:launch.y+dy/length*27};
      const b={x:first.x-dx/length*26,y:first.y-dy/length*26};
      g.lineStyle(3,color(id)).lineBetween(a.x,a.y,b.x,b.y);
      const angle=Math.atan2(dy,dx);
      g.fillStyle(color(id)).fillTriangle(b.x,b.y,b.x-10*Math.cos(angle-.55),b.y-10*Math.sin(angle-.55),b.x-10*Math.cos(angle+.55),b.y-10*Math.sin(angle+.55));
      const flight=xy(position({id},18));
      this.label(flight.x,flight.y,'✈',26,COLORS[id]).setRotation((id+1)*Math.PI/2);
      for(let p=51;p<=FINISH;p++) {
        const point=xy(position({id},p));
        this.label(point.x,point.y,p===FINISH?'终':String(p-50),p===FINISH?18:15,COLORS[id]);
      }
    }
    this.label(475,25,'飞 行 棋',19,'#637462');
    this.goalLabel=this.label(475,925,'顺时针飞行  ·  四架归航获胜',13,'#7b8978');
  }
  showRoute(preview) {
    this.preview = preview;
    if (!this.ready) return;
    this.routeLine?.clear();
    this.routeMarks?.clear();
    if (!preview) return;
    const line = this.routeLine ??= this.add.graphics().setDepth(4);
    const marks = this.routeMarks ??= this.add.graphics().setDepth(28);
    const ink = Phaser.Display.Color.HexStringToColor(preview.color).color;
    const points = preview.route.map(xy);
    line.lineStyle(12,0xffffff,.92).strokePoints(points);
    line.lineStyle(6,0x205b72,.95).strokePoints(points);
    for (let i=1; i<points.length; i++) {
      const {x,y} = points[i], prev = points[i-1];
      const angle = Math.atan2(y-prev.y,x-prev.x);
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const mx = (x+prev.x)/2, my = (y+prev.y)/2;
      line.fillStyle(0x205b72).fillTriangle(mx+10*dx,my+10*dy,
        mx-7*dx+9*dy,my-7*dy-9*dx,mx-7*dx-9*dy,my-7*dy+9*dx);
    }
    for (const [x,y] of preview.captures) {
      marks.lineStyle(9,0xffffff).strokeCircle(x,y,25);
      marks.lineStyle(5,0xd91d36).strokeCircle(x,y,25);
    }
    const [x,y] = preview.at;
    const finish = preview.kind === 'finish';
    const ring = finish ? 0xffc322 : ink;
    marks.fillStyle(ring,.2).fillCircle(x,y,24);
    marks.lineStyle(10,0xffffff).strokeCircle(x,y,24);
    marks.lineStyle(6,ring).strokeCircle(x,y,24);
    if (preview.kind === 'danger') {
      marks.fillStyle(0xb84213).fillTriangle(x,y-23,x-21,y+13,x+21,y+13);
      marks.lineStyle(5,0xffffff).lineBetween(x,y-12,x,y+1);
      marks.fillStyle(0xffffff).fillCircle(x,y+7,2.6);
    }
  }
  drawGiantSpans(state) {
    this.giantSpans?.clear();
    for(const player of state.players)player.pieces.forEach((progress,piece)=>{
      if(!player.giant?.[piece] || progress<1 || progress>50)return;
      const ink=color(player.id), center=globalIndex(player,progress);
      const points=[-1,0,1].map(d=>xy(RING[(center+d+52)%52]));
      const spans=this.giantSpans??=this.add.graphics().setDepth(5);
      spans.lineStyle(20,0xffffff,.88).strokePoints(points);
      spans.lineStyle(13,ink,.72).strokePoints(points);
      for(const {x,y} of [points[0],points[2]]){
        spans.fillStyle(ink,.18).fillCircle(x,y,20);
        spans.lineStyle(7,0xffffff,.95).strokeCircle(x,y,21);
        spans.lineStyle(4,ink).strokeCircle(x,y,21);
      }
    });
  }
  sync(state,controllableId=null) {
    this.pending=state;this.controllableId=controllableId;if(!this.ready)return;
    this.goalLabel.setText(`顺时针飞行  ·  ${finishGoal(state)===3?'快速局 · 三':'四'}架归航获胜`);
    const legal=legalPieces(state),current=state.players[state.current];
    const activePlayer=!current.ai&&(controllableId===null||current.id===controllableId)&&legal.length?current.id:null;
    const visualKey=JSON.stringify([state.rules,state.barriers,state.monsters,state.bombs,state.players.map(p=>[p.id,p.pieces,p.shields,p.cruise,p.giant]),state.phase==='won'?state.winningPiece:null,activePlayer,activePlayer===null?[]:legal]);
    if(this.visualKey===visualKey)return;
    this.visualKey=visualKey;
    this.drawGiantSpans(state);
    const bombKey=JSON.stringify(state.bombs||[]);
    if(this.bombKey!==bombKey){
      this.bombKey=bombKey;this.bombMarkers?.forEach(m=>m.destroy());this.bombMarkers=[];
      // Paint the union once, below the pieces, so overlapping warnings stay translucent.
      const danger = new Map();
      for (const bomb of state.bombs || []) {
        if (bomb.remaining !== 1) continue;
        for (const {at} of roadRange(state,bomb.cell,BOMB_RADIUS)) danger.set(at.join(':'),at);
      }
      if (danger.size) {
        const warning = this.add.graphics().setDepth(1);
        warning.fillStyle(0xef4444,.25).lineStyle(3,0xc73027,.8);
        for (const [x,y] of danger.values()) warning.fillCircle(x,y,23).strokeCircle(x,y,23);
        this.bombMarkers.push(warning);
      }
      const groups=new Map();
      for(const bomb of state.bombs||[]){const key=`${bomb.cell}:${bomb.owner}`;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(bomb);}
      const stacks=new Map();
      for(const group of groups.values()){
        const bomb=group[0],[x,y]=RING[bomb.cell],slot=stacks.get(bomb.cell)||0;stacks.set(bomb.cell,slot+1);
        const marker=this.add.container(x+23+(slot%2)*27,y-23+Math.floor(slot/2)*27).setDepth(27),g=this.add.graphics();
        g.fillStyle(0x362c27,.2).fillEllipse(0,9,29,10);
        g.fillStyle(0x61554d).fillCircle(0,0,13);g.lineStyle(2,color(bomb.owner)).strokeCircle(0,0,13);
        g.lineStyle(3,0xcd9a5c).lineBetween(2,-11,7,-17);g.fillStyle(0xffc35c).fillCircle(8,-18,3);
        const remaining=Math.min(...group.map(b=>b.remaining));
        if(remaining===1){g.lineStyle(3,0xf3734c).strokeCircle(0,0,17);marker.add(this.label(19,-14,'!',12,'#fff').setBackgroundColor('#c64d32').setPadding(3,0));}
        const counter=this.label(0,1,String(remaining),15,'#fff4df');marker.add([g,counter]);
        if(group.length>1)marker.add(this.label(12,15,`×${group.length}`,10,'#fff').setBackgroundColor(COLORS[bomb.owner]));
        marker.setData({bombs:group,remaining});this.bombMarkers.push(marker);
      }
    }
    this.monsterTokens??=new Map();
    const monsters=(state.monsters||[]).filter(m=>m.piece==null);
    for(const [owner,token] of this.monsterTokens)if(!monsters.some(m=>m.owner===owner)){token.destroy();this.monsterTokens.delete(owner);}
    for(const monster of monsters){
      let token=this.monsterTokens.get(monster.owner);
      if(!token){token=this.monsterToken(monster.owner);this.monsterTokens.set(monster.owner,token);}
      token.setPosition(...RING[monster.cell]);token.setVisible(true);token.getData('counter').setText(`${monster.kills}/2`);
    }
    const previous=new Map(this.tokens.map(t=>[`${t.getData('player')}:${t.getData('piece')}`,t]));this.tokens=[];
    const barrierKey=JSON.stringify([state.rules,state.barriers]);
    const updateBarriers=barrierKey!==this.barrierKey;this.barrierKey=barrierKey;
    if(updateBarriers){this.skillMarkers.forEach(m=>m.destroy());this.skillMarkers=[];}
    if(this.numberedRules!==state.rules){
      this.cellLabels?.forEach(label=>label.destroy());
      this.cellLabels=state.rules==='skills'?RING.map(([x,y],i)=>this.label(x,y+16,String(i+1),10,'#425845').setDepth(2)):[];
      this.numberedRules=state.rules;
    }
    if(state.rules==='skills'&&updateBarriers){
      for(const cell of state.barriers){
        const [x,y]=RING[cell],barrier=this.add.container(x,y).setDepth(9),g=this.add.graphics();
        g.fillStyle(0x42200d,.25).fillEllipse(0,20,48,12);
        g.fillStyle(0xffe89a,.9).fillCircle(0,0,26);
        g.lineStyle(3,0xffffff).strokeCircle(0,0,26);
        g.fillStyle(0x654736).fillRoundedRect(-18,0,6,21,2).fillRoundedRect(12,0,6,21,2);
        g.fillStyle(0x432f26).fillRoundedRect(-23,17,16,5,2).fillRoundedRect(7,17,16,5,2);
        g.fillStyle(0xffffff).fillRoundedRect(-25,-16,50,27,4);
        g.fillStyle(0xf46b20).fillRoundedRect(-23,-14,46,23,3);
        for(const left of [-21,-5,11])g.fillStyle(0xffffff).fillTriangle(left,-12,left+9,-12,left,6).fillTriangle(left+9,-12,left+9,6,left,6);
        g.lineStyle(2,0x98390e).strokeRoundedRect(-24,-15,48,25,4);
        barrier.add(g);this.skillMarkers.push(barrier);
      }
    }
    state.players.forEach(player=>player.pieces.forEach((p,i)=>{
      const winning=state.phase==='won'&&player.id===state.winner&&i===state.winningPiece;
      const arrived=p===FINISH&&!winning;
      const point=xy(piecePoint(player,i,winning));
      const active=player.id===activePlayer&&legal.includes(i);
      const tokenKey=`${player.id}:${i}`,old=previous.get(tokenKey);
      const dragon=dragonFor(state,player,i);
      const giant=player.giant?.[i];
      const appearance=JSON.stringify([dragon?.kills,giant,point.x,point.y,arrived,active,player.shields?.[i],player.cruise?.[i]]);
      previous.delete(tokenKey);
      if(old?.active&&old.getData('appearance')===appearance){this.tokens.push(old);return;}
      if(old){this.tweens.killTweensOf(old);old.destroy();}
      const c=this.add.container(point.x,point.y),disk=this.add.graphics();
      disk.fillStyle(0x14273d,.12).fillEllipse(0,6,48,42);
      disk.fillStyle(0x14273d,.2).fillCircle(0,3,22);
      disk.fillStyle(arrived?0xffffff:color(player.id)).fillCircle(0,0,21);
      disk.lineStyle(active?4:2,arrived?color(player.id):0xffffff).strokeCircle(0,0,21);
      if(!arrived){
        disk.fillStyle(0xffffff,.14).fillEllipse(-3,-8,34,18);
        disk.lineStyle(1,0xffffff,.35).strokeCircle(0,-1,18);
      }
      if(active)disk.lineStyle(3,color(player.id),.8).strokeCircle(0,0,28);
      if(player.shields?.[i]&&!arrived){disk.fillStyle(0x68daf2,.13).fillCircle(0,0,32);disk.lineStyle(4,0x3aa8c0).strokeCircle(0,0,32);disk.lineStyle(1,0xffffff,.85).strokeCircle(0,0,28);}
      c.add(disk);
      if(player.shields?.[i]&&!arrived)c.add(this.label(23,-23,'◇',17,'#ffffff').setBackgroundColor('#348ca3').setPadding(2,0));
      if(!dragon&&player.cruise?.[i]&&!arrived)c.add(this.add.text(-18,-23,'×2',{fontFamily:'Arial',fontSize:'13px',fontStyle:'bold',color:'#fff',backgroundColor:'#427f87',padding:{x:4,y:2}}).setOrigin(.5));
      if(dragon){
        const figure=this.monsterToken(player.id);
        figure.getData('counter').setText(`${i+1}号 · ${dragon.kills}/2`);
        c.add(figure);
      }else if(arrived)c.add(this.add.text(0,0,'✓',{fontSize:'27px',fontStyle:'bold',color:COLORS[player.id]}).setOrigin(.5));
      else {
        const size=giant?70:46;
        const icon=this.add.image(0,-1,`plane-${player.id}`).setDisplaySize(size,size).setRotation((player.id+1)*Math.PI/2);
        const number=this.add.text(16,17,String(i+1),{fontFamily:'Arial',fontSize:'12px',fontStyle:'bold',color:'#ffffff',backgroundColor:COLORS[player.id],padding:{x:3,y:1}}).setOrigin(.5);
        c.add([icon,number]);
      }
      c.setSize(52,52).setDepth(active?20:10).setData({player:player.id,piece:i,appearance});
      if (active) c.on('pointerover', pointer => {
        if (!pointer.wasTouch) this.onInspect?.(i);
      });
      if(active){let pressed=null;c.setInteractive({useHandCursor:true}).on('pointerdown',pointer=>{pressed=pointer.id;}).on('pointerout',()=>{pressed=null;}).on('pointerup',pointer=>{if(pressed===pointer.id&&pointer.getDistance()<20)this.onPiece(i);pressed=null;});this.tweens.add({targets:c,scale:1.1,duration:650,yoyo:true,repeat:-1});}
      this.tokens.push(c);
    }));
    for(const old of previous.values()){this.tweens.killTweensOf(old);old.destroy();}
  }
  playEffects(effects=[]){
    if(!this.ready||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const explosions=effects.filter(e=>e.kind==='bomb-explode');
    if(explosions.length)this.bombExplosion(explosions);
    const flight=effects.find(e=>e.kind==='extra-flight');
    const impacts=()=>showImpacts(this,effects);
    if(!flight)impacts();
    for(const e of effects){
      if(e.kind==='bomb-explode')continue;
      if(e.kind==='monster-move'){void this.animateMonsters([e]);continue;}
      if(['capture','blocked','crash','missile'].includes(e.kind))continue;
      if(!e.at)continue;
      const [x,y]=e.at;
      const burst=(text,color)=>{
        const ring=this.add.circle(x,y,20,Phaser.Display.Color.HexStringToColor(color).color,.22).setStrokeStyle(4,Phaser.Display.Color.HexStringToColor(color).color).setDepth(60);
        const label=this.label(x,y-35,text,22,color).setDepth(61).setBackgroundColor('#fffffff0');
        this.tweens.add({targets:ring,scale:2.8,alpha:0,duration:700,onComplete:()=>ring.destroy()});
        this.tweens.add({targets:label,y:y-80,alpha:0,duration:1100,onComplete:()=>label.destroy()});
      };
      if(e.kind==='extra-flight'){
        const [sx,sy]=e.from,ghost=e.dragon
          ? this.add.image(sx,sy-12,'nailong').setDisplaySize(38,72).setDepth(65)
          : this.add.image(sx,sy,`plane-${e.player}`).setDisplaySize(46,46).setDepth(65).setRotation((e.player+1)*Math.PI/2);
        void animateRoute(this,ghost,[e.from,...e.route]).then(()=>{if(ghost.active){ghost.destroy();impacts();if(!effects.some(f=>['capture','crash','blocked'].includes(f.kind)))burst('额外飞行','#368fa9');}});
      }else if(e.kind==='recycle'){
        const [sx,sy]=e.from,projectile=this.label(sx,sy,'✈',38,'#6384a5').setDepth(65);
        projectile.setRotation(Math.atan2(y-sy,x-sx));
        this.tweens.add({targets:projectile,x,y,duration:500,ease:'Sine.easeIn',onComplete:()=>{projectile.destroy();burst('他就堵了 +2','#6384a5');}});
      }else burst(({'bomb-place':`炸弹已布置 · ${BOMB_TURNS} 回合`,summon:'奶龙变身！',restore:'恢复飞机','skip-turn':'跳过回合 · 抽 2 张',resupply:'补充 1 张卡',shield:'护盾已展开',cruise:'双倍巡航 ×2',barrier:'城墙',double:'一起起飞'})[e.kind]||'技能生效',e.kind==='shield'||e.kind==='cruise'?'#368fa9':'#d58a38');
    }
  }
  bombExplosion(explosions){
    // Merge overlapping ranges into one animation, even when several bombs detonate together.
    const cells=new Map(explosions.flatMap(e=>e.cells).map(at=>[at.join(':'),at])),objects=[];
    for(const [x,y] of cells.values())objects.push(this.add.circle(x,y,18,0xef9c43,.28).setStrokeStyle(2,0xe17a3c,.8).setDepth(55));
    const centers=new Map(explosions.map(e=>[e.at.join(':'),e.at]));
    for(const [x,y] of centers.values())objects.push(this.add.circle(x,y,27,0xffc65c,.5).setStrokeStyle(4,0xd5703d).setDepth(60));
    for(const target of explosions.flatMap(e=>e.targets).filter(t=>t.blocked))objects.push(this.add.circle(...target.at,32,0x68daf2,.2).setStrokeStyle(3,0x68daf2).setDepth(61));
    const [x,y]=explosions[0].at;
    this.tweens.add({targets:objects,scale:1.35,alpha:0,duration:750,onComplete:()=>objects.forEach(o=>o.destroy())});
    if(!explosions.some(e=>e.targets.length)){
      const label=this.label(x,y-40,explosions.length>1?explosions.length+' 枚炸弹引爆！':'定时炸弹引爆！',22,'#b56232').setDepth(62).setBackgroundColor('#fffffff0');
      this.tweens.add({targets:label,y:y-75,alpha:0,duration:1000,onComplete:()=>label.destroy()});
    }
  }
  monsterToken(owner){
    const token=this.add.container(0,0).setDepth(26),g=this.add.graphics();
    g.fillStyle(0x294641,.18).fillEllipse(0,19,43,12);
    g.fillStyle(0xfffaf0,.92).fillEllipse(0,15,42,17);
    g.lineStyle(3,color(owner),.95).strokeEllipse(0,15,42,17);
    const figure=this.add.image(0,18,'nailong').setOrigin(.5,1);
    figure.setScale(72 / figure.height);
    const counter=this.label(0,29,'0/2',14,owner===1?'#503600':'#fff')
      .setBackgroundColor(COLORS[owner]).setPadding(3,0);
    token.add([g,figure,counter]);token.setData('counter',counter);return token;
  }

  async animateMonsters(moves=[]){
    if(!this.ready)return;
    await Promise.all(moves.map(async movement=>{
      const stored=this.monsterTokens?.get(movement.owner);stored?.setVisible(false);
      const ghost=this.monsterToken(movement.owner);ghost.setPosition(...movement.route[0]);ghost.getData('counter').setText(`${movement.kills}/2`);
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)await animateRoute(this,ghost,movement.route);
      if(stored?.active){
        stored.setPosition(...movement.route.at(-1));
        stored.getData('counter').setText(`${movement.kills}/2`);
        stored.setVisible(!movement.vanished);
      }
      ghost.destroy();
    }));
  }
  async animate(player,piece,route,monsterMoves=[]) {
    this.visualKey=null;
    const token=this.tokens.find(t=>t.getData('player')===player.id&&t.getData('piece')===piece);if(!token)return;
    token.setData('appearance',null);
    this.tweens.killTweensOf(token);token.setScale(1).setDepth(30);
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const points=[[token.x,token.y],...route.map(p=>position(player,p,piece))];
    sounds.move(points,routeDuration(points));
    await Promise.all([animateRoute(this,token,points),this.animateMonsters(monsterMoves)]);
    if(token.active && route.at(-1)===FINISH)sounds.finish();
  }
}
export function mountBoard(parent,onPiece) {
  const scene=new Board(onPiece);
  const game=new Phaser.Game({type:Phaser.AUTO,parent,width:SIZE,height:SIZE,transparent:true,antialias:true,input:{touch:{capture:false},mouse:{preventDefaultWheel:false}},scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:[scene],render:{pixelArt:false},audio:{noAudio:true}});
  return {scene,game};
}
