import { describe, expect, it } from 'vitest';
import { INITIAL, stepOf } from './flow';
import type { HuntFlow } from './flow';

const user = (tickets: number) => ({ userCode: 'ABCD2345', tickets, email: 'a@example.com' });
const at = (patch: Partial<HuntFlow>) => stepOf({ ...INITIAL, loading: false, ...patch });

describe('stepOf', () => {
  it('読みこみ中', () => expect(stepOf(INITIAL)).toBe('loading'));
  it('ログイン前は、ログインの案内。ボタンを押すと、かけ算の関門', () => {
    expect(at({})).toBe('login');
    expect(at({ gate: true })).toBe('gate');
  });
  it('ログインしたら、テーマを選ぶ。つくるを押すと、確かめ', () => {
    expect(at({ user: user(2) })).toBe('choose');
    expect(at({ user: user(2), confirm: true })).toBe('confirm');
  });
  it('チケットが 0 枚なら、チケットの案内（確かめは出さない）', () => {
    expect(at({ user: user(0) })).toBe('no-tickets');
    expect(at({ user: user(0), confirm: true })).toBe('no-tickets');
  });
  it('作りかけがあれば、待つ画面（チケットが 0 枚になっていても）', () => {
    expect(at({ user: user(0), jobId: 'j1' })).toBe('waiting');
  });
  it('できた・できなかった', () => {
    expect(at({ user: user(1), jobId: 'j1', result: { state: 'made', puzzleId: 'custom-hunt-x', name: 'うみ', image: 'data:x' } })).toBe('made');
    expect(at({ user: user(1), jobId: 'j1', result: { state: 'failed' } })).toBe('failed');
  });
  it('サーバーが古い版・読みこめなかった、は、ほかの画面より先に出す', () => {
    expect(at({ user: user(3), blocked: 'old-server' })).toBe('blocked');
    expect(at({ blocked: 'offline' })).toBe('blocked');
    expect(stepOf({ ...INITIAL, blocked: 'unknown' })).toBe('blocked');
  });
});
