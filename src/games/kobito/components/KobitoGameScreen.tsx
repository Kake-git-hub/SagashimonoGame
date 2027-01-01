import { useCallback, useEffect, useRef, useState } from 'react';
import { useTapGuard } from '../../../hooks/useTapGuard';
import { playClearConfetti } from '../../../utils/confetti';
import { IMAGES } from '../images';
import { COURSES, ITEM_KINDS, ITEM_NAMES } from '../logic/config';
import { countItems, createGame, jump, step } from '../logic/engine';
import { render } from '../render/render';
import { loadSprites } from '../render/sprites';
import { createSurface } from '../render/view';
import { CourseId, GameEvent, GameState, ItemKind, KobitoId } from '../types';
import { HappyouWindow } from './HappyouWindow';

interface Props {
  course: CourseId;
  kobito: KobitoId;
  age: number;
  onEvent: (event: GameEvent, state: GameState) => void; // 取った・ゴールした（保存する）
  onAgain: () => void;
  onBack: () => void;
}

const RESULT_AFTER = 1.5; // ゴールしてから、はっぴょうを重ねるまで
const DEBUG = new URLSearchParams(window.location.search).has('kobitodebug');
const KEYS = [' ', 'ArrowUp'];

export function KobitoGameScreen({ course, kobito, age, onEvent, onAgain, onBack }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<GameState | null>(null);
  if (!gameRef.current) gameRef.current = createGame(course, age);

  const [got, setGot] = useState<ItemKind[]>([]);
  const [percent, setPercent] = useState(0); // 進みぐあい（変わったときだけ描き直す）
  const [jumped, setJumped] = useState(false);
  const [finished, setFinished] = useState(false);
  const [paused, setPausedState] = useState(false);
  const pausedRef = useRef(false);
  const setPaused = useCallback((value: boolean) => {
    pausedRef.current = value;
    setPausedState(value);
  }, []);

  const press = useCallback(() => {
    if (!pausedRef.current && jump(gameRef.current!)) setJumped(true);
  }, []);

  // 毎フレーム: 進める → 描く
  useEffect(() => {
    const s = gameRef.current!;
    const surface = createSurface(canvasRef.current!);
    const sprites = loadSprites();
    let frame = 0;
    let last = performance.now();
    let time = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!pausedRef.current) {
        time += dt;
        for (const event of step(s, dt)) {
          onEvent(event, s);
          setGot([...s.got]);
          if (event.type === 'goal') playClearConfetti();
        }
        setPercent(Math.floor((s.x / s.length) * 100));
        if (s.mode === 'goal' && s.t >= RESULT_AFTER) setFinished(true);
      }
      render(surface, s, kobito, sprites, time);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const onKey = (e: KeyboardEvent) => {
      // ボタンを選んでいるときのスペースは、ボタンを押す操作
      if (!KEYS.includes(e.key) || e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (!e.repeat) press();
    };
    // 裏に回ったら止める（戻ったとき、いきなり始まらないように）
    const onHide = () => {
      if (document.hidden && s.mode === 'run') setPaused(true);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onHide);
    if (DEBUG) (window as unknown as { __kobitoDebug?: GameState }).__kobitoDebug = s;
    return () => {
      cancelAnimationFrame(frame);
      surface.dispose();
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [kobito, onEvent, press, setPaused]);

  const ready = useTapGuard(undefined, `${paused}${finished}`);
  const { name, emoji } = COURSES.find(c => c.id === course)!;
  const counts = countItems(got);

  return (
    <div className="kobito-screen">
      <canvas ref={canvasRef} className="kobito-canvas" onPointerDown={press} />
      <div className="kobito-hud">
        <span className="kobito-chip">{emoji} {name}</span>
        <div className="kobito-bar" aria-label={`ゴールまで ${100 - percent}パーセント`}>
          <div style={{ width: `${percent}%` }} />
          <img src={IMAGES[kobito]} alt="" style={{ left: `${percent}%` }} />
        </div>
        <button className="kobito-chip" disabled={paused || percent >= 100} onClick={() => setPaused(true)} aria-label="いちじていし">⏸</button>
      </div>
      {!finished && <HappyouWindow got={got} />}
      {!finished && got.length === 0 && percent < 15 && (
        <div className="kobito-hint">{jumped ? <>くうちゅうで もういちど タップすると、<br />もっと たかく とべるよ！</> : <>がめんを タップして ジャンプ！<br />おいしいものを とろう</>}</div>
      )}

      {paused && (
        <div className="kobito-overlay" role="dialog" aria-label="いちじていし">
          <div className="kobito-card">
            <h2>⏸ ひとやすみ</h2>
            <button className="kobito-main" disabled={!ready} onClick={() => setPaused(false)}>▶ つづける</button>
            <button className="kobito-sub" disabled={!ready} onClick={onBack}>おわる</button>
          </div>
        </div>
      )}
      {finished && (
        <div className="kobito-overlay" role="dialog" aria-label="はっぴょう">
          <div className="kobito-card is-result">
            <h2>📣 はっぴょう！</h2>
            <div className="kobito-result-row">
              <img className="kobito-result-who" src={IMAGES[kobito]} alt="" />
              <p>{got.length > 0 ? <>ぜんぶで <b>{got.length}</b>こ！<br />とれたね、おめでとう！</> : <>ゴールまで はしりきったね！<br />つぎは タップで とってみよう</>}</p>
              <img className="kobito-result-who" src={IMAGES.hime} alt="" />
            </div>
            {ITEM_KINDS.filter(kind => counts[kind] > 0).map(kind => (
              <div key={kind} className="kobito-result-line" aria-label={`${ITEM_NAMES[kind]} ${counts[kind]}こ`}>
                <div>{Array.from({ length: counts[kind] }, (_, i) => <img key={i} src={IMAGES[kind]} alt="" style={{ animationDelay: `${i * 0.06}s` }} />)}</div>
                <b>{counts[kind]}</b>
              </div>
            ))}
            <button className="kobito-main" disabled={!ready} onClick={onAgain}>🔁 もういちど</button>
            <button className="kobito-sub" disabled={!ready} onClick={onBack}>こびとと コースを えらぶ</button>
          </div>
        </div>
      )}
    </div>
  );
}
