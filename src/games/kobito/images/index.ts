// お子さんが紙に描いた絵を切り抜いたもの（scripts/kobito/cut.py）。線も色も、描いたまま
import aka from './aka.webp';
import blueberry from './blueberry.webp';
import carrot from './carrot.webp';
import cloud1 from './cloud1.webp';
import cloud2 from './cloud2.webp';
import heart from './heart.webp';
import hime from './hime.webp';
import ichigo from './ichigo.webp';
import kiiro from './kiiro.webp';
import kinoko from './kinoko.webp';
import murasaki from './murasaki.webp';
import pink from './pink.webp';

export const IMAGES = { aka, blueberry, carrot, cloud1, cloud2, heart, hime, ichigo, kiiro, kinoko, murasaki, pink };
export type ImageName = keyof typeof IMAGES;
