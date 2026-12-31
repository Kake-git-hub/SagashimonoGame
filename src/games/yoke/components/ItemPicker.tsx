import { useState } from 'react';
import { useTapGuard } from '../../../hooks/useTapGuard';
import { ITEMS, itemInfo } from '../logic/config';
import { canExchange, chooseItem, exchange, owns, Wallet } from '../logic/items';
import { ItemId } from '../types';

interface Props {
  wallet: Wallet;
  disabled?: boolean;
  onChange: (wallet: Wallet) => void;
}

// 星をアイテムと交換する・持って行くアイテムを 1 つ選ぶ（はじめの画面と きゅうけい で使う）
export function ItemPicker({ wallet, disabled, onChange }: Props) {
  const [asking, setAsking] = useState<ItemId | null>(null);
  const ready = useTapGuard(undefined, asking);
  const info = asking && itemInfo(asking);

  return (
    <>
      <div className="yoke-items" role="group" aria-label="アイテム">
        {ITEMS.map(item => {
          const has = owns(wallet, item.id);
          const can = canExchange(wallet, item.id);
          const selected = wallet.item === item.id;
          let note = `⭐ あと ${item.stars - wallet.stars}こ`;
          if (selected) note = 'もっていく ✓';
          else if (has) note = 'もってるよ';
          else if (can) note = `⭐${item.stars}で こうかん`;
          return (
            <button
              key={item.id}
              className={`yoke-item${selected ? ' is-selected' : ''}${can ? ' can-exchange' : ''}`}
              disabled={disabled || !(has || can)}
              aria-pressed={selected}
              onClick={() => (has ? onChange(chooseItem(wallet, item.id)) : setAsking(item.id))}
            >
              <span className={`yoke-item-emoji${has || can ? '' : ' is-locked'}`}>{item.emoji}</span>
              <span className="yoke-item-name">{item.name}{has && item.id === 'gun' ? ` ×${wallet.bag.gun}` : ''}</span>
              <span className="yoke-item-note">{item.description}</span>
              <span className="yoke-item-state">{note}</span>
            </button>
          );
        })}
      </div>
      {info && (
        <div className="yoke-overlay" role="dialog" aria-label="こうかん">
          <div className="yoke-card">
            <h2>{info.name}と こうかんする？</h2>
            <div className="yoke-gift">{info.emoji}</div>
            <p>{info.description}<br /><strong>⭐ {wallet.stars}こ → 0こに なるよ</strong></p>
            <button
              className="yoke-main"
              disabled={!ready}
              onClick={() => { onChange(exchange(wallet, info.id)); setAsking(null); }}
            >
              こうかんする！
            </button>
            <button className="yoke-sub" disabled={!ready} onClick={() => setAsking(null)}>まだ ためる</button>
          </div>
        </div>
      )}
    </>
  );
}
