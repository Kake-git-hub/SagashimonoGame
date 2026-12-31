import { useCallback, useState } from 'react';
import { useTapGuard } from '../../hooks/useTapGuard';
import { getAppSettings } from '../../services/appSettingsService';
import { getCurrentProfile, getProfiles, quizLevelForAge } from '../../services/profileService';
import { ItemPicker } from './components/ItemPicker';
import { RaceMode } from './components/RaceMode';
import { YokeGameScreen } from './components/YokeGameScreen';
import { levelOf, worldOf } from './logic/config';
import { getYokeProgress, saveYokeProgress } from './services/yokeStorageService';
import { YokeProgress } from './types';
import './yoke.css';

interface Props {
  onExit: () => void; // ホーム画面へ戻る
}

/**
 * よけよけロード本体
 * はじめの画面（つづきから / さいしょから / アイテム選び）と、遊ぶ画面を切り替える
 */
export default function YokeApp({ onExit }: Props) {
  const [progress, setProgress] = useState<YokeProgress>(getYokeProgress);
  const [playing, setPlaying] = useState(false);
  const [racing, setRacing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const ready = useTapGuard(undefined, `${playing}${racing}${confirming}`);
  const profile = getCurrentProfile();
  const age = profile?.age ?? 6;
  const [settings] = useState(getAppSettings);
  const mathLevel = settings.yokeMath ? settings.quizLevelOverride ?? quizLevelForAge(age) : null;

  const save = useCallback((next: YokeProgress) => {
    saveYokeProgress(next);
    setProgress(next);
  }, []);
  const back = useCallback(() => setPlaying(false), []);

  if (playing) {
    return (
      <YokeGameScreen progress={progress} age={age} mathLevel={mathLevel} avatar={profile?.avatar ?? '🐻'} onSave={save} onBack={back} />
    );
  }

  if (racing) {
    return <RaceMode profile={profile} others={getProfiles().filter(p => p.id !== profile?.id)} onExit={() => setRacing(false)} />;
  }

  const restart = () => {
    save({ ...progress, saveStage: 0 });
    setConfirming(false);
    setPlaying(true);
  };
  const next = worldOf(progress.saveStage);

  return (
    <div className="yoke-title">
      <header className="yoke-title-header">
        <button className="yoke-home" onClick={onExit} aria-label="ホームへもどる">←</button>
        <h1>🏃 よけよけロード</h1>
        <span className="yoke-chip" aria-label={`ほし ${progress.stars}こ`}>⭐ {progress.stars}</span>
      </header>
      <div className="yoke-title-body">
        <div className="yoke-card">
          <div className="yoke-gift">{profile?.avatar ?? '🐻'}</div>
          <p>ゆびで なぞって うごくよ。おちてくるものを よけよう！<br />{mathLevel !== null && <>🔢 こたえの すうじを とると、⭐ が もらえるよ<br /></>}⛺ きゅうけいを ふむと、セーブできるよ</p>
          {progress.saveStage > 0 ? (
            <>
              <button className="yoke-main" disabled={!ready} onClick={() => setPlaying(true)}>
                ▶ つづきから（レベル{levelOf(progress.saveStage)} {next.emoji} {next.name}）
              </button>
              <button className="yoke-sub" disabled={!ready} onClick={() => setConfirming(true)}>さいしょから</button>
            </>
          ) : (
            <button className="yoke-main" disabled={!ready} onClick={() => setPlaying(true)}>▶ はじめる</button>
          )}
          <button className="yoke-main yoke-race-button" disabled={!ready} onClick={() => setRacing(true)}>👫 ふたりで きょうそう</button>
        </div>
        <h2>ほしと こうかん・もっていく アイテム</h2>
        <ItemPicker wallet={progress} onChange={wallet => save({ ...progress, ...wallet })} />
      </div>
      {confirming && (
        <div className="yoke-overlay" role="dialog" aria-label="さいしょから">
          <div className="yoke-card">
            <h2>さいしょから はじめる？</h2>
            <p>セーブした ところは きえるよ。<br />ほしと アイテムは きえないよ</p>
            <button className="yoke-main" disabled={!ready} onClick={() => setConfirming(false)}>やめる</button>
            <button className="yoke-sub" disabled={!ready} onClick={restart}>はい、さいしょから</button>
          </div>
        </div>
      )}
    </div>
  );
}
