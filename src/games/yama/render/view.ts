// 遊ぶ場所（600×800）を画面のどこに、どの大きさで置くか。余った上下左右には、山や空の続きを描く
export const FIELD_W = 600;
export const FIELD_H = 800;
const MAX_DPR = 2;

export interface View {
  scale: number;
  offsetX: number;
  offsetY: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function layout(width: number, height: number): View {
  const scale = Math.min(width / FIELD_W, height / FIELD_H);
  const left = (width / scale - FIELD_W) / 2;
  const top = (height / scale - FIELD_H) / 2;
  return {
    scale, offsetX: left * scale, offsetY: top * scale,
    x0: -left, y0: -top, x1: FIELD_W + left, y1: FIELD_H + top,
  };
}

export interface Surface {
  ctx: CanvasRenderingContext2D;
  dpr: number;
  view: View | null;
  dispose: () => void;
}

// canvas の大きさを画面に合わせ続ける（回転しても、同じ canvas を使い回す）
export function createSurface(canvas: HTMLCanvasElement): Surface {
  const surface: Surface = { ctx: canvas.getContext('2d')!, dpr: 1, view: null, dispose: () => observer.disconnect() };
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    surface.dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * surface.dpr);
    canvas.height = Math.round(h * surface.dpr);
    surface.view = layout(w, h);
  };
  const observer = new ResizeObserver(resize);
  resize();
  observer.observe(canvas);
  return surface;
}
