import { useCallback, useEffect, useRef, useState } from 'react';
import { useTapGuard } from '../../../hooks/useTapGuard';
import { useDragSteer } from '../hooks/useDragSteer';
import { createCourse, createRace, goalY, progressOf, Race, stepRace } from '../logic/race';
import { Direction, steerByKeys } from '../logic/steer';
import { Burst, BURST_SECONDS, render, View } from '../render/render';
import { createSurface } from '../render/surface';
import type { RaceEntry } from './RaceMode';
import { tap } from './tap';

interface Props {
  entries: [RaceEntry, RaceEntry];
  world: number;
  onAgain: () => void;
  onSetup: () => void;
  onExit: () => void;
}

const COUNT_SECONDS = 3;
const GO_SECONDS = 0.8;
const DEBUG = new URLSearchParams(window.location.search).has('yokedebug');

// [左の人, 右の人]
const KEYS: Record<string, Direction>[] = [
  { KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] },
  { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] },
];

interface Hud {
  count: string; // 3・2・1・ゴー！（走っている間は空）
  progress: [number, number]; // %
  finish: [number | null, number | null];
  winner: Race['winner'];
}

const seconds = (value: number) => `${value.toFixed(1)}びょう`;

export function RaceScreen({ entries, world, onAgain, onSetup, onExit }: Props) {
  const [race] = useState(() => createRace(createCourse(world, Math.random), [entries[0].level, entries[1].level]));
  const leftCanvas = useRef<HTMLCanvasElement>(null);
  const rightCanvas = useRef<HTMLCanvasElement>(null);
  const leftView = useRef<View | null>(null);
  const rightView = useRef<View | null>(null);
  const runningRef = useRef(false);
  const pausedRef = useRef(false);
  const [paused, setPausedState] = useState(false);
  const setPaused = useCallback((value: boolean) => {
    pausedRef.current = value;
    setPausedState(value);
  }, []);
  const [hud, setHud] = useState<Hud>({ count: '3', progress: [0, 0], finish: [null, null], winner: null });
  const [left, right] = [entries[0].avatar, entries[1].avatar];

  useEffect(() => {
    const surfaces = [createSurface(leftCanvas.current!, leftView), createSurface(rightCanvas.current!, rightView)];
    const views = [leftView, rightView];
    const avatars = [left, right];
    const held = new Set<string>();
    const bursts: [Burst[], Burst[]] = [[], []];
    let sinceStart = -COUNT_SECONDS;
    let time = 0;
    let last = performance.now();
    let frame = 0;
    let shown = '';

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!pausedRef.current) {
        time += dt;
        sinceStart += dt;
        runningRef.current = sinceStart >= 0;
        const events = runningRef.current ? stepRace(race, dt) : [[], []];
        race.racers.forEach(({ s }, i) => {
          bursts[i] = bursts[i].map(b => ({ ...b, age: b.age + dt })).filter(b => b.age < BURST_SECONDS);
          if ((events[i] as string[]).includes('hit')) bursts[i].push({ ...s.impact, age: 0 });
          if (runningRef.current) steerByKeys(s, [...held].flatMap(code => (KEYS[i][code] ? [KEYS[i][code]] : [])));
        });
        const next: Hud = {
          count: sinceStart < 0 ? String(Math.ceil(-sinceStart)) : sinceStart < GO_SECONDS ? 'ゴー！' : '',
          progress: [Math.floor(progressOf(race, 0) * 100), Math.floor(progressOf(race, 1) * 100)],
          finish: [race.racers[0].finish, race.racers[1].finish],
          winner: race.winner,
        };
        const key = JSON.stringify(next);
        if (key !== shown) {
          shown = key;
          setHud(next);
        }
      }
      surfaces.forEach((surface, i) => {
        const view = views[i].current;
        const { s, stun } = race.racers[i];
        if (view) render(surface.ctx, view, surface.dpr, s, avatars[i], time, bursts[i], { goalY: goalY(race, i), stunned: stun > 0 });
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const onKey = (e: KeyboardEvent) => {
      const side = KEYS.findIndex(keys => keys[e.code]);
      if (side < 0) return;
      e.preventDefault();
      if (e.type === 'keydown') held.add(e.code);
      else {
        held.delete(e.code);
        const { s } = race.racers[side];
        s.target = { ...s.player };
      }
    };
    const onHide = () => {
      if (!document.hidden) return;
      held.clear();
      if (race.racers.some(r => r.finish === null)) setPaused(true);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    document.addEventListener('visibilitychange', onHide);
    if (DEBUG) (window as unknown as { __yokeRace?: Race }).__yokeRace = race;
    return () => {
      cancelAnimationFrame(frame);
      surfaces.forEach(surface => surface.dispose());
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [race, left, right, setPaused]);

  const canSteer = () => runningRef.current && !pausedRef.current;
  const leftDrag = useDragSteer(leftView, () => race.racers[0].s, canSteer);
  const rightDrag = useDragSteer(rightView, () => race.racers[1].s, canSteer);

  const over = hud.finish[0] !== null && hud.finish[1] !== null;
  const ready = useTapGuard(undefined, `${paused}${over}`);
  const isWinner = (i: number) => hud.winner === i || hud.winner === 'draw';

  const lane = (i: 0 | 1) => (
    <section className="yoke-lane" aria-label={i === 0 ? 'ひだり' : 'みぎ'}>
      <canvas ref={i === 0 ? leftCanvas : rightCanvas} className="yoke-lane-canvas" {...(i === 0 ? leftDrag : rightDrag)} />
      <div className="yoke-lane-hud">
        <span>{entries[i].avatar}</span>
        <div className="yoke-lane-bar" role="progressbar" aria-label="ゴールまで" aria-valuenow={hud.progress[i]}>
          <div style={{ width: `${hud.progress[i]}%` }} />
        </div>
        <span>🏁</span>
      </div>
      {hud.finish[i] !== null && (
        <div className="yoke-lane-goal">
          {isWinner(i) ? '🏆 かち！' : 'ゴール！'}
          <small>{seconds(hud.finish[i]!)}</small>
        </div>
      )}
    </section>
  );

  return (
    <div className="yoke-screen yoke-race">
      {lane(0)}
      {lane(1)}
      {hud.count && <div className="yoke-count" key={hud.count} aria-live="assertive">{hud.count}</div>}
      <button className="yoke-chip yoke-race-pause" {...tap(!over && !paused, () => setPaused(true))} aria-label="いちじていし">⏸</button>

      {paused && !over && (
        <div className="yoke-overlay" role="dialog" aria-label="いちじていし">
          <div className="yoke-card">
            <h2>⏸ ひとやすみ</h2>
            <button className="yoke-main" {...tap(ready, () => setPaused(false))}>▶ つづける</button>
            <button className="yoke-sub" {...tap(ready, onExit)}>おわる</button>
          </div>
        </div>
      )}
      {over && (
        <div className="yoke-overlay" role="dialog" aria-label="けっか">
          <div className="yoke-card">
            <h2>{hud.winner === 'draw' ? '🤝 ひきわけ！' : `🏆 ${entries[hud.winner as 0 | 1].avatar} の かち！`}</h2>
            <div className="yoke-race-result">
              {[0, 1].map(i => (
                <div key={i} className={isWinner(i) ? 'is-winner' : ''}>
                  <span className="yoke-gift">{entries[i].avatar}</span>
                  <strong>{seconds(hud.finish[i]!)}</strong>
                </div>
              ))}
            </div>
            <button className="yoke-main" {...tap(ready, onAgain)}>🔁 もういちど</button>
            <button className="yoke-sub" {...tap(ready, onSetup)}>えらびなおす</button>
            <button className="yoke-sub" {...tap(ready, onExit)}>おわる</button>
          </div>
        </div>
      )}
    </div>
  );
}
