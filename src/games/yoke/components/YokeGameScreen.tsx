import { useCallback, useEffect, useRef, useState } from 'react';
import { useTapGuard } from '../../../hooks/useTapGuard';
import { ITEMS, itemInfo, worldOf } from '../logic/config';
import { activate, createGame, leaveRest, retry, step, toProgress } from '../logic/engine';
import { canExchange, Wallet } from '../logic/items';
import { Burst, BURST_SECONDS, layout, render, View } from '../render/render';
import { Bag, GameMode, GameState, ItemId, YokeProgress } from '../types';
import { ItemPicker } from './ItemPicker';

interface Props {
  progress: YokeProgress;
  age: number;
  avatar: string;
  onSave: (progress: YokeProgress) => void;
  onBack: () => void;
}

// 重ねて出すもの（HUD・休憩など）の表示に使う値。変わったときだけ state に入れる
interface Hud {
  mode: GameMode;
  stars: number;
  stage: number;
  saveStage: number;
  item: ItemId | null;
  bag: Bag;
  busy: boolean;     // 弾が飛んでいる・たてを構えている / 休ませている
  guarding: boolean;
  ghost: number;     // とうめいの残り（秒）
}

const hudOf = (s: GameState): Hud => ({
  mode: s.mode,
  stars: s.stars,
  stage: s.stage,
  saveStage: s.saveStage,
  item: s.item,
  bag: s.bag,
  busy: s.shot !== null || s.guardLeft > 0 || s.guardWait > 0,
  guarding: s.guardLeft > 0,
  ghost: Math.ceil(s.ghostLeft),
});
const sameHud = (a: Hud, b: Hud) => (Object.keys(a) as (keyof Hud)[]).every(k => a[k] === b[k]);

const DRAG_GAIN = 1.4; // 指を少し動かすだけで届くように
const MAX_DPR = 2;
const DEBUG = new URLSearchParams(window.location.search).has('yokedebug');

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};

// 1 本目の指で画面をさわったまま、別の指でボタンを押したとき、iOS は click を出さないことがあるので、指を離したところで受ける
const tap = (enabled: boolean, action: () => void) => ({
  disabled: !enabled,
  onClick: action,
  onPointerUp: (e: React.PointerEvent) => { if (enabled && !e.isPrimary) action(); },
});

