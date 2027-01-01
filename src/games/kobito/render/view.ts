// 遊ぶ場所（高さ 700、横は少なくとも 620）を画面に合わせる。縦長の画面で余った高さは、空と地面に分ける
const FIELD_H = 700;
const MIN_W = 620;
const MAX_DPR = 2;

export interface View {
  scale: number;
  width: number;   // 画面の横幅（遊ぶ場所の単位）
  height: number;
  bottom: number;  // 画面の下の端の y（上が正）
  playerX: number; // こびとを置く、左からの距離
}

export function layout(width: number, height: number): View {
  const scale = Math.min(height / FIELD_H, width / MIN_W);
  const w = width / scale;
  const h = height / scale;
  return { scale, width: w, height: h, bottom: -(h - FIELD_H) * 0.4, playerX: w * (w > h ? 0.38 : 0.3) };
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
