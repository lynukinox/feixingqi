export const COLORS = ['#e7473f', '#f4c534', '#3289dc', '#22a361'];
export const NAMES = ['红方', '黄方', '蓝方', '绿方'];
export const FINISH = 56;
export const finishGoal=state=>state.finishGoal===3?3:4;
export const hasFinished=(state,player)=>player.pieces.filter(v=>v===FINISH).length>=finishGoal(state);
function recordSkillKill(player,kind){if(!player||!kind)return;player.stats.skillKills??={};player.stats.skillKills[kind]=(player.stats.skillKills[kind]||0)+1;}
export const allies=(state,a,b)=>a===b||!!state.teamMode&&a%2===b%2;
export const teamName=id=>id%2===0?'红蓝队':'黄绿队';
export function rotatePoint([x,y], turns) {
  for(let i=0;i<turns;i++) [x,y]=[950-y,x];
  return [Number(x.toFixed(2)),Number(y.toFixed(2))];
}
// Coordinates use the actual 950 × 950 board, including both halves of each inner bend.
const QUARTER = [
  [123.48,323.48],[175,300],[225,300],[278.7,319.29],[319.29,278.7],
  [300,225],[300,175],[323.48,123.48],[375,100],[425,100],[475,85],[525,100],[575,100]
];
export const RING = Array.from({length:4},(_,id)=>QUARTER.map(p=>rotatePoint(p,id))).flat();
export const tileColor = index => (index+3)%4;
export const CARDS = {
  bomb:{name:'定时炸弹',icon:'◉',description:'选择己方公共航道上的一架飞机，在原格放置炸弹，飞机保留。自己完成三次完整回合后引爆（放置当回合计入，6 点额外行动不计），沿道路 5 格内敌我飞机和怪兽均受影响，包括范围内最终航道飞机；护盾可挡一次，城墙不受影响。可以放多个，每个独立计时；不奖励击杀卡。'},
  sacrifice:{name:'牺牲',icon:'♜',description:'牺牲己方公共航道上的一架飞机，在原格召唤怪兽（每人最多一只，不发牺牲补偿）。怪兽跟随己方飞机实际走过的普通步数，包含三倍推进和双倍巡航，不计跳格、飞跃；定点骰子也触发，对自己用倒退卡时同步倒退，对别人用不触发，没有飞机移动时怪兽不动，只吃落点飞机，包括友机；其他飞机落到怪兽格也会被吃掉；有护盾时消耗护盾，飞机与怪兽停在同格，不追加跳跃。怪兽落到另一只怪兽所在格会吃掉对方，不奖励卡、不累计击杀次数；普通经过不触发。怪兽沿路碰到城墙会摧毁城墙并消失。击杀和每架一张奖励归召唤者，吃满两架消失。'},
  dice: {name:'定点骰子',icon:'⚄',description:'选择一架飞机立即执行 1–6 点的额外移动；2、4、6 点可起飞，不消耗正常掷骰，6 点不额外连掷。'},
  barrier: {name:'城墙',icon:'⊥',description:'在公共航道空格放置城墙。经过或落在该格的第一架飞机立即撞毁回机场，城墙消失；护盾可抵挡一次并停在该格，跳飞跨过不触发。'},
  missile: {name:'爆爆爆',icon:'➶',description:'选择己方公共航道飞机，摧毁沿航道 3 格内的城墙，并击毁所有其他飞机，包括友机、同格飞机及范围内最终航道飞机；最终航道从入口向内计数。范围内只有城墙时也可使用。发射飞机和已到终点的飞机不受影响，飞机的护盾可抵挡。'},
  shield: {name:'护盾',icon:'◇',description:'保护一架已起飞的己方飞机，抵挡一次撞机、爆爆爆、定时炸弹、怪兽或城墙；抵挡撞机时敌机停在目标格前一格，不触发追加跳跃或撞机；每架最多一个。'},
  disrupt: {name:'过河拆桥',icon:'ϟ',description:'指定一名有手牌的对手，随机弃掉对方一张卡。'},
  recycle: {name:'他就堵了',icon:'↶',description:'消耗此卡抽两张牌，并立即跳过本回合，轮到下一位玩家；不移动任何飞机。'},
  double: {name:'一起起飞',icon:'⇈',description:'机场内所有飞机直接进入起飞区；若机场没有飞机，则消耗此卡抽一张新卡。随后照常出牌、掷骰。'},
  triple: {name:'强行顶',icon:'×3',description:'下一次实际移动的骰点步数乘 3，可配合定点骰子；最多叠加两张（×3、×9），移动一次消耗全部加成，起飞不消耗，跳跃距离不翻倍。仅正常掷出 6 点奖励连掷。'},
  retreat: {name:'退退退退',icon:'↤',description:'指定己方或敌方一架已进入航道、未归航的飞机倒退 4 格；可消耗自己的一层或两层强行顶变为 12 或 36 格。落点正常撞机，护盾与城墙生效；同色格反向跳跃、飞跃线反向飞行，最多退至起飞区，不占正常掷骰。'},
  cruise: {name:'双倍巡航',icon:'×2',description:'指定一架尚未进入最终航道的己方飞机，持续获得双倍步数，可与强行顶相乘，也影响倒退。同一架不叠加，起飞及跳飞距离不变；被击毁后清除。进入最终航道立即移除，剩余点数按一步结算，不再恢复。'},
  steal: {name:'顺手牵羊',icon:'⇄',description:'随机偷取一名对手的一张卡；先消耗此卡，再获得偷来的卡。'}
};
export const HAND_LIMIT=6;
export const CARD_KEYS=[...Object.keys(CARDS).filter(kind=>!['sacrifice','bomb'].includes(kind)),'sacrifice','bomb'];
export const CARD_WEIGHTS=Object.freeze({sacrifice:2.5,dice:15,barrier:5,missile:10,shield:10,disrupt:5,recycle:10,double:10,triple:10,retreat:10,cruise:8,steal:5,bomb:7.5});
export const CARD_WEIGHT_TOTAL=Object.values(CARD_WEIGHTS).reduce((sum,weight)=>sum+weight,0);
export function normalizeCardPool(pool){
  if(pool===undefined)return [...CARD_KEYS];
  if(!Array.isArray(pool)||!pool.length||pool.length>CARD_KEYS.length||pool.some(kind=>!CARD_KEYS.includes(kind))||new Set(pool).size!==pool.length)throw Error('卡池至少选择一种有效卡牌，且不能重复');
  return CARD_KEYS.filter(kind=>pool.includes(kind));
}
function drawCard(rng,pool){
  // Half-weight units keep the random sampler on exact integer bounds.
  let ticket=rng(pool.reduce((sum,kind)=>sum+CARD_WEIGHTS[kind],0)*2);
  for(const kind of pool){ticket-=CARD_WEIGHTS[kind]*2;if(ticket<0)return kind;}
  throw Error('抽卡随机数超出范围');
}
export const tripleLayers=player=>Math.min(2,Math.max(0,Number(player.triple)||0));
export const moveMultiplier=player=>3**tripleLayers(player);
const cruising=(player,piece)=>!!player.cruise?.[piece]&&player.pieces[piece]>=0&&player.pieces[piece]<=50;
export function randomIndex(max) {
  const data=new Uint32Array(1),limit=Math.floor(4294967296/max)*max;
  do {crypto.getRandomValues(data);} while(data[0]>=limit);
  return data[0]%max;
}
export function drawCards(state,player,count=1,rng=randomIndex,reason='补卡') {
  if(state.rules!=='skills')return;
  const pool=normalizeCardPool(state.cardPool);
  const before=player.hand.length;
  player.pendingCards??=[];
  for(let i=0;i<count;i++){
    const card=drawCard(rng,pool);
    if(player.hand.length<HAND_LIMIT&&!player.pendingCards.length)player.hand.push(card);
    else player.pendingCards.push(card);
  }
  if(player.ai)autoDiscard(state,player.id);
  state.noticeSeq=(state.noticeSeq||0)+1;state.notices??=[];
  state.notices.push({id:state.noticeSeq,player:player.id,reason,added:player.hand.length-before,missed:0,pending:player.pendingCards.length});
  state.notices=state.notices.slice(-24);
}
// Pending rewards stay separate from the limited hand and remain private.
export function discardCard(state,id,index){
  const p=state.players.find(p=>p.id===id);
  if(state.rules!=='skills'||!p||!Number.isInteger(index)||index<0)return false;
  const pending=p.pendingCards??=[];
  if(pending.length){
    if(index>p.hand.length)return false;
    if(index===p.hand.length)pending.shift();
    else {p.hand.splice(index,1);p.hand.push(pending.shift());}
    while(p.hand.length<HAND_LIMIT&&pending.length)p.hand.push(pending.shift());
    return true;
  }
  if(state.players[state.current].id!==id||state.phase!=='roll'||index>=p.hand.length)return false;
  p.hand.splice(index,1);return true;
}
export function autoDiscard(state,id){
  const p=state.players.find(p=>p.id===id);
  while(p?.pendingCards?.length){
    // A timeout keeps the existing hand; bots prefer flexible cards.
    let index=p.hand.length;
    if(p.ai){
      const values={bomb:6,sacrifice:6,dice:9,shield:7,missile:7,steal:6,double:p.pieces.includes(-1)?6:0,recycle:3,barrier:4,disrupt:2,triple:8,retreat:6,cruise:9};
      const choices=[...p.hand,p.pendingCards[0]];
      index=choices.reduce((best,c,i)=>(values[c]??0)<(values[choices[best]]??0)?i:best,choices.length-1);
    }
    discardCard(state,id,index);
  }
}
export function createState({ mode = 'ai', count = 4, rules = 'classic',teamMode=false, finishGoal:goal=4,cardPool, rng=randomIndex } = {}) {
  teamMode=rules==='skills2v2'||rules==='skills'&&teamMode;
  if(teamMode){rules='skills';count=4;}
  const pool=rules==='skills'?normalizeCardPool(cardPool):[...CARD_KEYS];
  const ids = count === 2 ? [0, 2] : count === 3 ? [0, 1, 2] : [0, 1, 2, 3];
  const state={ matchId:crypto.randomUUID(),finishGoal:goal===3?3:4,startedAt:Date.now(),endedAt:null,statsVersion:1,barrierOwners:{},teamMode, rules: rules === 'skills' ? 'skills' : 'classic', skillUsed:false, forcedDie:null, barriers:[], round:1,
    players: ids.map((id,i)=>({id,name:mode==='ai'?(i===0?'你':`电脑 ${i}`):`玩家 ${i+1}`,ai:mode==='ai'&&i>0,pieces:[-1,-1,-1,-1],completedTurns:0,hand:[],pendingCards:[],triple:false,cruise:[false,false,false,false],shields:[false,false,false,false],stats:{captures:0,destroyed:0,cardsUsed:0,skillKills:{}}})),
    cardPool:pool,monsters:[],bombs:[],current:0,die:null,phase:'roll',winner:null,turn:1,moves:0 };
  state.players.forEach(p=>drawCards(state,p,2,rng,'开局发卡'));return state;
}
const onRing=p=>p>0&&p<=50;
const ringDistance=(a,b)=>Math.min(Math.abs(a-b),52-Math.abs(a-b));
export function roadRange(state,center,radius){
  const cells=[];
  for(let d=-radius;d<=radius;d++)cells.push({cell:(center+d+52)%52,at:RING[(center+d+52)%52]});
  for(const player of state.players){
    const toEntry=ringDistance(center,globalIndex(player,50));
    for(let progress=51;progress<FINISH;progress++)if(toEntry+progress-50<=radius)cells.push({player:player.id,progress,at:position(player,progress)});
  }
  return cells;
}
export function missileRange(state,actor,piece){
  if(!Number.isInteger(piece)||!onRing(actor.pieces[piece]))return [];
  return roadRange(state,globalIndex(actor,actor.pieces[piece]),3);
}
export function missileTargets(state,actor,piece){
  const cells=missileRange(state,actor,piece),targets=[];
  if(!cells.length)return targets;
  for(const player of state.players)player.pieces.forEach((v,i)=>{
    if(v<=0||v>=FINISH||(player.id===actor.id&&i===piece))return;
    if(cells.some(c=>onRing(v)?c.cell===globalIndex(player,v):c.player===player.id&&c.progress===v))targets.push({player:player.id,piece:i});
  });
  return targets;
}
export function missileWalls(state,actor,piece){
  const cells=new Set(missileRange(state,actor,piece).map(c=>c.cell).filter(c=>c!==undefined));
  return state.barriers.filter(cell=>cells.has(cell));
}
export function cardOptions(state,index) {
  const actor=state.players[state.current];
  if(state.rules!=='skills'||state.phase!=='roll'||actor.pendingCards?.length||!Number.isInteger(index))return [];
  const kind=actor.hand[index],options=[];
  const add=(args,label)=>options.push({args,label});
  if(kind==='bomb')actor.pieces.forEach((v,piece)=>{if(onRing(v))add({piece},`${piece+1} 号飞机 · 在 ${globalIndex(actor,v)+1} 号格放置炸弹（飞机保留）`);});
  if(kind==='sacrifice'&&!(state.monsters||[]).some(m=>m.owner===actor.id))actor.pieces.forEach((v,piece)=>{if(onRing(v))add({piece},`牺牲 ${piece+1} 号飞机 · 在原格召唤怪兽`);});
  if(kind==='cruise')actor.pieces.forEach((v,piece)=>{if(v<51&&!actor.cruise?.[piece])add({piece},`${piece+1} 号飞机 · 持续双倍步数`);});
  if(kind==='dice')actor.pieces.forEach((v,piece)=>{
    for(let value=1;value<=6;value++)if(v<FINISH&&(v>=0||value%2===0))add({piece,value},`${piece+1} 号飞机 · ${v<0?'起飞':`前进 ${previewMove(v,value*moveMultiplier(actor),cruising(actor,piece)).walkSteps} 格`}（${value} 点）`);
  });
  if(kind==='retreat')for(const p of state.players)p.pieces.forEach((v,piece)=>{if(v>0&&v<FINISH)add({target:p.id,piece},`${p.name} ${piece+1} 号飞机 · 倒退 ${4*moveMultiplier(actor)*(cruising(p,piece)?2:1)} 格`);});
  if(kind==='triple'&&tripleLayers(actor)<2)add({},`下一次实际移动 ×${3**(tripleLayers(actor)+1)}（可配合定点骰子）`);
  if(kind==='barrier')for(let cell=0;cell<52;cell++){
    if(!state.barriers.includes(cell)&&!(state.monsters||[]).some(m=>m.cell===cell)&&!state.players.some(p=>p.pieces.some(v=>onRing(v)&&globalIndex(p,v)===cell)))add({cell},`公共航道 ${cell+1} 号格`);
  }
  if(kind==='recycle')add({},'抽两张牌并立即结束本回合');
  if(kind==='shield')actor.pieces.forEach((v,piece)=>{
    if(v>=0&&v<FINISH&&(kind!=='shield'||!actor.shields[piece]))add({piece},`${piece+1} 号飞机${actor.shields[piece]?'（有护盾）':''}`);
  });
  if(kind==='double')add({},actor.pieces.includes(-1)?`起飞 ${actor.pieces.filter(v=>v<0).length} 架飞机`:'机场没有飞机 · 消耗此卡抽一张');
  for(const enemy of state.players){
    if(allies(state,enemy.id,actor.id))continue;
    if((kind==='disrupt'||kind==='steal')&&enemy.hand.length)add({target:enemy.id},`${enemy.name}（${enemy.hand.length} 张卡）`);
  }
  if(kind==='missile')actor.pieces.forEach((v,piece)=>{
    if(!onRing(v))return;
    const targets=missileTargets(state,actor,piece),walls=missileWalls(state,actor,piece);
    if(!targets.length&&!walls.length)return;
    const names=targets.map(t=>{
      const p=state.players.find(p=>p.id===t.player);
      return `${allies(state,p.id,actor.id)?'友机 '+p.name:p.name} ${t.piece+1} 号${p.shields[t.piece]?'（护盾抵挡）':''}`;
    });
    names.push(...walls.map(cell=>`${cell+1} 号格城墙`));
    add({piece},`${piece+1} 号发射 → ${names.join('、')}`);
  });
  return options;
}
function hit(state,enemy,piece,rng) {
  if(enemy.shields[piece]){enemy.shields[piece]=false;return false;}
  if(enemy.cruise)enemy.cruise[piece]=false;
  enemy.pieces[piece]=-1;enemy.stats.destroyed++;drawCards(state,enemy,1,rng,'撞毁补偿');return true;
}
export function useCard(state,index,args={},rng=randomIndex) {
  if(!args||typeof args!=='object'||Array.isArray(args))return null;
  const option=cardOptions(state,index).find(o=>Object.keys(o.args).every(k=>o.args[k]===args[k]));
  if(!option)return null;
  const actor=state.players[state.current],kind=actor.hand[index],a=option.args;
  actor.hand.splice(index,1);state.skillUsed=true;actor.stats.cardsUsed++;
  const result={kind,actor:actor.id,args:{...a},effects:[{kind:'card-play',player:actor.id,card:kind}],text:`${actor.name}使用了「${CARDS[kind].name}」`};
  const enemy=state.players.find(p=>p.id===a.target);
  if(a.piece!==undefined)result.from=position(actor,actor.pieces[a.piece],a.piece);
  if(kind==='bomb'){
    state.bombs??=[];
    const cell=globalIndex(actor,actor.pieces[a.piece]);
    state.bombs.push({id:crypto.randomUUID(),owner:actor.id,cell,remaining:3});
    result.effects.push({kind:'bomb-place',at:RING[cell]});result.text+=`，在 ${cell+1} 号格布置炸弹，第三次自己的完整回合结束时引爆`;
  }
  if(kind==='sacrifice'){
    state.monsters??=[];state.monsters.push({owner:actor.id,cell:globalIndex(actor,actor.pieces[a.piece]),kills:0});
    actor.pieces[a.piece]=-1;actor.shields[a.piece]=false;actor.cruise[a.piece]=false;
    result.effects.push({kind:'summon',at:result.from});result.text+=`，牺牲 ${a.piece+1} 号飞机，召唤怪兽`;
  }
  if(kind==='dice'||kind==='retreat'){
    const movingPlayer=kind==='retreat'?enemy:actor,previousDie=state.die;
    result.from=position(movingPlayer,movingPlayer.pieces[a.piece],a.piece);
    const multiplier=kind==='retreat'?moveMultiplier(actor):1;
    if(kind==='retreat')actor.triple=false;
    state.die=kind==='retreat'?4:a.value;state.phase='choose';
    const movement=move(state,a.piece,rng,kind==='retreat'?{player:movingPlayer,direction:-1,multiplier}:null,false,{kind,actor:actor.id});
    result.movement={...movement,piece:a.piece};
    result.effects.push({kind:'extra-flight',from:result.from,route:movement.route.map(v=>position(movingPlayer,v,a.piece)),at:position(movingPlayer,movement.route.at(-1),a.piece),player:movingPlayer.id},...movement.monsterMoves.map(m=>({kind:'monster-move',...m})),...movement.effects);
    state.die=previousDie;
    if(state.phase!=='won')state.phase='roll';
    result.text+=`，${movingPlayer.name} ${a.piece+1} 号飞机${kind==='retreat'?`倒退 ${movement.steps} 格`:movement.from<0?'立即起飞':`额外前进 ${movement.steps} 格`}${movement.destroyed?'，碰到城墙被击回机场':movement.barrierBlocked?'，护盾抵消城墙，停在该格':''}，${state.phase==='won'?'达成归航目标！':'仍可正常出牌、掷骰'}`;
  }
  if(kind==='triple'){actor.triple=tripleLayers(actor)+1;result.text+=`，下一次实际移动步数 ×${moveMultiplier(actor)}（${actor.triple}/2 层）`;}
  if(kind==='cruise'){
    actor.cruise??=[false,false,false,false];actor.cruise[a.piece]=true;
    result.effects.push({kind:'cruise',at:result.from});result.text+=`，${a.piece+1} 号飞机持续双倍步数，进入最终航道结束`;
  }
  if(kind==='barrier'){result.effects.push({kind:'barrier',at:RING[a.cell]});state.barriers.push(a.cell);state.barrierOwners??={};state.barrierOwners[a.cell]=actor.id;result.text+=`，设在 ${a.cell+1} 号格`;}
  if(kind==='shield'){result.effects.push({kind:'shield',at:result.from});actor.shields[a.piece]=true;result.text+=`，保护 ${a.piece+1} 号飞机`;}
  if(kind==='missile'){
    // Snapshot the whole blast before moving planes or awarding replacement cards.
    const targets=missileTargets(state,actor,a.piece),walls=missileWalls(state,actor,a.piece);let enemies=0,friends=0,blocked=0;
    state.barriers=state.barriers.filter(cell=>!walls.includes(cell));
    for(const cell of walls){if(state.barrierOwners)delete state.barrierOwners[cell];result.effects.push({kind:'missile',from:result.from,at:RING[cell],wall:true});}
    for(const target of targets){
      const victim=state.players.find(p=>p.id===target.player),at=position(victim,victim.pieces[target.piece],target.piece);
      const captured=hit(state,victim,target.piece,rng);
      if(captured){recordSkillKill(actor,'missile');if(allies(state,victim.id,actor.id))friends++;else {enemies++;actor.stats.captures++;}}else blocked++;
      result.effects.push({kind:'missile',from:result.from,at,blocked:!captured});
    }
    result.text+=`，击毁敌机 ${enemies} 架、友机 ${friends} 架${walls.length?`，摧毁 ${walls.length} 道城墙`:''}${blocked?`，${blocked} 架被护盾保护`:''}`;
  }
  if(kind==='recycle'){drawCards(state,actor,2,rng,'他就堵了补牌');result.effects.push({kind:'skip-turn',at:position(actor,0)});state.die=null;state.phase='moving';result.effects.push(...endTurn(state,rng));result.text+='，抽两张牌并结束本回合';}
  if(kind==='double'){
    const grounded=actor.pieces.flatMap((v,i)=>v<0?[i]:[]);
    if(grounded.length){grounded.forEach(i=>actor.pieces[i]=0);result.effects.push({kind:'double',at:position(actor,0)});}
    else{drawCards(state,actor,1,rng,'一起起飞换牌');result.effects.push({kind:'resupply',at:position(actor,0)});result.text+='，机场没有飞机，抽一张新卡';}
  }
  if(kind==='disrupt'||kind==='steal'){
    const [card]=enemy.hand.splice(rng(enemy.hand.length),1);
    if(kind==='steal'){actor.hand.push(card);result.effects.push({kind:'steal',fromPlayer:enemy.id,toPlayer:actor.id});}
    while(enemy.hand.length<HAND_LIMIT&&enemy.pendingCards?.length)enemy.hand.push(enemy.pendingCards.shift());
    result.text+=`，${enemy.name}${kind==='steal'?'被偷走':'失去'}一张卡`;
  }
  return result;
}
export function chooseAICard(state) {
  if(state.rules!=='skills'||state.phase!=='roll'||state.players[state.current].pendingCards?.length)return null;
  const player=state.players[state.current],baseline=expectedMoveValue(state,player.id);
  let best=null,score=baseline+2;
  // Evaluate each distinct card and each legal target; unknown draws are valued by count only.
  for(const kind of new Set(player.hand)){
    const index=player.hand.indexOf(kind);
    for(const option of cardOptions(state,index)){
      const next=structuredClone(state);
      // Random steals/discards should not let the bot peek at an opponent's card faces.
      next.players.filter(p=>p.id!==player.id).forEach(p=>p.hand=p.hand.map(()=>null));
      if(!useCard(next,index,option.args,()=>0))continue;
      const value=expectedMoveValue(next,player.id);
      if(value>score){score=value;best={index,args:option.args};}
    }
  }
  return best;
}
export function globalIndex(player, progress) { return (player.id * 13 + progress - 1 + 52) % 52; }
export function position(player, progress, piece = 0) {
  if (progress < 0) {
    return rotatePoint([100 + piece % 2 * 100,100 + Math.floor(piece / 2) * 100],player.id);
  }
  if (progress === 0) return rotatePoint([85,275],player.id);
  if (progress <= 50) return RING[globalIndex(player, progress)];
  return rotatePoint([178.7 + (progress-51)*50,475],player.id);
}
export function legalPieces(state) {
  if (state.phase !== 'choose') return [];
  return state.players[state.current].pieces.flatMap((p, i) => p !== FINISH && (p >= 0 || state.die % 2 === 0) ? [i] : []);
}
export function roll(state, value) {
  if (state.players[state.current].pendingCards?.length || state.phase !== 'roll' || !Number.isInteger(value) || value < 1 || value > 6) return false;
  state.die = value;
  state.forcedDie = null;
  state.phase = 'choose';
  return true;
}
export function previewMove(progress, die,cruise=false) {
  if (progress < 0) return { target: 0, route: [0], jump: false, flight: false };
  const route = [];
  let p = progress, direction = 1,enteredHome=false;
  let accelerating=cruise&&progress<=50;
  for (let i = 0; i < die; i++) {
    const stride=accelerating?2:1;
    for(let j=0;j<stride;j++){
      if (p === FINISH) direction = -1;
      p += direction;
      route.push(p);
      if(accelerating&&p>=51){accelerating=false;enteredHome=true;break;}
    }
  }
  const walkSteps=route.length;
  let jump = false, flight = false;
  if (p === 18) { p = 30; route.push(p); flight = true; p = 34; route.push(p); jump = true; }
  else if (p > 0 && p <= 46 && p % 4 === 2) {
    p += 4; route.push(p); jump = true;
    if (p === 18) { p = 30; route.push(p); flight = true; }
  }
  return { target: p, route, jump, flight,walkSteps,enteredHome };
}
function previewRetreat(progress,steps) {
  const route=Array.from({length:Math.min(progress,steps)},(_,i)=>progress-i-1);
  let p=Math.max(0,progress-steps),jump=false,flight=false;
  if(p===30){p=18;route.push(p);flight=true;p=14;route.push(p);jump=true;}
  else if(onRing(p)&&p%4===2){
    p=Math.max(0,p-4);route.push(p);jump=true;
    if(p===30){p=18;route.push(p);flight=true;}
  }
  return {target:p,route,jump,flight};
}
function crossesFlight(route){
  return route.some((p,i)=>(p===18&&route[i+1]===30)||(p===30&&route[i+1]===18));
}
export function planMove(state,player,progress,die,direction=1,cruise=false) {
  const result=direction===-1?previewRetreat(progress,die*(cruise?2:1)):previewMove(progress,die,cruise);
  const walkSteps=result.walkSteps??die*(cruise&&direction===-1?2:1);
  result.walkSteps=walkSteps;
  const stop=result.route.findIndex(p=>onRing(p)&&state.barriers.includes(globalIndex(player,p)));
  if(stop>=0){
    result.route=result.route.slice(0,stop+1);result.target=result.route.at(-1);
    result.barrier=globalIndex(player,result.target);result.jump=false;result.flight=false;
  }
  // A shielded landing blocks the whole landing, before any capture at that cell.
  for(let i=Math.min(walkSteps,result.route.length)-1;i<result.route.length;i++){
    const p=result.route[i];
    if(!onRing(p)||(result.barrier!==undefined&&globalIndex(player,p)===result.barrier))continue;
    let defender=null;
    for(const enemy of state.players){
      if(allies(state,enemy.id,player.id))continue;
      const piece=enemy.pieces.findIndex((v,n)=>onRing(v)&&globalIndex(enemy,v)===globalIndex(player,p)&&enemy.shields[n]);
      if(piece>=0){defender={player:enemy.id,piece};break;}
    }
    if(!defender)continue;
    result.shieldStop=defender;result.target=p-direction;result.route=result.route.slice(0,i);
    if(result.route.at(-1)!==result.target)result.route.push(result.target);
    delete result.barrier;
    if(onRing(result.target)&&state.barriers.includes(globalIndex(player,result.target)))result.barrier=globalIndex(player,result.target);
    result.flight=crossesFlight(result.route);
    result.jump=false;break;
  }
  result.enteredHome=cruise&&result.route.some(p=>p>=51);
  return result;
}
function crossesHomePlane(player,route,enemy,progress){
  // Either direction of the flight crosses the opposite colour's third home-lane cell.
  return enemy.id===(player.id+2)%4&&progress===53&&crossesFlight(route);
}
export function move(state, piece, rng=randomIndex,extra=null,rewardCaptures=true,skill=null) {
  if (!extra&&!legalPieces(state).includes(piece)) return null;
  const player = extra?.player||state.players[state.current];
  const multiplier=extra?extra.multiplier:player.pieces[piece]>=0?moveMultiplier(player):1;
  const boosted=multiplier>1;
  const steps=state.die*multiplier;
  if(boosted&&!extra)player.triple=false;
  const cruise=cruising(player,piece);
  const result = planMove(state,player,player.pieces[piece],steps,extra?.direction||1,cruise);
  if(result.enteredHome&&player.cruise)player.cruise[piece]=false;
  result.steps=cruise?(extra?.direction===-1?steps*2:result.walkSteps):steps;result.boosted=boosted;result.cruising=cruise;
  result.from = player.pieces[piece];
  result.captured = [];
  result.blocked = [];
  result.effects = [];
  const protectedPieces=new Set();
  if(result.shieldStop){
    const defender=state.players.find(p=>p.id===result.shieldStop.player),i=result.shieldStop.piece;
    protectedPieces.add(`${defender.id}:${i}`);
  }
  function strike(enemy,i){
    const key=`${enemy.id}:${i}`;
    if(protectedPieces.has(key))return;
    const at=position(enemy,enemy.pieces[i],i);
    if(!hit(state,enemy,i,rng)){
      protectedPieces.add(key);result.blocked.push({player:enemy.id,piece:i});result.effects.push({kind:'blocked',at});return;
    }
    recordSkillKill(state.players.find(p=>p.id===skill?.actor),skill?.kind);player.stats.captures++;result.captured.push({player:enemy.id,piece:i});result.effects.push({kind:'capture',at});
  }
  // Ordinary transit is safe; flight crossings additionally hit the intersected home cell.
  const encounteredMonsters=new Set();
  const landingStart=Math.min(result.walkSteps,result.route.length)-1;
  for(let routeIndex=landingStart;routeIndex<result.route.length;routeIndex++){
    const p=result.route[routeIndex];
    if (p === 0 || p > 50 || (result.barrier!==undefined&&globalIndex(player,p)===result.barrier)) continue;
    for(const monster of state.monsters||[]){
      if(monster.kills>=2||monster.cell!==globalIndex(player,p)||encounteredMonsters.has(monster.owner))continue;
      encounteredMonsters.add(monster.owner);const at=position(player,p,piece);
      if(!hit(state,player,piece,rng)){
        result.blocked.push({monster:true,player:monster.owner,piece});result.effects.push({kind:'blocked',at});
        result.monsterStopped=true;result.target=p;result.route=result.route.slice(0,routeIndex+1);
        result.walkSteps=Math.min(result.walkSteps,routeIndex+1);result.jump=false;result.flight=crossesFlight(result.route);
        result.shieldStop=null;delete result.barrier;break;
      }
      const owner=state.players.find(v=>v.id===monster.owner);monster.kills++;owner.stats.captures++;recordSkillKill(owner,'sacrifice');drawCards(state,owner,1,rng,'怪兽击杀奖励');
      result.effects.push({kind:'crash',at});result.destroyed=true;result.monsterDestroyed=true;
      result.route=result.route.slice(0,routeIndex+1);result.walkSteps=Math.min(result.walkSteps,routeIndex+1);result.target=-1;result.shieldStop=null;delete result.barrier;
      break;
    }
    state.monsters=(state.monsters||[]).filter(m=>m.kills<2);
    if(result.monsterDestroyed||result.monsterStopped)break;
    if(result.shieldStop&&p===result.target)continue;
    for (const enemy of state.players) {
      if (allies(state,enemy.id,player.id)) continue;
      enemy.pieces.forEach((enemyP, i) => {
        if (enemyP > 0 && enemyP <= 50 && globalIndex(enemy, enemyP) === globalIndex(player, p)) {
          strike(enemy,i);
        }
      });
    }
  }
  if(result.shieldStop){
    const defender=state.players.find(p=>p.id===result.shieldStop.player),i=result.shieldStop.piece;
    defender.shields[i]=false;result.blocked.push(result.shieldStop);
    result.effects.push({kind:'blocked',at:position(defender,defender.pieces[i],i)});
  }
  for(const enemy of state.players){
    if(allies(state,enemy.id,player.id))continue;
    enemy.pieces.forEach((p,i)=>{if(crossesHomePlane(player,result.route,enemy,p))strike(enemy,i);});
  }
  if(rewardCaptures&&!extra&&result.captured.length)drawCards(state,player,result.captured.length,rng,'正常撞机奖励');
  player.pieces[piece] = result.target;
  if(result.target===FINISH){player.shields[piece]=false;drawCards(state,player,1,rng,'归航奖励');}
  if(result.barrier!==undefined){
    const wallOwner=state.players.find(p=>p.id===state.barrierOwners?.[result.barrier]);
    if(state.barrierOwners)delete state.barrierOwners[result.barrier];
    state.barriers.splice(state.barriers.indexOf(result.barrier),1);
    if(player.shields[piece]){
      player.shields[piece]=false;result.barrierBlocked=true;
      result.effects.push({kind:'blocked',at:RING[result.barrier]});
    }else{
      if(player.cruise)player.cruise[piece]=false;
      player.pieces[piece]=-1;player.stats.destroyed++;recordSkillKill(wallOwner,'barrier');
      result.destroyed=true;result.target=-1;
      drawCards(state,player,1,rng,'城墙撞毁补偿');
      result.effects.push({kind:'crash',at:RING[result.barrier]});
    }
  }
  result.monsterMoves=[];
  if(player.id===state.players[state.current].id){
    const followedSteps=Math.min(result.walkSteps,result.route.length);
    const monsterResult=advanceMonsters(state,player.id,followedSteps,rng,result.monsterStopped?result.blocked.filter(b=>b.monster).map(b=>b.player):[],extra?.direction||1);
    result.monsterMoves=monsterResult.moves;result.effects.push(...monsterResult.effects);
  }
  state.moves++;
  if (hasFinished(state,player)) { state.endedAt=Date.now();state.winner = player.id;state.winningPiece=piece; state.phase = 'won'; }
  else state.phase = 'moving';
  return result;
}
export function advanceMonsters(state,ownerId,steps,rng=randomIndex,heldOwners=[],direction=1){
  const moves=[],effects=[];
  if(state.rules!=='skills'||!Number.isInteger(steps)||steps<1||steps>108||![1,-1].includes(direction))return {moves,effects};
  const owner=state.players.find(p=>p.id===ownerId);if(!owner)return {moves,effects};
  for(const monster of (state.monsters||[]).filter(m=>m.owner===ownerId&&!heldOwners.includes(m.owner))){
    const route=[RING[monster.cell]];let crashed=false;
    for(let i=0;i<steps;i++){
      monster.cell=(monster.cell+direction+52)%52;route.push(RING[monster.cell]);
      const wall=state.barriers.indexOf(monster.cell);
      if(wall>=0){state.barriers.splice(wall,1);if(state.barrierOwners)delete state.barrierOwners[monster.cell];crashed=true;effects.push({kind:'crash',at:RING[monster.cell]});break;}
    }
    if(!crashed){
      for(const victim of state.monsters||[]){
        if(victim===monster||victim.expired||victim.cell!==monster.cell)continue;
        victim.expired=true;effects.push({kind:'capture',at:RING[monster.cell],monster:true});
      }
    }
    let count=0;
    // Stable player/plane ordering, including friendly fire; at most two lifetime kills.
    if(!crashed)for(const victim of state.players)for(let piece=0;piece<4&&monster.kills<2;piece++){
      if(!onRing(victim.pieces[piece])||globalIndex(victim,victim.pieces[piece])!==monster.cell)continue;
      const at=position(victim,victim.pieces[piece],piece);
      if(hit(state,victim,piece,rng)){monster.kills++;count++;owner.stats.captures++;recordSkillKill(owner,'sacrifice');effects.push({kind:'capture',at});}
      else effects.push({kind:'blocked',at});
    }
    if(count)drawCards(state,owner,count,rng,'怪兽击杀奖励');
    moves.push({owner:ownerId,route,kills:monster.kills,vanished:crashed||monster.kills>=2});
    if(crashed)monster.expired=true;
  }
  state.monsters=(state.monsters||[]).filter(m=>m.kills<2&&!m.expired);
  return {moves,effects};
}
function advanceBombs(state,ownerId,rng){
  const effects=[];
  if(state.rules!=='skills')return effects;
  state.bombs??=[];
  const due=[];
  for(const bomb of state.bombs)if(bomb.owner===ownerId&&--bomb.remaining<=0)due.push(bomb);
  // Remove expired bombs before resolving damage: reconnects never replay their explosion.
  state.bombs=state.bombs.filter(b=>!due.includes(b));
  for(const bomb of due){
    const range=roadRange(state,bomb.cell,5),owner=state.players.find(p=>p.id===bomb.owner),targets=[];
    let destroyed=0,blocked=0;
    for(const player of state.players)for(let piece=0;piece<4;piece++){
      const progress=player.pieces[piece];
      if(progress<=0||progress>=FINISH)continue;
      if(!range.some(c=>onRing(progress)?c.cell===globalIndex(player,progress):c.player===player.id&&c.progress===progress))continue;
      const at=position(player,progress,piece),killed=hit(state,player,piece,rng);
      targets.push({at,blocked:!killed});
      if(killed){destroyed++;recordSkillKill(owner,'bomb');if(owner&&!allies(state,player.id,owner.id))owner.stats.captures++;}else blocked++;
    }
    const monsters=(state.monsters||[]).filter(m=>ringDistance(bomb.cell,m.cell)<=5);
    state.monsters=(state.monsters||[]).filter(m=>!monsters.includes(m));
    effects.push({kind:'bomb-explode',owner:bomb.owner,at:RING[bomb.cell],cells:range.map(c=>c.at),targets,destroyed,blocked,monstersDestroyed:monsters.length,
      text:`${owner?.name||'玩家'}的定时炸弹引爆，击毁 ${destroyed} 架飞机、${monsters.length} 只怪兽${blocked?`，${blocked} 架被护盾保护`:''}`});
  }
  return effects;
}
export function endTurn(state,rng=randomIndex) {
  const effects=[];
  if (state.phase === 'won') return effects;
  if (state.phase === 'roll' || (state.phase === 'choose' && legalPieces(state).length)) return effects;
  if (state.die !== 6) {
    const player=state.players[state.current];
    player.completedTurns=(player.completedTurns??Math.max(0,state.round-1))+1;
    effects.push(...advanceBombs(state,player.id,rng));
    if(player.completedTurns%4===0)drawCards(state,player,1,rng,'个人四回合补卡');
    state.current = (state.current + 1) % state.players.length; state.turn++;
    if(state.current===0)state.round++;
  }
  state.die = null;
  state.skillUsed=false;state.forcedDie=null;
  state.phase = 'roll';
  return effects;
}
const planeValue=p=>p<0?0:p===FINISH?195:p>=51?125+(p-51)*8:12+p*1.8;
function positionValue(state,id){
  const own=state.players.find(p=>p.id===id);
  if(state.players.some(p=>allies(state,p.id,id)&&hasFinished(state,p)))return 100000;
  if(state.players.some(p=>!allies(state,p.id,id)&&hasFinished(state,p)))return -100000;
  let value=0;
  // Delayed blast estimates stay cheap and conservative; future positions are unknown.
  for(const bomb of state.bombs||[])for(const p of state.players)for(const [piece,v] of p.pieces.entries()){
    if(v<=0||v>=FINISH)continue;
    const distance=onRing(v)?ringDistance(bomb.cell,globalIndex(p,v)):ringDistance(bomb.cell,globalIndex(p,50))+v-50;
    if(distance<=5)value+=(allies(state,p.id,id)?-1:.48)*(p.shields[piece]?8:planeValue(v))*.2/Math.max(1,bomb.remaining);
  }
  for(const monster of state.monsters||[])value+=(allies(state,monster.owner,id)?1:-.48)*(2-monster.kills)*18;
  for(const p of state.players){
    const weight=allies(state,p.id,id)?1:-.48;
    value+=weight*(p.pieces.reduce((sum,v)=>sum+planeValue(v),0)+p.hand.length*7+p.shields.filter(Boolean).length*10);
  }
  // Expected damage from each opponent's best collision on its next die roll.
  // Real routes account for flight/jump landings, barriers, shared squares and shields.
  for(const enemy of state.players){
    if(allies(state,enemy.id,id))continue;
    let expected=0;
    for(let die=1;die<=6;die++){
      let worst=0;
      for(const [piece,p] of enemy.pieces.entries()){
        if(p<0||p===FINISH)continue;
        const steps=die*moveMultiplier(enemy),route=planMove(state,enemy,p,steps,1,cruising(enemy,piece));
        const landings=new Set(route.route.slice(Math.min(route.walkSteps,route.route.length)-1).filter(v=>onRing(v)&&(route.barrier===undefined||globalIndex(enemy,v)!==route.barrier)).map(v=>globalIndex(enemy,v)));
        const loss=own.pieces.reduce((sum,v,i)=>sum+((onRing(v)&&landings.has(globalIndex(own,v))||crossesHomePlane(enemy,route.route,own,v))?(own.shields[i]?10:planeValue(v)-(state.rules==='skills'&&own.hand.length<HAND_LIMIT?7:0)):0),0);
        worst=Math.max(worst,loss);
      }
      expected+=worst/6;
    }
    value-=expected*(state.die===6?.55:.9);
  }
  return value;
}
function moveCandidates(state,id){
  return legalPieces(state).map(piece=>{
    const next=structuredClone(state);move(next,piece,()=>0);
    return {piece,next,score:positionValue(next,id)};
  });
}
function expectedMoveValue(state,id){
  let sum=0;
  const dice=state.forcedDie?[state.forcedDie]:[1,2,3,4,5,6];
  for(const die of dice){
    const next=structuredClone(state);next.phase='roll';next.forcedDie=null;roll(next,die);
    const choices=moveCandidates(next,id);
    sum+=choices.length?Math.max(...choices.map(c=>c.score)):positionValue(next,id);
  }
  return sum/dice.length;
}
export function chooseAI(state) {
  const id=state.players[state.current].id,candidates=moveCandidates(state,id);
  for(const choice of candidates){
    // Six grants a bonus action: look one roll ahead without inventing future skill draws.
    if(state.die===6&&choice.next.phase!=='won'){
      const continuation=structuredClone(choice.next);continuation.phase='roll';continuation.forcedDie=null;
      choice.score+=.65*(expectedMoveValue(continuation,id)-choice.score);
    }
  }
  candidates.sort((a,b)=>b.score-a.score||a.piece-b.piece);
  return candidates[0]?.piece;
}

export function standings(state){
  return state.players.map(p=>({id:p.id,name:p.name,arrived:p.pieces.filter(v=>v===FINISH).length,progress:p.pieces.reduce((n,v)=>n+Math.max(0,v),0),...p.stats}))
    .sort((a,b)=>b.arrived-a.arrived||b.progress-a.progress);
}
export function matchSummary(state){
  const skillKills=Object.fromEntries(['dice','retreat','missile','barrier','sacrifice','bomb'].map(kind=>[kind,0]));
  for(const player of state.players)for(const kind of Object.keys(skillKills))skillKills[kind]+=player.stats?.skillKills?.[kind]||0;
  const durationMs=Number.isFinite(state.startedAt)&&Number.isFinite(state.endedAt)?Math.max(0,state.endedAt-state.startedAt):null;
  return {durationMs,skillKills};
}
