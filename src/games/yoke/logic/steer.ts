import { GameState } from '../types';

export type Direction = [number, number];

// 押しているキーの向きへ動かす
export function steerByKeys(s: GameState, held: Iterable<Direction>): void {
  for (const [dx, dy] of held) {
    if (dx !== 0) s.target.x = s.player.x + dx * 60;
    if (dy !== 0) s.target.y = s.player.y + dy * 60;
  }
}
