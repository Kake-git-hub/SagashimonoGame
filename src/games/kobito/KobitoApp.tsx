import { useCallback, useState } from 'react';
import { useTapGuard } from '../../hooks/useTapGuard';
import { getCurrentProfile } from '../../services/profileService';
import { KobitoGameScreen } from './components/KobitoGameScreen';
import { IMAGES } from './images';
import { COURSES, ITEM_KINDS, ITEM_NAMES, KOBITOS } from './logic/config';
import { getKobitoProgress, saveKobitoProgress } from './services/kobitoStorageService';
import { CourseId, GameEvent, GameState, KobitoId, KobitoProgress } from './types';
import './kobito.css';

interface Props {
  onExit: () => void; // ホーム画面へ戻る
}

/**
 * こびとげーむ本体
 * はじめの画面（こびととコースを選ぶ）と、走る画面を切り替える
 */
export default function KobitoApp({ onExit }: Props) {
  const [progress, setProgress] = useState<KobitoProgress>(getKobitoProgress);
  const [run, setRun] = useState<{ course: CourseId; id: number } | null>(null); // id: 同じコースでも画面を作り直す
  const ready = useTapGuard(undefined, run === null);

  const update = useCallback((change: (p: KobitoProgress) => KobitoProgress) => {
    const next = change(getKobitoProgress());
    saveKobitoProgress(next);
    setProgress(next);
  }, []);

  const handleEvent = useCallback((event: GameEvent, s: GameState) => update(p => (
    event.type === 'get'
      ? { ...p, total: { ...p.total, [event.item.kind]: p.total[event.item.kind] + 1 } }
      : { ...p, best: { ...p.best, [s.course]: Math.max(p.best[s.course], s.got.length) } }
  )), [update]);

  const choose = (kobito: KobitoId) => update(p => ({ ...p, kobito }));
  const start = (course: CourseId) => setRun(prev => ({ course, id: (prev?.id ?? 0) + 1 }));

  if (run) {
    return (
      <KobitoGameScreen
        key={run.id}
        course={run.course}
        kobito={progress.kobito}
        age={getCurrentProfile()?.age ?? 6}
        onEvent={handleEvent}
        onAgain={() => start(run.course)}
        onBack={() => setRun(null)}
      />
    );
  }

  return (
    <div className="kobito-title">
      <header className="kobito-title-header">
        <button className="kobito-home" onClick={onExit} aria-label="ホームへもどる">←</button>
        <h1>こびとげーむ</h1>
        <span className="kobito-home-space" />
      </header>
      <div className="kobito-title-body">
        <h2>すきな こびとを えらんでね</h2>
        <div className="kobito-choices">
          {KOBITOS.map(({ id, name }) => (
            <button key={id} className={id === progress.kobito ? 'is-chosen' : ''} aria-pressed={id === progress.kobito} aria-label={name} onClick={() => choose(id)}>
              <img src={IMAGES[id]} alt="" />
            </button>
          ))}
        </div>
        <h2>どこへ いく？</h2>
        <div className="kobito-courses">
          {COURSES.map(({ id, name, emoji }) => (
            <button key={id} className={`is-${id}`} disabled={!ready} onClick={() => start(id)} aria-label={`${name}へ いく`}>
              <span>{emoji}</span>{name}
              <small>{progress.best[id] > 0 ? `さいこう ${progress.best[id]}こ` : '▶ いく'}</small>
            </button>
          ))}
        </div>
        <p className="kobito-total">
          これまでに とったもの
          {ITEM_KINDS.map(kind => <span key={kind} aria-label={`${ITEM_NAMES[kind]} ${progress.total[kind]}こ`}><img src={IMAGES[kind]} alt="" />{progress.total[kind]}</span>)}
        </p>
      </div>
    </div>
  );
}
