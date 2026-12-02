/**
 * サーバーから届いたさがしものの絵を、いまの「じぶんで つくった パズル」（CustomPuzzle）の形にする
 *
 * 保存の形・置き場（IndexedDB）は、エディタで作ったパズルと同じ。ID が `custom-hunt-` で始まるものが、AI で作ったパズル。
 */
import type { CustomPuzzle, PolygonPosition } from '../../../types';
import type { HuntBox, WireHuntItem } from './wire';

const HUNT_PREFIX = 'custom-hunt-';
// 品目の ID（`my:…`）から、パズルの ID。記号は - にする
export const huntPuzzleId = (itemId: string): string => `${HUNT_PREFIX}${itemId.replace(/[^A-Za-z0-9_-]/g, '-')}`;
export const isHuntPuzzleId = (id: string): boolean => id.startsWith(HUNT_PREFIX);

// 四角 → 4 つの角のポリゴン（左上・右上・右下・左下）
const toPolygon = (b: HuntBox): PolygonPosition => ({
  type: 'polygon',
  points: [
    { x: b.x, y: b.y },
    { x: b.x + b.w, y: b.y },
    { x: b.x + b.w, y: b.y + b.h },
    { x: b.x, y: b.y + b.h },
  ],
});

export function toCustomPuzzle(item: WireHuntItem, imageDataUrl: string): CustomPuzzle {
  return {
    id: huntPuzzleId(item.id),
    name: item.item.name,
    imageSrc: imageDataUrl,
    imageData: imageDataUrl,
    targets: (item.hunt?.targets ?? []).map((t) => ({ title: t.title, positions: t.boxes.map(toPolygon) })),
    createdAt: item.createdAt,
  };
}
