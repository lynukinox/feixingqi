import {CARD_KEYS, CARDS, COLORS, NAMES, teamName} from './engine.js';

const $ = id => document.getElementById(id);
const names = Object.fromEntries(CARD_KEYS.map(key => [key,CARDS[key].name]));
Object.assign(names, {
  barrier:'路障', missile:'导弹', disrupt:'干扰', recycle:'回收', double:'全机起飞',
  triple:'三倍推进', retreat:'倒退四格', steal:'窃取', sacrifice:'牺牲（奶龙变身）',
});
const modes = {classic:'经典', skills:'技能自由对战', skills2v2:'技能 2v2'};
const statuses = {running:'模拟中', done:'完成', cancelled:'已停止', failed:'中断'};
const lean = ['dice','double','shield','cruise','triple','barrier'];
const date = time => new Date(time).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
const safe = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const number = value => Number.isFinite(value) ? value.toLocaleString('zh-CN',{maximumFractionDigits:2}) : '—';
const pct = value => Number.isFinite(value) ? number(value) + '%' : '—';
const ratio = (a,b) => b ? a * 100 / b : null;
const sum = (rows,key) => rows.reduce((n,row) => n + Number(row[key]),0);
const mean = (rows,key) => rows.length ? sum(rows,key) / rows.length : null;
const configName = c => (c.rules==='skills2v2'?'双人局 · 2v2 组队':(c.count===2?'单挑 1 对 1':'四人')+' · '+modes[c.rules]) + ' · ' + (c.finishGoal===3?'快速局':'标准局');
const title = r => r.config.label || configName(r.config);
const team = r => r.config.rules === 'skills2v2';
let current, base, active;
let page = 'overview', pageIndex = 0, matchOrder = 'long', cardOrder = 'uses';
let requestId = 0, busy = false, pollTimer;

