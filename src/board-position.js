import { FINISH, position } from './engine.js';

// Ring coordinates are shared by all players. Apply stack offsets to a fresh pair.
export function piecePoint(player, piece, winning = false) {
  const progress = player.pieces[piece];
  const arrived = progress === FINISH && !winning;
  const [x, y] = position(player, arrived ? -1 : progress, piece);
  if (progress < 0 || progress === FINISH) return [x, y];

  const stack = player.pieces.flatMap((value, index) => (value === progress ? [index] : []));
  if (stack.length === 1) return [x, y];
  const slot = stack.indexOf(piece);
  return [x + ((slot % 2) - 0.5) * 19, y + (Math.floor(slot / 2) - 0.5) * 19];
}
