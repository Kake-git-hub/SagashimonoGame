import { describe, expect, it } from 'vitest';
import { canExchange, chooseItem, EMPTY_BAG, exchange, spend, Wallet } from './items';

const wallet = (stars: number, w: Partial<Wallet> = {}): Wallet => ({ stars, item: null, bag: EMPTY_BAG, ...w });

describe('星とアイテムの交換', () => {
  it('10・20・30・40 個で交換でき、足りないとできない', () => {
    for (const [id, stars] of [['gun', 10], ['shoes', 20], ['shield', 30], ['ghost', 40]] as const) {
      expect(canExchange(wallet(stars - 1), id)).toBe(false);
      expect(exchange(wallet(stars - 1), id)).toEqual(wallet(stars - 1));
      expect(exchange(wallet(stars), id)).toMatchObject({ stars: 0, item: id });
    }
  });
  it('余った星も 0 になる', () => {
    expect(exchange(wallet(39), 'gun')).toEqual({ stars: 0, item: 'gun', bag: { ...EMPTY_BAG, gun: 3 } });
  });
  it('くつ・たては、ほかと交換してもなくならず、持ちかえられる', () => {
    let w = exchange(wallet(20), 'shoes');
    w = exchange({ ...w, stars: 30 }, 'shield');
    w = exchange({ ...w, stars: 10 }, 'gun');
    expect(w.bag).toEqual({ gun: 3, shoes: 1, shield: 1, ghost: 0 });
    expect(chooseItem(w, 'shoes').item).toBe('shoes');
    expect(chooseItem(w, 'ghost').item).toBe('gun');
  });
  it('もう持っているものとは交換できない（星をむだにしない）', () => {
    expect(canExchange({ ...exchange(wallet(20), 'shoes'), stars: 20 }, 'shoes')).toBe(false);
  });
  it('使い切ったら、また交換できる', () => {
    const w = spend(exchange(wallet(40), 'ghost'), 'ghost');
    expect(w).toEqual(wallet(0));
    expect(canExchange({ ...w, stars: 40 }, 'ghost')).toBe(true);
  });
});
