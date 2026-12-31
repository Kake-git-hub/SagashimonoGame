import { useRef } from 'react';
import { View } from '../render/render';
import { GameState } from '../types';

const DRAG_GAIN = 1.4; // 指を少し動かすだけで届くように

/**
 * なぞった分だけ動かす（キャラクターは指の下に来ない）。使うのは、その canvas に最初にふれた指だけ。
 * canvas ごとに別々に持つので、左右に分けた画面で 2 人が同時にさわっても混ざらない
 */
export function useDragSteer(viewRef: React.RefObject<View | null>, getState: () => GameState, enabled: () => boolean) {
  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const onEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.id === e.pointerId) dragRef.current = null;
  };
  return {
    onPointerDown: (e: React.PointerEvent<HTMLCanvasElement>) => {
      // isPrimary なら、ほかの指はもう無い（前の指を離した知らせが届かなかったときも、ここで持ち直す）
      if (dragRef.current && !e.isPrimary) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      const s = getState();
      s.target = { ...s.player };
    },
    onPointerMove: (e: React.PointerEvent<HTMLCanvasElement>) => {
      const drag = dragRef.current;
      const view = viewRef.current;
      if (!drag || drag.id !== e.pointerId || !view) return;
      if (enabled()) {
        const { target } = getState();
        target.x += ((e.clientX - drag.x) / view.scale) * DRAG_GAIN;
        target.y += ((e.clientY - drag.y) / view.scale) * DRAG_GAIN;
      }
      drag.x = e.clientX;
      drag.y = e.clientY;
    },
    onPointerUp: onEnd,
    onPointerCancel: onEnd,
    onLostPointerCapture: onEnd,
  };
}