async function api(path, data) {
  const response = await fetch(path, data && {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
function notice(message = '') {
  $('notice').textContent = message;
  $('notice').hidden = !message;
}
function updateInputs() {
  const classic = $('rules').value === 'classic';
  $('player-count').hidden = $('rules').value === 'skills2v2';
  const count = $('cards').querySelectorAll(':checked').length;
  $('pool').hidden = classic;
  $('reward-test').hidden = classic;
  $('missile-setting').hidden = classic || !$('cards').querySelector('input[value="missile"]:checked');
  $('pool-count').textContent = count + ' / ' + CARD_KEYS.length;
  $('inputs').disabled = $('copy').disabled = Boolean(active || busy);
  $('start').disabled = Boolean(active || busy || (!classic && !count));
  $('start').textContent = active ? '模拟进行中' : !classic && !count ? '请至少选择一张卡' : '开始模拟';
}
function selectPool(keys) {
  for (const box of $('cards').children) box.firstChild.checked = keys.includes(box.firstChild.value);
  updateInputs();
}
for (const key of CARD_KEYS) {
  const label = document.createElement('label');
  label.title = CARDS[key].name;
  label.innerHTML = '<input type="checkbox" checked value="'+key+'">' + names[key];
  $('cards').append(label);
}
$('all').onclick = () => selectPool(CARD_KEYS);
$('clear').onclick = () => selectPool([]);
$('lean').onclick = () => selectPool(lean);
$('inputs').onchange = updateInputs;
for (const button of document.querySelectorAll('[data-games]')) {
  button.onclick = () => { $('games').value = button.dataset.games; };
}
function parameters() {
  return {
    rules:$('rules').value, finishGoal:Number($('settings').elements.goal.value),
    count:$('rules').value === 'skills2v2' ? 4 : Number($('count').value),
    games:$('games').valueAsNumber, seed:$('seed').valueAsNumber, label:$('label').value.trim(),
    cardPool:[...$('cards').querySelectorAll(':checked')].map(el=>el.value),
    noCaptureReward:$('no-reward').checked,
    missileWeight:Number($('missile-weight').value),
  };
}
function loadParameters(c) {
  $('rules').value = c.rules;
  $('count').value = String(c.count ?? 4);
  $('settings').elements.goal.value = String(c.finishGoal);
  $('games').value = c.games;
  $('seed').value = c.seed;
  $('label').value = c.label;
  $('no-reward').checked = !!c.noCaptureReward;
  $('missile-weight').value = String(c.missileWeight ?? 10);
  selectPool(c.cardPool.length ? c.cardPool : CARD_KEYS);
  $('settings').scrollIntoView({block:'nearest'});
}
$('copy').onclick = () => loadParameters(current.config);

function delta(value, ref, unit = '') {
  if (!Number.isFinite(value) || !Number.isFinite(ref)) return '';
  const diff = Math.round((value - ref) * 100) / 100;
  return '<span class="delta">' + (diff>0?'+':'') + number(diff) + unit + '</span>';
}
function table(head, rows) {
  const headers = head.map(h=>'<th>'+h+'</th>').join('');
  const body = rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('');
  return '<div class="scroll"><table><thead><tr>'+headers+'</tr></thead><tbody>'+body+'</tbody></table></div>';
}
function panel(title, content, extra = '') {
  return '<section class="panel"><h2>'+title+extra+'</h2>'+content+'</section>';
}
const note = text => '<p class="note">'+text+'</p>';
function stats(r) {
  const rows = r.matches;
  if (!rows.length) return {};
  const turns = rows.map(m=>m.turns).sort((a,b)=>a-b);
  const launches = rows.flatMap(m=>m.launches);
  const comebacks = rows.filter(m=>m.comeback!==null);
  return {
    turns:mean(rows,'turns'), tail:mean(rows,'tail'), crashes:mean(rows,'crashes'),
    home:mean(rows,'firstHome'), launch:launches.reduce((a,b)=>a+b,0)/launches.length,
    min:turns[0], max:turns.at(-1), p90:turns[Math.ceil(turns.length*.9)-1],
    late:mean(rows,'lateCrashes'), bounces:mean(rows,'bounces'), idle:Math.max(...rows.map(m=>m.idle)),
    skipped:ratio(sum(rows,'skips'),sum(rows,'rolls')), forced:ratio(sum(rows,'forced'),sum(rows,'rolls')),
    pointWin:ratio(sum(rows,'pointWin'),rows.length), homeWin:ratio(sum(rows,'homeWin'),rows.length),
    comeback:ratio(sum(comebacks,'comeback'),comebacks.length),
    mostLost:ratio(sum(rows,'mostLostWins'),sum(rows,'mostLostCount')),
  };
}
function histogram(r, ref) {
  const rows = r.matches.concat(ref?.matches ?? []);
  const binSize = Math.max(10,Math.ceil(Math.max(...rows.map(row=>row.turns))/100)*10);
  const groups = [r,ref].filter(Boolean).map(report=>{
    const bins = Array(10).fill(0);
    for (const row of report.matches) bins[Math.floor((row.turns-1)/binSize)]++;
    return bins.map(count=>({count, share:ratio(count,report.matches.length) ?? 0}));
  });
  const high = Math.max(...groups.flat().map(b=>b.share));
  let html = '<div class="histogram">';
  for (let i=0; i<10; i++) {
    const range = (i*binSize+1)+'–'+((i+1)*binSize)+' 回合';
    html += '<div class="bin" title="'+range+'">';
    for (const [g,bins] of groups.entries()) {
      const bin = bins[i];
      const label = range + (g?' 基准 ':' 当前 ') + bin.count+' 局 · '+pct(bin.share);
      html += '<div class="bar '+(g?'baseline':'')+'" title="'+label+'" style="height:'+bin.share/high*82+'%">';
      if (bin.count && !ref) html += '<small>'+bin.count+'</small>';
      html += '</div>';
    }
    html += '</div>';
  }
  html += '</div><div class="axis">'+[0,2,4,6,8,10].map(i=>'<span>'+i*binSize+'</span>').join('')+'</div>';
  return panel('回合分布',html,'<small>'+(ref?'绿 · 当前　橙 · 基准':'每格 '+binSize+' 回合')+'</small>');
}
function seatChart(r, ref) {
  const grouped = team(r);
  const matched = ref && team(ref)===grouped && (r.config.count??4)===(ref.config.count??4);
  const lines = [];
  if (grouped) lines.push([teamName(0),[0,2]],[teamName(1),[1,3]]);
  else if (r.config.count===2) lines.push([NAMES[0],[0]],[NAMES[2],[2]]);
  else NAMES.forEach((name,i)=>lines.push([name,[i]]));
  const html = lines.map(([name,ids])=>{
    const wins = data => ids.reduce((n,id)=>n+data.wins[id],0);
    const value = ratio(wins(r),r.matches.length);
    const previous = matched ? ratio(wins(ref),ref.matches.length) : null;
    const fill = grouped ? 'linear-gradient(90deg,'+ids.map(i=>COLORS[i]).join(',')+')' : COLORS[ids[0]];
    const bar = '<div class="track" style="--fair:'+100/lines.length+'%"><i style="width:'+value+'%;background:'+fill+'"></i></div>';
    const compare = matched ? '<div class="track baseref"><i class="baseline" style="width:'+previous+'%"></i></div>' : '';
    return '<div class="seat-label"><span>'+name+'</span><span>'+wins(r)+' 胜　<b>'+pct(value)+'</b> '+delta(value,previous,' 个百分点')+'</span></div>'+bar+compare;
  }).join('');
  const finishers = grouped ? note('达标玩家　'+r.wins.map((n,i)=>NAMES[i]+' '+n).join('　')) : '';
  return panel(grouped?'队伍胜率':'座位胜率',html+finishers,'<small>均分线 '+100/lines.length+'%</small>');
}
function teamFinishPanel(r) {
  if (!team(r) || !r.matches[0]?.finish?.team) return '';
  const rows=r.matches, n=rows.length;
  const own=rows.filter(m=>m.winner===m.finish.pointId).length;
  const partner=rows.filter(m=>m.pointWin && m.winner!==m.finish.pointId).length;
  const stats=rows.map(m=>m.finish.team);
  const events=[['crashes','全队坠机'],['friendly','其中己方造成'],['retreats','被对手倒退'],['bounces','过终点折返']]
    .map(([key,label])=>[label,stats.filter(s=>s[key]>0).length,sum(stats,key),number(mean(stats,key))]);
  return panel('双人局 · 先到赛点的一队',
    note('红蓝一队，黄绿一队。任一队员归航 '+r.config.finishGoal+' 架即全队获胜。以下从首位队员到达赛点开始统计。')+
    table(['胜负结果','局数','占比'],[['本人达标',own],['队友达标',partner],['被对方逆转',n-own-partner]]
      .map(([label,count])=>[label,count,pct(ratio(count,n))]))+
    table(['两名队员合计','涉及局数','次数','场均次数'],events)+
    note('领先队至少一名只差一架获胜的队员有飞机在终道的回合占 '+pct(ratio(sum(stats,'homeTurns'),sum(rows,'tail')))+'。己方造成包含自己和队友的误伤。'));
}

function finishPanel(r) {
  if (!r.matches[0]?.finish) return '';
  const rows=r.matches, games=rows.length, tails=sum(rows,'tail');
  const all=rows.map(m=>m.finish);
  const stages=[['airport','全在机场'],['early','起飞区至第 25 步'],['late','第 26 至 50 步'],['home','终道']];
  const group=v=>v<0?'airport':v<26?'early':v<=50?'late':'home';
  const progress=stages.map(([key,name])=>{
    const subset=rows.filter(m=>group(m.finish.start)===key);
    const turns=sum(all.map(f=>f.turns),key);
    return [name,subset.length,number(mean(subset,'tail')),number(turns/games),pct(ratio(turns,tails))];
  });
  const crashes={};
  for (const f of all) for (const [kind,count] of Object.entries(f.crashes)) {
    crashes[kind]=(crashes[kind]??0)+count;
  }
  const causes=Object.entries(crashes).sort((a,b)=>b[1]-a[1]).map(([key,n])=>
    (key==='collision'?'普通撞机':names[key]??'其他')+' '+n+' 次').join('、');
  const events=[
    ['坠机',f=>f.victimCounts[f.pointId]],
    ['被对手倒退',f=>f.retreats],
    ['过终点折返',f=>f.bounces],
    ['从终道退回或坠机后失去终道位置',f=>f.forcedOut],
    ['掷骰无机可走',f=>f.noMove],
  ].map(([label,get])=>{
    const counts=all.map(get);
    return [label,counts.filter(n=>n>0).length,counts.reduce((a,b)=>a+b,0),number(counts.reduce((a,b)=>a+b,0)/games)];
  });
  return panel('决胜阶段 · 首位赛点玩家',
    note('从第一位玩家只差一架归航开始，跟踪其最靠前的未归航飞机。左侧按刚到赛点的位置分组，右侧按随后每个全场回合开始时的位置累计，掷六追加行动不另计。')+
    table(['位置','起始局数','该组平均剩余回合','场均停留回合','回合占比'],progress)+
    note('全场至少一名赛点玩家有飞机在终道的回合占 '+pct(ratio(sum(all,'threatsAtHome'),tails))+'。终道位置不等于一定要等精确点数。')+
    table(['首位赛点玩家遭遇','涉及局数','次数','场均次数'],events)+
    note('坠机来源包括'+(causes||'本批无坠机')+'。倒退净损失合计 '+sum(all,'retreatSteps')+' 步，倒退中坠机另计。各事件可能重叠，出现次数不能直接换算为拖延回合。'));
}

function overview(r, ref) {
  const a = stats(r), b = ref ? stats(ref) : {};
  const metrics = [
    ['turns','场均回合','全场合计'],['tail','冠军点后回合','从首次冠军点到结束'],
    ['crashes','场均坠机','含技能和误伤'],['pointWin','冠军点胜率','率先到达的一方','%'],
  ];
  const tiles = metrics.map(([key,label,tip,unit])=>{
    const value = unit ? pct(a[key]) : number(a[key]);
    const sub = ref ? '较基准 '+delta(a[key],b[key],unit?' 个百分点':'') : tip;
    return '<div class="kpi">'+label+'<b>'+value+'</b><small>'+sub+'</small></div>';
  }).join('');
  const pace = [
    ['min','最短局'],['max','最长局'],['p90','90% 对局结束时的回合数'],
    ['launch','首次起飞 · 个人回合均值'],['home','全场首次归航 · 平均回合'],
    ['idle','最长连续空过 · 个人回合'],['skipped','掷骰后无机可走','%'],['forced','只有一架可走','%'],
    ['bounces','场均过终点折返'],['late','冠军点后场均坠机'],
    ['homeWin','首架归航方胜率','%'],['comeback','冠军点时末位方翻盘率','%'],['mostLost','坠机最多玩家胜率','%'],
  ];
  const rows = [...metrics,...pace].map(row=>{
    const [key,label] = row;
    const percent = row.at(-1)==='%';
    const format = percent ? pct : number;
    return ref ? [label,format(a[key]),format(b[key]),delta(a[key],b[key],percent?' 个百分点':'')||'—'] : [label,format(a[key])];
  });
  const details = table(ref ? ['指标','当前','基准','差值'] : ['指标','当前'],rows);
  return '<div class="metrics">'+tiles+'</div><div class="charts">'+histogram(r,ref)+seatChart(r,ref)+'</div>'+teamFinishPanel(r)+finishPanel(r)+
    panel('节奏与翻盘',details+note('回合按全场交接计，掷出 6 的追加行动并入当前回合。空过指整回合未移动也未用卡。首次起飞只统计实际起飞者。冠军点指只差一架获胜。末位按此时归航数判断，组队取队内最高值。坠机最多并列时每人各计一次。'));
}

function options(id, choices, selected) {
  return '<select aria-label="排序方式" id="'+id+'">'+Object.entries(choices).map(([key,label])=>
    '<option value="'+key+'" '+(selected===key?'selected':'')+'>'+label+'</option>').join('')+'</select>';
}
function cardValues(c) {
  if (!c) return {};
  return {...c, rate:ratio(c.uses,c.draws), hold:c.held/c.uses, perKill:c.kills/c.uses,
    steps:c.distance/c.moves, win:ratio(c.wins,c.users)};
}
function economyStats(r) {
  if (!r?.matches[0]?.economy || r.config.rules==='classic') return null;
  const sources = {}, chains = {}, gaps = [];
  let drawn=0, plays=0, sequences=0, top=0, topWins=0, lost=0, lostWins=0, behind=0, reversals=0;
  for (const {economy:e,winner} of r.matches) {
    const won = id => team(r) ? id%2===winner%2 : id===winner;
    for (const [reason,n] of Object.entries(e.sources)) {
      sources[reason]=(sources[reason]??0)+n;
      drawn+=n;
    }
    for (const [length,n] of Object.entries(e.chains)) {
      chains[length]=(chains[length]??0)+n;
      sequences+=n;
      plays+=n*length;
    }
    top+=e.top.length;
    topWins+=e.top.filter(won).length;
    lost+=e.lost.length;
    lostWins+=e.lost.filter(won).length;
    if (e.gap) {
      gaps.push(e.gap);
      const bottom=e.lost.filter(id=>e.trailing.includes(id));
      behind+=bottom.length;
      reversals+=bottom.filter(won).length;
    }
  }
  const avg = side => Object.fromEntries(['drawn','held','used'].map(key=>
    [key,mean(gaps.map(g=>g[side]),key)]));
  return {sources,chains,drawn,plays,sequences,top,topWins,lost,lostWins,behind,reversals,players:r.config.count??4,
    ahead:avg('ahead'),last:avg('behind'),games:r.matches.length,gaps:gaps.length,
    reward:(sources['正常撞机奖励']??0)+(sources['奶龙击杀奖励']??0)};
}
function economyPanel(r,ref) {
  const a=economyStats(r), b=economyStats(ref);
  if (!a) return '';
  const groups=b?[a,b]:[a];
  const header=label=>[label,'当前',...(b?['基准']:[])];
  const row=(label,format)=>[label,...groups.map(format)];
  const rate=(x,n)=>pct(ratio(x,n))+' ('+x+'/'+n+')';
  const resources=[
    row('每人每局抽牌',v=>number(v.drawn/v.games/v.players)),
    row('击杀奖励占比（含奶龙）',v=>pct(ratio(v.reward,v.drawn))),
    row('击杀最多者胜率',v=>rate(v.topWins,v.top)),
    row('坠机最多者胜率',v=>rate(v.lostWins,v.lost)),
    row('坠机最多且赛点时末位的胜率',v=>rate(v.reversals,v.behind)),
    row('每次连续出牌均值 / 最长',v=>number(v.plays/v.sequences)+' / '+Math.max(0,...Object.keys(v.chains))),
    row('连续出牌至少 3 张',v=>pct(ratio(v.sequences-(v.chains[1]??0)-(v.chains[2]??0),v.sequences))),
    ...[['drawn','累计抽牌'],['used','累计用牌'],['held','剩余手牌']].map(([key,name])=>
      row('赛点时'+name+'（领先 / 末位）',v=>number(v.ahead[key])+' / '+number(v.last[key]))),
  ];
  const reasons=[...new Set(groups.flatMap(v=>Object.keys(v.sources)))];
  reasons.sort((x,y)=>(a.sources[y]??0)-(a.sources[x]??0));
  return panel('技能卡资源',table(header('指标'),resources)+
    note('并列最多时每人计一次。首次有人只差一架获胜时，按归航数比较领先和末位人均资源。组队按队内最高归航数排名。连招从首张牌算到掷骰或结束行动，电脑每次最多出 10 张。')+
    table(header('抽卡来源'),reasons.map(k=>row(safe(k),v=>number(v.sources[k]??0)+' · '+pct(ratio(v.sources[k]??0,v.drawn)))))+
    note('包含开局、补偿、换牌和抽到后弃掉的牌。窃取只转移手牌，不新增抽卡。'));
}
function dragonPanel(r,ref) {
  const rows = [];
  for (const [label, report] of [['当前',r],['基准',ref]]) {
    const d = report?.cards.sacrifice;
    if (d?.full == null) continue;
    const meals = d.kills + d.friendly;
    rows.push([label, d.uses, number(d.kills/d.uses), pct(ratio(d.friendly,meals)),
      pct(ratio(d.full,d.uses)), pct(ratio(d.bothEnemies,d.uses)),
      number(d.duration/(d.uses-d.unfinished)), d.full, d.reverted, d.crashed, d.unfinished,
      d.passive]);
  }
  if (!rows.length) return '';
  return panel('奶龙变身',table(['报告','变身','每次打掉敌机','误伤占比','吃满率','两架均为敌机率',
    '平均持续回合','吃满恢复','离开外环恢复','坠机','局末未恢复','被动吃机'],rows)+
    note('吃满率和双敌机率按全部变身计算。误伤占比按吃掉的飞机计算。持续时间只统计已结束的变身，按个人回合计，含变身当回合，掷六连动不另计。被动吃机指飞机落到奶龙格被吃。'));
}
function skills(r,ref) {
  const keys = CARD_KEYS.filter(k=>r.cards[k] || ref?.cards[k]);
  if (!keys.length) return panel('技能分析',note('经典模式没有技能卡。'));
  const fields = [
    ['draws','抽取'],['uses','使用'],['rate','使用率'],['hold','持有回合'],['kills','打掉'],['perKill','每用击杀'],
    ['friendly','误伤'],['steps','平均推进'],['users','使用人次'],['win','使用者胜率'],
  ];
  keys.sort((x,y)=>(cardValues(r.cards[y])[cardOrder]||0)-(cardValues(r.cards[x])[cardOrder]||0));
  const rows = keys.map(key=>{
    const a = cardValues(r.cards[key]), b = cardValues(ref?.cards[key]);
    const cells = fields.map(([field])=>{
      const percent = field==='win' || field==='rate';
      const format = percent ? pct : number;
      const comparison = ref ? '<small class="delta">基 '+format(b[field])+'</small>' : '';
      return format(a[field])+comparison;
    });
    return [names[key], ...cells];
  });
  const sort = options('card-order',{uses:'按使用次数',rate:'按使用率',hold:'按持有回合',kills:'按打掉数',win:'按胜率'},cardOrder);
  const help = note('按原卡名显示。使用率为使用张数除以抽取张数，窃取只转移卡牌。持有回合从当前持有人得到卡到打出，按个人完整回合计。每位玩家每局使用过同一卡只计一人次，组队按全队胜负。使用者胜率受局面和 AI 策略影响。')+
    note('打掉归属技能来源，误伤含自己和队友。平均推进按该卡参与的实际移动计算，含跳飞，撞毁计 0，倒退按反向位移计，多张增益共同生效时分别记入。');
  const combos = [...new Set([...Object.keys(r.combos), ...Object.keys(ref?.combos ?? {})])];
  combos.sort((x,y)=>(r.combos[y]||0)-(r.combos[x]||0));
  const counts = combos.map(k=>{
    const row = [k.split('+').map(kind=>names[kind]).join(' + '),r.combos[k]??0];
    if (ref) row.push(ref.combos[k]??0);
    return row;
  });
  return economyPanel(r,ref)+dragonPanel(r,ref)+panel('卡牌表现',table(['卡牌',...fields.map(f=>f[1])],rows)+help,sort)+
    panel('技能联动', (counts.length ? table(ref?['同一次移动','当前','基准']:['同一次移动','次数'],counts) : note('尚无联动记录。'))+
      note('统计同次移动实际参与的增益、定点骰子、倒退四格和奶龙移动。两层三倍推进分别列出。'));
}

function matches(r) {
  const a = stats(r);
  const order = options('match-order',{long:'最长优先',short:'最短优先',tail:'残局最长',crashes:'坠机最多',idle:'空过最多',seed:'按种子'},matchOrder);
  const sorted = [...r.matches].sort((x,y)=>{
    if (matchOrder==='short') return x.turns-y.turns;
    if (matchOrder==='long') return y.turns-x.turns;
    if (matchOrder==='seed') return x.seed-y.seed;
    return y[matchOrder]-x[matchOrder];
  });
  const replay = seed => '<button data-replay="'+seed+'" '+(active||busy?'disabled':'')+'>重跑此局</button>';
  const rows = sorted.slice(pageIndex*15,pageIndex*15+15).map(m=>{
    const flags = [];
    if (m.turns>a.p90) flags.push('超 P90');
    if (m.idle>=3) flags.push('连续空过');
    if (m.tail>=60) flags.push('长残局');
    const winner = team(r) ? teamName(m.winner) : NAMES[m.winner];
    return [m.seed, winner, m.turns, m.tail, m.crashes, m.idle, m.bounces, flags.join(' · ')||'—',replay(m.seed)];
  });
  const pages = Math.ceil(sorted.length/15);
  const pager = pages>1 ? '<div class="pager"><button id="prev" '+(!pageIndex?'disabled':'')+'>上一页</button>'+
    (pageIndex+1)+' / '+pages+'<button id="next" '+(pageIndex+1>=pages?'disabled':'')+'>下一页</button></div>' : '';
  const issues = r.issues.length ? panel('未完成对局',table(['种子','原因',''],r.issues.map(m=>[m.seed,safe(m.issue),replay(m.seed)]))) : '';
  return issues+panel('逐局明细',note('标记回合数超过本批第 90 百分位、连续空过至少 3 个个人回合或冠军点后至少 60 回合的对局。重跑使用原种子和参数、当前本机规则。')+
    table(['种子','胜方','回合','残局','坠机','最长空过','折返','标记',''],rows)+pager,order);
}

function describe(r) {
  const config = r.config;
  const info = [configName(config),r.matches.length+' / '+config.games+' 局',statuses[r.status],
    '种子 '+config.seed,'引擎 '+r.version,date(r.started)];
  if (r.ended) info.push('耗时 '+number((r.ended-r.started)/1000)+' 秒');
  if (r.issues.length) info.push(r.issues.length+' 局异常已排除');
  if (config.noCaptureReward) info.push('模拟取消普通撞机奖励');
  if (config.cardPool.includes('missile')) info.push('导弹权重 '+(config.missileWeight ?? 10));
  let html = info.join('　·　');
  if (config.cardPool.length) {
    html += '<details><summary>本局卡池 · '+config.cardPool.length+' 种</summary>'+
      config.cardPool.map(k=>names[k]).join('、')+'</details>';
  }
  return html;
}
function render() {
  $('report').hidden = !current;
  $('empty').hidden = Boolean(current);
  if (!current) return;
  $('title').textContent = title(current);
  const poolOpen = $('meta').querySelector('details')?.open;
  $('meta').innerHTML = describe(current);
  if (poolOpen && $('meta').querySelector('details')) $('meta').querySelector('details').open = true;
  if (base) {
    $('meta').insertAdjacentHTML('beforeend','<div class="reference">基准 · '+describe(base)+'</div>');
    if (base.config.seed !== current.config.seed || base.matches.length !== current.matches.length ||
        (base.config.count??4)!==(current.config.count??4) || base.config.rules !== current.config.rules || base.config.finishGoal !== current.config.finishGoal) {
      $('meta').insertAdjacentHTML('beforeend','<div class="reference">样本数量、种子或玩法条件有差异，比较总量时请留意。</div>');
    }
  }
  if (!current.matches.length && !current.issues.length) {
    $('content').innerHTML = note(current.status==='running'?'等待第一局完成…':'本次模拟没有完成的对局。');
    return;
  }
  if (!current.matches.length) page = 'matches';
  for (const button of document.querySelectorAll('[data-page]')) {
    button.setAttribute('aria-pressed',String(button.dataset.page===page));
    button.disabled = !current.matches.length && button.dataset.page!=='matches';
  }
  $('content').innerHTML = {overview,skills,matches}[page](current,base);
}
function choose(id, choices, value, empty) {
  const select = $(id);
  const options = choices.map(r=>new Option(title(r)+' · '+r.completed+' 局 · '+date(r.started)+
    (r.status==='done'?'':' · '+statuses[r.status]),r.id));
  if (empty) options.unshift(new Option(empty,''));
  select.replaceChildren(...options);
  select.value = value;
  select.disabled = choices.length === 0;
}
function progress() {
  $('running').hidden = !active;
  if (!active) return;
  const n = active.completed + active.failed;
  const total = active.config.games;
  $('progress').max = total;
  $('progress').value = n;
  $('progress-label').textContent = '正在模拟　'+n+' / '+total+' 局';
  const seconds = Math.max(0,(Date.now()-active.started)/1000);
  const eta = n ? Math.ceil((total-n)*seconds/n) : null;
  $('eta').textContent = title(active)+'　'+(eta===null?'计算用时中…':'预计剩余 '+Math.floor(eta/60)+' 分 '+eta%60+' 秒');
  $('stop').disabled = busy;
}
async function refresh(preferred, compareId) {
  clearTimeout(pollTimer);
  const id = ++requestId;
  try {
    const state = await api('/status');
    if (id !== requestId) return;
    const wasRunning = Boolean(active);
    active = state.active;
    $('connection').textContent = '本机已连接';
    $('connection').className = 'online';
    const reports = [...state.reports];
    if (state.latest && !reports.some(r=>r.id===state.latest.id)) reports.unshift(state.latest);
    if (active && !reports.some(r=>r.id===active.id)) reports.unshift(active);
    const requested = preferred || $('history').value;
    const selected = reports.find(r=>r.id===requested) || reports[0];
    const refs = state.reports.filter(r=>r.id!==selected?.id && r.completed &&
      (r.config.count??4)===(selected?.config.count??4) && r.config.rules===selected?.config.rules);
    const ref = refs.find(r=>r.id===(compareId ?? $('compare').value));
    choose('history',reports,selected?.id,'');
    choose('compare',refs,ref?.id || '','不对比');
    if (selected) history.replaceState(null,'','#'+selected.id+(ref?'~'+ref.id:''));
    updateInputs();
    progress();
    const changed = wasRunning!==Boolean(active) || current?.id!==selected?.id || base?.id!==ref?.id ||
      current?.status!==selected?.status || current?.matches.length!==selected?.completed ||
      current?.issues.length!==selected?.failed;
    if (changed || !selected) {
      const [result, comparison] = await Promise.all([
        selected && api('/reports/'+selected.id),
        ref && (base?.id===ref.id ? base : api('/reports/'+ref.id)),
      ]);
      if (id!==requestId) return;
      current = result;
      base = comparison;
      render();
    }
    notice(current?.error);
    if (active) pollTimer = setTimeout(()=>refresh(),1200);
  } catch (error) {
    if (id !== requestId) return;
    $('connection').textContent = '连接中断';
    $('connection').className = '';
    notice('暂时无法读取报告，正在重连。'+error.message);
    pollTimer = setTimeout(()=>refresh(),3000);
  }
}
async function run(config) {
  if (busy || active) return;
  busy = true;
  updateInputs();
  try {
    const job = await api('/start',config);
    page = 'overview';
    pageIndex = 0;
    $('compare').value = '';
    await refresh(job.id);
    if (innerWidth<=760) $('running').scrollIntoView({block:'start'});
  } catch (error) {
    notice(error.message);
  } finally {
    busy = false;
    updateInputs();
    progress();
  }
}
$('settings').onsubmit = event => {
  event.preventDefault();
  run(parameters());
};
$('stop').onclick = async () => {
  if (busy || !active) return;
  busy = true;
  progress();
  try {
    await api('/stop',{id:active.id});
    await refresh();
  } catch (error) {
    notice(error.message);
  } finally {
    busy = false;
    updateInputs();
    progress();
  }
};
$('history').onchange = () => { pageIndex = 0; refresh(); };
$('compare').onchange = () => refresh();
document.querySelector('nav').onclick = event => {
  if (!event.target.dataset.page) return;
  page = event.target.dataset.page;
  render();
};
$('content').onchange = event => {
  if (event.target.id==='card-order') cardOrder = event.target.value;
  if (event.target.id==='match-order') {
    matchOrder = event.target.value;
    pageIndex = 0;
  }
  render();
};
$('content').onclick = event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.replay) {
    const seed = Number(button.dataset.replay);
    run({...current.config, seed, games:1, label:'单局复核 · '+seed});
    return;
  }
  pageIndex += button.id==='next' ? 1 : -1;
  render();
};
refresh(...location.hash.slice(1).split('~'));
