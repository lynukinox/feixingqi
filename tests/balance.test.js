import test from 'node:test';
import assert from 'node:assert/strict';
import {settings, simulate, cardStream} from '../balance/simulation.js';
import {newReport, record} from '../balance/report.js';
import {createState, chooseAICard, useCard, CARD_WEIGHTS, drawCards} from '../src/engine.js';

const options = {rules:'skills', finishGoal:3, games:100, seed:141};

test('missile experiment preserves every other weight and theft sampling', () => {
  for (const missileWeight of [10,7.5,5]) {
    const config=settings({...options,missileWeight});
    const weights={...CARD_WEIGHTS,missile:missileWeight};
    const total=Object.values(weights).reduce((sum,w)=>sum+w*2,0);
    let ticket=0;
    const random=cardStream(config,max=>{assert.equal(max,total);return ticket++;});
    const state=createState({rules:'skills',rng:()=>0});
    const player=state.players[0];player.hand=[];
    drawCards(state,player,total,random);
    assert.deepEqual([...player.hand,...player.pendingCards], config.cardPool.flatMap(k=>Array(weights[k]*2).fill(k)));
    assert.equal(cardStream(config,max=>max-1)(5),4);
  }
  assert.throws(()=>settings({...options,missileWeight:0}));
});

test('simulation records real card events only, without leaking observers into AI previews', () => {
  const events = [];
  const observer = {
    draw(p, kind) { events.push(['draw',p.id,kind]); },
    play(p, index, kind) { events.push(['play',p.id,kind]); },
    kill(p, victim, kind) { events.push(['kill',p.id,victim.id,kind]); },
  };
  const state = createState({rules:'skills',observer,rng:()=>0});
  assert.equal(events.length,8);
  events.length = 0;
  state.players[0].pieces[0] = 1;
  state.players[0].hand = ['missile'];
  state.players[2].pieces[0] = 27;
  const choice = chooseAICard(state);
  assert.deepEqual(events,[]);
  useCard(state,choice.index,choice.args,()=>0);
  assert.deepEqual(events,[['play',0,'missile'],['kill',0,2,'missile'],['draw',2,'dice']]);
});

test('seeded team matches reproduce all recorded outcomes and reject empty pools', () => {
  assert.throws(()=>settings({...options,cardPool:[]}));
  assert.throws(()=>settings({...options,games:1001}));
  const config = settings({...options,rules:'skills2v2',cardPool:['dice','triple','double']});
  const first = simulate(config, config.seed);
  assert.deepEqual(simulate(config,config.seed),first);
  assert.ok(first.turns >= first.firstHome && first.tail >= 0);
  assert.ok(Object.values(first.cards).every(c=>c.uses<=c.draws && c.wins<=c.users && c.held>=0));
  const report = newReport('test',config,'dev');
  record(report,first);
  record(report,{seed:142,issue:'test'});
  assert.equal(report.matches.length,1);
  assert.equal(report.issues.length,1);
  assert.equal(report.wins[first.winner],1);
  assert.deepEqual(report.cards,first.cards);
});
