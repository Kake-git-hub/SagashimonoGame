import { IMAGES } from '../images';
import { ITEM_KINDS, ITEM_NAMES } from '../logic/config';
import { countItems } from '../logic/engine';
import { ItemKind } from '../types';

/** 「はっぴょう」の窓: 取ったばかりのものを大きく、種類ごとの数を下に出す */
export function HappyouWindow({ got }: { got: ItemKind[] }) {
  const counts = countItems(got);
  const last = got.at(-1);
  return (
    <div className="kobito-window" role="status" aria-label={`はっぴょう ${last ? ITEM_NAMES[last] : ''}`}>
      <h2>はっぴょう</h2>
      <div className="kobito-window-frame">
        {last ? (
          <div key={got.length} className="kobito-window-item">
            <img src={IMAGES[last]} alt="" />
            <span>{ITEM_NAMES[last]}</span>
          </div>
        ) : <span className="kobito-window-empty">？</span>}
      </div>
      <ul>
        {ITEM_KINDS.map(kind => (
          <li key={kind} aria-label={`${ITEM_NAMES[kind]} ${counts[kind]}こ`}><img src={IMAGES[kind]} alt="" />{counts[kind]}</li>
        ))}
      </ul>
    </div>
  );
}
