import { useCallback, useEffect, useRef, useState } from 'react';
import { useTapGuard } from '../../../hooks/useTapGuard';
import { playClearConfetti } from '../../../utils/confetti';
import { CAMPS, campHeight, MOUNTAINS } from '../logic/config';
import { canGrab, createGame, step, tap } from '../logic/engine';
import { followCamera, render } from '../render/render';
import { createSurface } from '../render/view';
import { GameEvent, GameState, Side } from '../types';

interface Props {
  mountain: number;
  camp: number;
  age: number;
  avatar: string;
  onEvent: (event: GameEvent, state: GameState) => void; // ⛺・頂上に着いた（保存する）
  onNext: (() => void) | null;                           // 次の山へ（最後の山なら null）
  onAgain: () => void;
  onBack: () => void;
}

// 重ねて出すものの表示に使う値。変わったときだけ state に入れる
interface Hud {
  height: number;
  camp: number;
  combo: number;
  next: Side;
  hot: boolean;      // いま押せばつかめる
  learning: boolean; // 押しかたの案内を出す
  finished: boolean; // 頂上の結果を出す
}

const RESULT_AFTER = 1.6; // 頂上に着いてから、結果を重ねるまで（旗が立つのを見せる）
const HINT_GRABS = 4;

const hudOf = (s: GameState): Hud => ({
  height: s.hold.height,
  camp: s.camp,
  combo: s.combo,
  next: -s.hold.side as Side,
  hot: canGrab(s),
  learning: s.mode !== 'summit' && s.mountain === 0 && s.camp === 0 && s.grabs < HINT_GRABS,
  finished: s.mode === 'summit' && s.t >= RESULT_AFTER,
});
const sameHud = (a: Hud, b: Hud) => (Object.keys(a) as (keyof Hud)[]).every(k => a[k] === b[k]);

const DEBUG = new URLSearchParams(window.location.search).has('yamadebug');
const KEYS: Record<string, Side> = { ArrowLeft: -1, ArrowRight: 1 };

export function YamaGameScreen({ mountain, camp, age, avatar, onEvent, onNext, onAgain, onBack }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<GameState | null>(null);
  if (!gameRef.current) gameRef.current = createGame(mountain, camp, age);

  const [hud, setHud] = useState<Hud>(() => hudOf(gameRef.current!));
  const [paused, setPausedState] = useState(false);
  const pausedRef = useRef(false);
  const setPaused = useCallback((value: boolean) => {
    pausedRef.current = value;
    setPausedState(value);
  }, []);

  const press = useCallback((side: Side) => {
    if (!pausedRef.current) tap(gameRef.current!, side);
  }, []);

  // 毎フレーム: 進める → 描く
  useEffect(() => {
    const s = gameRef.current!;
    const surface = createSurface(canvasRef.current!);
    let frame = 0;
    let last = performance.now();
    let time = 0;
    let camera: number | null = null;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!pausedRef.current) {
        time += dt;
        for (const event of step(s, dt)) {
          onEvent(event, s);
          if (event === 'summit') playClearConfetti();
        }
        setHud(prev => {
          const next = hudOf(s);
          return sameHud(prev, next) ? prev : next;
        });
      }
      camera = followCamera(camera, s, pausedRef.current ? 0 : dt);
      render(surface, s, avatar, camera, time);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const onKey = (e: KeyboardEvent) => {
      if (!KEYS[e.key]) return;
      e.preventDefault();
      if (!e.repeat) press(KEYS[e.key]);
    };
    // 裏に回ったら止める（戻ったとき、いきなり始まらないように）
    const onHide = () => {
      if (document.hidden && s.mode !== 'summit') setPaused(true);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onHide);
    if (DEBUG) (window as unknown as { __yamaDebug?: GameState }).__yamaDebug = s;
    return () => {
      cancelAnimationFrame(frame);
      surface.dispose();
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [avatar, onEvent, press, setPaused]);

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    press(e.clientX < r.left + r.width / 2 ? -1 : 1);
  };

  const ready = useTapGuard(undefined, `${paused}${hud.finished}`);
  const { name, emoji, goal } = MOUNTAINS[mountain];

  return (
    <div className="yama-screen">
      <canvas ref={canvasRef} className="yama-canvas" onPointerDown={handleDown} />
      <div className="yama-hud">
        <span className="yama-chip">{emoji} {hud.height}m</span>
        <div className="yama-bar" aria-label={`${goal}メートルの うち ${hud.height}メートル`}>
          <div style={{ width: `${(hud.height / goal) * 100}%` }} />
          {Array.from({ length: CAMPS }, (_, i) => (
            <span key={i} className={hud.camp > i ? 'is-reached' : ''} style={{ left: `${(campHeight(mountain, i + 1) / goal) * 100}%` }}>⛺</span>
          ))}
          <span className={hud.height >= goal ? 'is-reached' : ''} style={{ left: '100%' }}>🚩</span>
        </div>
        <button className="yama-chip" disabled={paused || hud.height >= goal} onClick={() => setPaused(true)} aria-label="いちじていし">⏸</button>
      </div>
      {hud.combo >= 2 && <div className="yama-combo" key={hud.combo}>🔥 {hud.combo} れんぞく</div>}
      {hud.camp > camp && hud.height < goal && <div className="yama-banner" key={hud.camp}>⛺ きゅうけい！<small>ここまで セーブしたよ</small></div>}
      {hud.learning && <div className="yama-hint">まるい せんが いわに かさなったら、<br />ひかった ほうを タップ！</div>}

      {hud.height < goal && ([-1, 1] as Side[]).map(side => (
        <div
          key={side}
          className={`yama-pad ${side < 0 ? 'is-left' : 'is-right'}${hud.next === side ? ' is-next' : ''}${hud.next === side && hud.hot ? ' is-hot' : ''}`}
          aria-hidden="true"
        >
          ✋<small>{side < 0 ? 'ひだり' : 'みぎ'}</small>
        </div>
      ))}

      {paused && (
        <div className="yama-overlay" role="dialog" aria-label="いちじていし">
          <div className="yama-card">
            <h2>⏸ ひとやすみ</h2>
            <button className="yama-main" disabled={!ready} onClick={() => setPaused(false)}>▶ つづける</button>
            <button className="yama-sub" disabled={!ready} onClick={onBack}>おわる</button>
            <p className="yama-note">{hud.camp > 0 ? 'おわると、つぎは さいごの ⛺ から だよ' : 'まだ ⛺ に ついていないので、つぎは ふもとから だよ'}</p>
          </div>
        </div>
      )}
      {hud.finished && (
        <div className="yama-overlay is-low" role="dialog" aria-label="ちょうじょう">
          <div className="yama-card">
            <h2>🚩 ちょうじょうに ついたよ！</h2>
            <p>{emoji} {name} {goal}m を のぼりきったね。おめでとう！</p>
            {onNext && <button className="yama-main" disabled={!ready} onClick={onNext}>▶ つぎの やまへ</button>}
            <button className={onNext ? 'yama-sub' : 'yama-main'} disabled={!ready} onClick={onAgain}>🔁 もういちど</button>
            <button className="yama-sub" disabled={!ready} onClick={onBack}>やまを えらぶ</button>
          </div>
        </div>
      )}
    </div>
  );
}
