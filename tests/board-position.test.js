import test from 'node:test';
import assert from 'node:assert/strict';
import { piecePoint } from '../src/board-position.js';
import { FINISH, RING, position } from '../src/engine.js';

test('repeated stack previews keep four distinct markers without moving the track', () => {
  const player = { id: 0, pieces: [7, 7, 7, 7] };
  const track = structuredClone(RING);
  const points = () => player.pieces.map((_, i) => piecePoint(player, i));
  const first = points();
  assert.equal(new Set(first.map(String)).size, 4);
  assert.deepEqual(points(), first);
  assert.deepEqual(RING, track);
});

test('only the winning plane stays on the finish square for the celebration', () => {
  const player = { id: 2, pieces: [FINISH, FINISH, FINISH, FINISH] };
  assert.deepEqual(piecePoint(player, 1), position(player, -1, 1));
  assert.deepEqual(piecePoint(player, 3, true), position(player, FINISH, 3));
});
