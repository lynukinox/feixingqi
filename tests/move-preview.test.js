import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, globalIndex, position, roll } from '../src/engine.js';
import { previewLanding } from '../src/move-preview.js';

const game = () => createState({ rules: 'skills', mode: 'local', rng: () => 0 });

test('flight, crossing capture and finish previews leave the game intact', () => {
  const s = game(), p = s.players[0];
  p.pieces = [17, 55, 3, -1];
  s.players[2].pieces[0] = 53;
  roll(s, 1);
  const before = structuredClone(s);
  const flight = previewLanding(s, 0);
  assert.deepEqual(flight.route, [17, 18, 30, 34].map(v => position(p, v)));
  assert.equal(flight.kind, 'capture');
  assert.match(flight.text, /飞跃.*跳跃.*打掉 1 架/);
  assert.equal(previewLanding(s, 1).kind, 'finish');
  assert.deepEqual(s, before);
});

test('boosted cruise stops at the first wall and respects shields', () => {
  const s = game(), p = s.players[0];
  p.pieces[0] = 3;
  p.triple = 1;
  p.cruise[0] = true;
  roll(s, 1);
  assert.deepEqual(previewLanding(s, 0).at, position(p, 9));
  s.barriers = [globalIndex(p, 5)];
  const crash = previewLanding(s, 0);
  assert.deepEqual(crash.at, position(p, 5));
  assert.equal(crash.kind, 'danger');
  p.shields[0] = true;
  assert.match(previewLanding(s, 0).text, /护盾挡住路障/);
});

test('a six delays a blast that would otherwise destroy the landing plane', () => {
  for (const die of [1, 6]) {
    const s = game(), p = s.players[0];
    p.pieces[0] = 9 - die;
    s.bombs = [{ owner: p.id, remaining: 1, cell: globalIndex(p, 9) }];
    roll(s, die);
    assert.equal(previewLanding(s, 0).kind, die === 6 ? 'normal' : 'danger');
    assert.equal(s.bombs[0].remaining, 1);
  }
});
