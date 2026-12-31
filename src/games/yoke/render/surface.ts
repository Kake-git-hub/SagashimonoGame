import { layout, View } from './render';

const MAX_DPR = 2;

export interface Surface {
  ctx: CanvasRenderingContext2D;
  dpr: number;
  dispose: () => void;
}

// canvas の大きさを画面に合わせ続ける（回転しても、同じ canvas を使い回す）
export function createSurface(canvas: HTMLCanvasElement, viewRef: { current: View | null }): Surface {
  const surface: Surface = { ctx: canvas.getContext('2d')!, dpr: 1, dispose: () => observer.disconnect() };
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    surface.dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * surface.dpr);
    canvas.height = Math.round(h * surface.dpr);
    viewRef.current = layout(w, h);
  };
  const observer = new ResizeObserver(resize);
  resize();
  observer.observe(canvas);
  return surface;
}
