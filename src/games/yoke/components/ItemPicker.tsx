import { ITEMS, ownedItems } from '../logic/config';
import { ItemId } from '../types';

interface Props {
  stars: number;
  selected: ItemId | null;
  disabled?: boolean;
  onSelect: (item: ItemId) => void;
}

// もって いく アイテムを 1 つ えらぶ。まだ もらっていないものは、あと いくつ星が要るかを出す
export function ItemPicker({ stars, selected, disabled, onSelect }: Props) {
  const owned = ownedItems(stars);
  return (
    <div className="yoke-items" role="group" aria-label="もっていく アイテム">
      {ITEMS.map(item => {
        const has = owned.includes(item.id);
        return (
          <button
            key={item.id}
            className={`yoke-item${selected === item.id ? ' is-selected' : ''}`}
            disabled={!has || disabled}
            aria-pressed={selected === item.id}
            onClick={() => onSelect(item.id)}
          >
            <span className={`yoke-item-emoji${has ? '' : ' is-locked'}`}>{item.emoji}</span>
            <span className="yoke-item-name">{item.name}</span>
            <span className="yoke-item-note">{has ? item.description : `⭐ あと ${item.stars - stars}こ`}</span>
          </button>
        );
      })}
    </div>
  );
}
