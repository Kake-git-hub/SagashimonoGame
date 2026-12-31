import { describe, expect, it } from 'vitest';
import { makeProblem, problemText } from './math';

let a = 7;
const rng = () => { a = (a * 48271) % 2147483647; return a / 2147483647; };
const many = (level: number) => Array.from({ length: 1500 }, () => makeProblem(level, rng));
const OPS = { count: (x: number) => x, '+': (x: number, y: number) => x + y, '-': (x: number, y: number) => x - y, '×': (x: number, y: number) => x * y, '÷': (x: number, y: number) => x / y };
const digits = (n: number) => String(n).length;

describe('計算の問題', () => {
  it.each([1, 2, 3, 4, 5])('レベル %i: 答えが正しく、3 つの数字は全部ちがう 1 以上の整数', level => {
    for (const p of many(level)) {
      expect(p.answer).toBe(OPS[p.op](p.a, p.b));
      expect(p.choices[0]).toBe(p.answer);
      expect(new Set(p.choices).size).toBe(3);
      for (const n of p.choices) expect(Number.isInteger(n) && n > 0).toBe(true);
    }
  });
  it('レベルごとの範囲', () => {
    expect(many(1).every(p => p.op === 'count' && p.a <= 5)).toBe(true);
    expect(many(2).every(p => '+-'.includes(p.op) && Math.max(p.a, p.answer) <= 10)).toBe(true);
    expect(new Set(many(3).map(p => p.op))).toEqual(new Set(['+', '-', '×']));
    expect(many(3).every(p => p.answer <= 100 && (p.op !== '×' || (p.a < 10 && p.b < 10)))).toBe(true);
    expect(many(4).every(p => digits(p.a) === 2 && digits(p.b) === 1 && '×÷'.includes(p.op))).toBe(true);
    expect(many(5).every(p => (p.op === '×' ? digits(p.a) === 2 && digits(p.b) === 2 : digits(p.a) === 3 && digits(p.b) === 1))).toBe(true);
    for (const level of [4, 5]) expect(new Set(many(level).map(p => p.op)).size).toBe(2);
  });
  it('短い形', () => {
    const p = { a: 24, b: 3, answer: 72, choices: [], emoji: '🍎' };
    expect(problemText({ ...p, op: '×' })).toBe('24 × 3 ＝ ？');
    expect(problemText({ ...p, op: 'count', a: 2 })).toBe('🍎🍎 いくつ？');
  });
});
