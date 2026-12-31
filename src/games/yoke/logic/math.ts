/**
 * 計算の問題（ステージごとに 1 問）。レベルは べんきょうクイズと同じ 1〜5（年齢から決まる）
 */
import { pick, randInt, shuffle } from '../../../services/quiz/random';

export type Op = 'count' | '+' | '-' | '×' | '÷';

export interface Problem {
  op: Op;
  a: number;
  b: number;
  answer: number;
  choices: number[]; // 正解 1 つと、まちがえやすい数 2 つ
  emoji: string;     // かぞえるもの（op が count のとき）
}

type Sum = Pick<Problem, 'op' | 'a' | 'b' | 'answer'>;

const COUNT_EMOJI = ['🍎', '🍓', '🐟', '🌷', '🍩'];

function makeSum(level: number, rng: () => number): Sum {
  const first = rng() < 0.5;
  if (level <= 1) {
    const a = randInt(rng, 1, 5);
    return { op: 'count', a, b: 0, answer: a };
  }
  if (level === 2) {
    const total = randInt(rng, 3, 10);
    const b = randInt(rng, 1, total - 1);
    return first ? { op: '+', a: total - b, b, answer: total } : { op: '-', a: total, b, answer: total - b };
  }
  if (level === 3) {
    if (rng() < 1 / 3) {
      const [a, b] = [randInt(rng, 2, 9), randInt(rng, 2, 9)];
      return { op: '×', a, b, answer: a * b };
    }
    const [a, b] = [randInt(rng, 11, 89), randInt(rng, 11, 89)];
    if (first && a + b <= 100) return { op: '+', a, b, answer: a + b };
    const [big, small] = a > b ? [a, b] : [b + 1, a];
    return { op: '-', a: big, b: small, answer: big - small };
  }
  if (level === 4) {
    const b = randInt(rng, 2, 9);
    if (first) {
      const a = randInt(rng, 11, 99);
      return { op: '×', a, b, answer: a * b };
    }
    const answer = randInt(rng, 11, Math.floor(99 / b));
    return { op: '÷', a: answer * b, b, answer };
  }
  if (first) {
    const [a, b] = [randInt(rng, 11, 99), randInt(rng, 11, 99)];
    return { op: '×', a, b, answer: a * b };
  }
  const b = randInt(rng, 2, 9);
  const answer = randInt(rng, Math.ceil(100 / b), Math.floor(999 / b));
  return { op: '÷', a: answer * b, b, answer };
}

// まちがえやすい数: 1 つちがい、くり上がり・くり下がりの忘れ（10 ちがい）、九九の 1 段ちがい
function wrongNumbers({ op, b, answer }: Sum, rng: () => number): number[] {
  const gaps = [1, 2];
  if (answer >= 10) gaps.push(10);
  if (answer >= 1000) gaps.push(100);
  if (op === '×') gaps.push(b);
  const all = [...new Set(gaps.flatMap(g => [answer - g, answer + g]))].filter(n => n > 0);
  // けた数だけで分からないように、同じけた数のものを先に使う
  const sameLength = (n: number) => String(n).length === String(answer).length;
  const mixed = shuffle(rng, all);
  return [...mixed.filter(sameLength), ...mixed.filter(n => !sameLength(n))].slice(0, 2);
}

export function makeProblem(level: number, rng: () => number): Problem {
  const sum = makeSum(level, rng);
  return { ...sum, choices: [sum.answer, ...wrongNumbers(sum, rng)], emoji: pick(rng, COUNT_EMOJI) };
}

// 走っている間、画面の上に出しておく短い形
export function problemText({ op, a, b, emoji }: Problem): string {
  return op === 'count' ? `${emoji.repeat(a)} いくつ？` : `${a} ${op === '-' ? '−' : op === '+' ? '＋' : op} ${b} ＝ ？`;
}
