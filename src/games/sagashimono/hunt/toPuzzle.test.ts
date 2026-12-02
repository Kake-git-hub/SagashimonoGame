import { describe, expect, it } from 'vitest';
import { isPointInPolygon, isPolygonPosition } from '../../../types';
import { huntPuzzleId, isHuntPuzzleId, toCustomPuzzle } from './toPuzzle';
import { outcomeOf } from './wire';
import type { WireHuntItem } from './wire';

const item: WireHuntItem = {
  id: 'my:job1-0-1',
  createdAt: 1234,
  item: { name: 'うみの そこ' },
  hunt: {
    targets: [
      { title: 'ねこ', boxes: [{ x: 100, y: 200, w: 50, h: 60 }] },
      { title: 'かに', boxes: [{ x: 0, y: 0, w: 40, h: 40 }, { x: 500, y: 500, w: 40, h: 40 }, { x: 900, y: 900, w: 100, h: 100 }] },
    ],
  },
};

describe('toCustomPuzzle', () => {
  const puzzle = toCustomPuzzle(item, 'data:image/webp;base64,AAAA');
  it('ID・名前・作った時刻・絵', () => {
    expect(puzzle.id).toBe('custom-hunt-my-job1-0-1');
    expect(puzzle.id).toBe(huntPuzzleId(item.id));
    expect([puzzle.name, puzzle.createdAt, puzzle.imageData, puzzle.imageSrc]).toEqual(['うみの そこ', 1234, 'data:image/webp;base64,AAAA', 'data:image/webp;base64,AAAA']);
  });
  it('四角は、4 つの角のポリゴンになる（左上・右上・右下・左下）', () => {
    expect(puzzle.targets[0]).toEqual({ title: 'ねこ', positions: [{ type: 'polygon', points: [{ x: 100, y: 200 }, { x: 150, y: 200 }, { x: 150, y: 260 }, { x: 100, y: 260 }] }] });
  });
  it('四角の中を押すと当たり、外は当たらない（いまの当たり判定で）', () => {
    const pos = puzzle.targets[0].positions[0];
    if (!isPolygonPosition(pos)) throw new Error('polygon ではない');
    expect(isPointInPolygon(125, 230, pos)).toBe(true);
    expect(isPointInPolygon(160, 230, pos)).toBe(false);
  });
  it('四角が 3 つなら、場所も 3 つ', () => {
    expect(puzzle.targets[1].positions).toHaveLength(3);
  });
  it('お題の無い品目は、お題 0 個のパズル', () => {
    expect(toCustomPuzzle({ ...item, hunt: undefined }, 'x').targets).toEqual([]);
  });
});

describe('isHuntPuzzleId', () => {
  it('AI で作ったパズルだけ', () => {
    expect(isHuntPuzzleId('custom-hunt-my-job1-0-1')).toBe(true);
    expect(isHuntPuzzleId('custom-1700000000')).toBe(false);
    expect(isHuntPuzzleId('きっちん')).toBe(false);
  });
});

describe('outcomeOf', () => {
  const job = (status: 'waiting' | 'working' | 'kept' | 'failed', done: boolean, itemId?: string) => ({ id: 'j', done, createdAt: 0, candidates: [{ index: 0, status, notes: [], ...(itemId ? { itemId } : {}) }] });
  it('まだ・できた・できなかった', () => {
    expect(outcomeOf(job('waiting', false))).toEqual({ state: 'working' });
    expect(outcomeOf(job('working', false))).toEqual({ state: 'working' });
    expect(outcomeOf(job('kept', true, 'my:a'))).toEqual({ state: 'made', itemId: 'my:a' });
    expect(outcomeOf(job('failed', true))).toEqual({ state: 'failed' });
    expect(outcomeOf(job('failed', false))).toEqual({ state: 'failed' });
  });
});