export function YokeGameScreen({ progress, age, avatar, onSave, onBack }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<View | null>(null);
  const gameRef = useRef<GameState | null>(null);
  if (!gameRef.current) gameRef.current = createGame({ progress, age });
  const game = gameRef.current;

  const [hud, setHud] = useState<Hud>(() => hudOf(game));
  const [paused, setPausedState] = useState(false);
  const pausedRef = useRef(false);
  const setPaused = useCallback((value: boolean) => {
    pausedRef.current = value;
    setPausedState(value);
  }, []);
  const refresh = useCallback(() => {
    setHud(prev => {
      const next = hudOf(gameRef.current!);
      return sameHud(prev, next) ? prev : next;
    });
  }, []);

  // 持っているアイテムを使う（右下のボタン・スペースキー）
  const handleActivate = useCallback(() => {
    const s = gameRef.current!;
    if (activate(s) && s.ghostLeft > 0) onSave(toProgress(s));
    refresh();
  }, [onSave, refresh]);

  // 毎フレーム: 進める → 描く
  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const s = gameRef.current!;
    const keys = new Set<string>();
    let bursts: Burst[] = [];
    let dpr = 1;
    let frame = 0;
    let last = performance.now();
    let time = 0;

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w || !h) return;
      dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      viewRef.current = layout(w, h);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!pausedRef.current) {
        time += dt;
        for (const key of keys) {
          s.target.x = s.player.x + KEYS[key][0] * 60 + (s.target.x - s.player.x) * (KEYS[key][0] === 0 ? 1 : 0);
          s.target.y = s.player.y + KEYS[key][1] * 60 + (s.target.y - s.player.y) * (KEYS[key][1] === 0 ? 1 : 0);
        }
        bursts = bursts.map(b => ({ ...b, age: b.age + dt })).filter(b => b.age < BURST_SECONDS);
        const events = step(s, dt, Math.random);
        if (events.some(e => e === 'hit' || e === 'break' || e === 'guard')) bursts.push({ ...s.impact, age: 0 });
        if (events.some(e => e === 'star' || e === 'rest' || e === 'break')) onSave(toProgress(s));
        refresh();
      }
      if (viewRef.current) render(ctx, viewRef.current, dpr, s, avatar, time, bursts);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const onKey = (e: KeyboardEvent) => {
      // 遊んでいる間のスペースはアイテム。それ以外（休憩など）では、選んでいるボタンを押すいつもの動きのまま
      if (e.code === 'Space' && s.mode === 'run' && !pausedRef.current) {
        e.preventDefault();
        if (e.type === 'keydown' && !e.repeat) handleActivate();
        return;
      }
      if (!KEYS[e.key]) return;
      e.preventDefault();
      if (e.type === 'keydown') keys.add(e.key);
      else {
        keys.delete(e.key);
        s.target = { ...s.player };
      }
    };
    // 裏に回ったら止める（戻ったとき、いきなり始まらないように）
    const onHide = () => {
      if (!document.hidden) return;
      keys.clear();
      if (s.mode === 'run') setPaused(true);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    document.addEventListener('visibilitychange', onHide);
    if (DEBUG) (window as unknown as { __yokeDebug?: GameState }).__yokeDebug = s;
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [avatar, handleActivate, onSave, refresh, setPaused]);

  // なぞった分だけ動く。使うのは最初にふれた指だけ
  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // isPrimary なら、ほかの指はもう無い（前の指を離した知らせが届かなかったときも、ここで持ち直す）
    if (dragRef.current && !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    game.target = { ...game.player };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const view = viewRef.current;
    if (!drag || drag.id !== e.pointerId || !view) return;
    if (game.mode === 'run' && !pausedRef.current) {
      game.target.x += ((e.clientX - drag.x) / view.scale) * DRAG_GAIN;
      game.target.y += ((e.clientY - drag.y) / view.scale) * DRAG_GAIN;
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
  };
  const onPointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.id === e.pointerId) dragRef.current = null;
  };

  const act = (action: (s: GameState) => void) => () => {
    action(game);
    refresh();
  };
  const handleWallet = (wallet: Wallet) => {
    Object.assign(game, wallet);
    onSave(toProgress(game));
    refresh();
  };

  const overlayKey = paused ? 'pause' : hud.mode;
  const ready = useTapGuard(undefined, overlayKey);
  const world = worldOf(hud.stage);
  const saved = worldOf(hud.saveStage);
  // ちょうど交換できる数になったら知らせる
  const reached = ITEMS.find(i => i.stars === hud.stars && canExchange(hud, i.id));

  return (
    <div className="yoke-screen">
      <canvas
        ref={canvasRef}
        className="yoke-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onLostPointerCapture={onPointerEnd}
      />
      <div className="yoke-hud">
        <span className="yoke-chip" aria-label={`ほし ${hud.stars}こ`}>⭐ {hud.stars}</span>
        <span className="yoke-chip" key={hud.stage}>{world.emoji} {world.name}</span>
        {hud.ghost > 0 && <span className="yoke-chip" aria-label="とうめい">👻 {hud.ghost}</span>}
        <button className="yoke-chip" {...tap(hud.mode === 'run' && !paused, () => setPaused(true))} aria-label="いちじていし">⏸</button>
      </div>
      {hud.mode === 'run' && <div className="yoke-banner" key={hud.stage}>つぎは {world.name}！{reached && <small>{reached.emoji} きゅうけいで こうかん できるよ</small>}</div>}

      {hud.item === 'shoes' && <div className="yoke-power" aria-label="はやいくつ">👟<small>はやい</small></div>}
      {hud.item && hud.item !== 'shoes' && (
        <button
          className={`yoke-power${hud.guarding ? ' is-on' : ''}`}
          disabled={hud.busy || (hud.item === 'ghost' && hud.ghost > 0) || hud.mode !== 'run' || paused}
          onPointerDown={handleActivate}
          aria-label={`${itemInfo(hud.item).name}を つかう`}
        >
          {itemInfo(hud.item).emoji}
          <small>{hud.item === 'gun' ? `あと ${hud.bag.gun}` : hud.item === 'shield' ? 'ガード' : 'とうめい'}</small>
          <small className="yoke-key">スペース</small>
        </button>
      )}

      {paused && (
        <div className="yoke-overlay" role="dialog" aria-label="いちじていし">
          <div className="yoke-card">
            <h2>⏸ ひとやすみ</h2>
            <button className="yoke-main" {...tap(ready, () => setPaused(false))}>▶ つづける</button>
            <button className="yoke-sub" {...tap(ready, onBack)}>おわる</button>
            <p className="yoke-note">おわると、つぎは さいごの きゅうけいから だよ</p>
          </div>
        </div>
      )}
      {!paused && hud.mode === 'rest' && (
        <div className="yoke-overlay" role="dialog" aria-label="きゅうけい">
          <div className="yoke-card">
            <h2>⛺ きゅうけい</h2>
            <p>ここまで セーブしたよ！ つぎは {world.emoji} {world.name}</p>
            <ItemPicker wallet={hud} disabled={!ready} onChange={handleWallet} />
            <button className="yoke-main" {...tap(ready, act(leaveRest))}>▶ すすむ</button>
            <button className="yoke-sub" {...tap(ready, onBack)}>おわる</button>
          </div>
        </div>
      )}
      {!paused && hud.mode === 'hit' && (
        <div className="yoke-overlay" role="dialog" aria-label="ぶつかった">
          <div className="yoke-card">
            <h2>💥 あれれ！</h2>
            <p>{hud.saveStage === 0 ? 'さいしょから もういちど' : `${saved.emoji} ${saved.name}の まえの きゅうけいから もういちど`}</p>
            <button className="yoke-main" {...tap(ready, act(retry))}>🔁 もういちど</button>
            <button className="yoke-sub" {...tap(ready, onBack)}>おわる</button>
          </div>
        </div>
      )}
    </div>
  );
}
