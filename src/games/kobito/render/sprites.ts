import { ImageName, IMAGES } from '../images';

export type Sprites = Record<ImageName, HTMLImageElement>;

let cache: Sprites | null = null;

// 一度だけ読み込んで使い回す。まだ読み込めていない絵は、描くときに飛ばす
export function loadSprites(): Sprites {
  cache ??= Object.fromEntries(Object.entries(IMAGES).map(([name, src]) => {
    const image = new Image();
    image.src = src;
    return [name, image];
  })) as Sprites;
  return cache;
}

// 足もとの真ん中を原点にして、高さ height で描く
export function drawSprite(ctx: CanvasRenderingContext2D, image: HTMLImageElement, height: number): void {
  if (!image.complete || !image.naturalHeight) return;
  const width = (height * image.naturalWidth) / image.naturalHeight;
  ctx.drawImage(image, -width / 2, -height, width, height);
}
