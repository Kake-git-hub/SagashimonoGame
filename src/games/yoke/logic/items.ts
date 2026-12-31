/**
 * 星とアイテムの交換（はじめの画面・きゅうけい・遊んでいる間で共通）
 * - アイテムと交換すると、星は（余った分も）0 になる
 * - くつ・たては、ずっと使える。じゅう・とうめいは、使い切るとなくなる
 * - 持って行けるのは 1 つ。持ちかえても、ほかのアイテムはなくならない
 */
import { Bag, ItemId } from '../types';
import { itemInfo } from './config';

export interface Wallet {
  stars: number;
  item: ItemId | null;
  bag: Bag;
}

export const EMPTY_BAG: Bag = { gun: 0, shoes: 0, shield: 0, ghost: 0 };

export const owns = (w: Wallet, id: ItemId): boolean => w.bag[id] > 0;

export function chooseItem(w: Wallet, id: ItemId): Wallet {
  return { stars: w.stars, bag: w.bag, item: owns(w, id) ? id : w.item };
}

export const canExchange = (w: Wallet, id: ItemId): boolean => !owns(w, id) && w.stars >= itemInfo(id).stars;

export function exchange(w: Wallet, id: ItemId): Wallet {
  if (!canExchange(w, id)) return { stars: w.stars, item: w.item, bag: w.bag };
  return { stars: 0, item: id, bag: { ...w.bag, [id]: itemInfo(id).uses } };
}

// 1 回使う。使い切ったら手ばなす
export function spend(w: Wallet, id: ItemId): Wallet {
  const left = Math.max(0, w.bag[id] - 1);
  return { stars: w.stars, bag: { ...w.bag, [id]: left }, item: left === 0 && w.item === id ? null : w.item };
}
