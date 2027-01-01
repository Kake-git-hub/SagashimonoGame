import { useEffect, useState } from 'react';
import { GameId, GAME_INFO } from '../types';
import { fetchPuzzleList } from '../services/puzzleService';
import { getAllProgress } from '../services/storageService';
import { fetchStageList } from '../games/neji/services/stageService';
import { getNejiProgress } from '../games/neji/services/nejiStorageService';
import { getYokeProgress } from '../games/yoke/services/yokeStorageService';
import { getYamaProgress } from '../games/yama/services/yamaStorageService';
import { getKobitoProgress } from '../games/kobito/services/kobitoStorageService';
import kobitoImage from '../games/kobito/images/kiiro.webp';
import { useIsTablet } from '../hooks/useMediaQuery';
import { Profile } from '../services/profileService';
import { applyPwaUpdate, checkForUpdate } from '../services/pwaUpdateService';
import { usePwaUpdate, usePwaUpdateCheck } from '../hooks/usePwaUpdate';

interface Props {
  profile: Profile | null;
  onSelectGame: (game: GameId) => void;
  onSwitchProfile: () => void;       // 「だれが あそぶ？」へ
  onOpenParentSettings: () => void;  // おうちのひと設定へ
  onOpenDebug?: () => void;          // デバッグ画面（開発用の記録を見る）
}

// 各ゲームのクリア数（null は未集計）
interface ClearCount {
  cleared: number;
  total: number;
}

/**
 * ホーム画面（ゲーム選択）
 * 起動時に必ず表示され、遊ぶゲームをカードで選ぶ
 */
export function HomeScreen({ profile, onSelectGame, onSwitchProfile, onOpenParentSettings, onOpenDebug }: Props) {
  const isTablet = useIsTablet();
  const [counts, setCounts] = useState<Partial<Record<GameId, ClearCount>>>({});
  const updateReady = usePwaUpdate();
  const updateCheck = usePwaUpdateCheck();
  const [checkedAt, setCheckedAt] = useState(0);

  // ホーム画面を開くたびに新しいビルドが無いか確認する
  useEffect(() => {
    checkForUpdate().catch(() => {});
  }, []);

  const handleUpdateButton = () => {
    if (updateReady) {
      applyPwaUpdate();
      return;
    }
    setCheckedAt(Date.now());
    checkForUpdate()
      .then(result => {
        if (result === 'ready') applyPwaUpdate();
      })
      .catch(() => {});
  };

  let updateLabel = '🔄 さいしんにする';
  let updateNote = '';
  if (updateReady) {
    updateLabel = '⬆️ あたらしいバージョンにする';
  } else if (checkedAt > 0) {
    if (updateCheck === 'checking') updateNote = 'かくにんちゅう…';
    else if (updateCheck === 'none') updateNote = 'いまが さいしんです ✓';
    else if (updateCheck === 'error') updateNote = 'かくにんできませんでした（ネットを かくにんしてね）';
    else if (updateCheck === 'unsupported') updateNote = 'このブラウザでは じどうこうしんできません';
  }

  // 各ゲームのクリア数を集計
  useEffect(() => {
    let cancelled = false;
    fetchPuzzleList()
      .then(list => {
        if (cancelled) return;
        const progress = getAllProgress();
        const cleared = list.filter(p => {
          const pr = progress[p.id];
          return pr && (pr.completed || pr.foundPositions.length >= p.targetCount);
        }).length;
        setCounts(prev => ({ ...prev, sagashimono: { cleared, total: list.length } }));
      })
      .catch(err => console.error('Failed to load puzzle list:', err));
    fetchStageList()
      .then(list => {
        if (cancelled) return;
        const progress = getNejiProgress();
        const cleared = list.filter(s => progress[s.id]?.cleared).length;
        setCounts(prev => ({ ...prev, neji: { cleared, total: list.length } }));
      })
      .catch(err => console.error('Failed to load stage list:', err));
    return () => { cancelled = true; };
  }, []);

  const games: GameId[] = ['sagashimono', 'neji', 'yoke', 'yama', 'kobito', 'makeup'];
  const yokeStars = getYokeProgress().stars;
  const yamaFlags = getYamaProgress().flags;
  const kobitoItems = Object.values(getKobitoProgress().total).reduce((a, b) => a + b, 0);
  const buildTime = new Date(__BUILD_TIME__).toLocaleString('ja-JP', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  });

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <div style={styles.topRow}>
          <button onClick={onSwitchProfile} style={styles.profileChip} aria-label="あそぶひとをかえる">
            <span style={styles.profileAvatar}>{profile?.avatar ?? '👤'}</span>
            <span>{profile ? `${profile.name}（${profile.age}さい）` : 'だれが あそぶ？'}</span>
          </button>
          <button onClick={onOpenParentSettings} style={styles.parentButton} aria-label="おうちのひと設定" title="おうちのひと設定">
            ⚙️
          </button>
        </div>
        <h1 style={styles.title}>🎪 あそびひろば</h1>
        <p style={styles.subtitle}>あそぶゲームをえらんでね</p>
      </header>

      <div style={styles.scrollContainer}>
        <div style={{ ...styles.cardGrid, gridTemplateColumns: isTablet ? 'repeat(2, 1fr)' : '1fr' }}>
          {games.map(gameId => {
            const info = GAME_INFO[gameId];
            const count = counts[gameId];
            return (
              <button
                key={gameId}
                style={styles.card}
                onClick={() => onSelectGame(gameId)}
                aria-label={`${info.name}であそぶ`}
              >
                <div style={{ ...styles.cardVisual, background: info.gradient }}>
                  {gameId === 'kobito'
                    ? <img src={kobitoImage} alt="" style={styles.cardImage} />
                    : <span style={styles.cardEmoji}>{info.emoji}</span>}
                  {!info.available && (
                    <span style={styles.comingSoonBadge}>じゅんびちゅう</span>
                  )}
                </div>
                <div style={styles.cardBody}>
                  <h2 style={styles.cardName}>{info.name}</h2>
                  <p style={styles.cardDescription}>{info.description}</p>
                  {count && (
                    <p style={styles.cardCount}>
                      ✅ クリア {count.cleared} / {count.total}
                    </p>
                  )}
                  {gameId === 'yoke' && yokeStars > 0 && <p style={styles.cardCount}>⭐ {yokeStars}</p>}
                  {gameId === 'yama' && yamaFlags > 0 && <p style={styles.cardCount}>🚩 {yamaFlags}</p>}
                  {gameId === 'kobito' && kobitoItems > 0 && <p style={styles.cardCount}>🥕 {kobitoItems}こ とったよ</p>}
                </div>
              </button>
            );
          })}
        </div>
        <section style={styles.share} aria-label="あそびひろばの しょうかい">
          <img
            src={`${import.meta.env.BASE_URL}icons/site-qr.png`}
            alt="あそびひろばの QRコード"
            width={160}
            height={160}
            style={styles.shareQr}
          />
          <div>
            <h2 style={styles.shareTitle}>📱 おともだちに しょうかい</h2>
            <p style={styles.shareText}>スマホや タブレットの カメラで よみとると、あそびひろばが ひらくよ</p>
          </div>
        </section>
        <div style={styles.buildRow}>
          <p style={styles.buildInfo}>バージョン: {buildTime}</p>
          <button onClick={handleUpdateButton} style={{ ...styles.updateButton, ...(updateReady ? styles.updateButtonReady : {}) }}>
            {updateLabel}
          </button>
          {updateNote && <p style={styles.updateNote}>{updateNote}</p>}
          {onOpenDebug && (
            <button onClick={onOpenDebug} style={styles.debugButton} aria-label="デバッグ">🐞 デバッグ</button>
          )}
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    height: '100dvh',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: '#f5f5f5',
    overflow: 'hidden',
  },
  header: {
    textAlign: 'center',
    padding: 'calc(10px + env(safe-area-inset-top, 0px)) 16px 12px',
    flexShrink: 0,
  },
  topRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '8px',
  },
  profileChip: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '6px 14px 6px 8px',
    borderRadius: '24px',
    border: 'none',
    backgroundColor: 'white',
    color: '#333',
    fontSize: '0.95rem',
    fontWeight: 'bold',
    boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
  profileAvatar: {
    fontSize: '1.4rem',
    lineHeight: 1,
  },
  parentButton: {
    width: '40px',
    height: '40px',
    borderRadius: '50%',
    border: 'none',
    backgroundColor: 'white',
    boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
    fontSize: '1.2rem',
    cursor: 'pointer',
    opacity: 0.7,
  },
  title: {
    fontSize: '2rem',
    color: '#333',
    margin: 0,
  },
  subtitle: {
    fontSize: '1.1rem',
    color: '#666',
    margin: '8px 0 0',
  },
  scrollContainer: {
    flex: 1,
    overflowY: 'auto',
    padding: '10px 20px 30px',
    WebkitOverflowScrolling: 'touch',
  },
  cardGrid: {
    display: 'grid',
    gap: '20px',
    maxWidth: '820px',
    margin: '0 auto',
  },
  card: {
    display: 'flex',
    flexDirection: 'column',
    padding: 0,
    textAlign: 'left',
    backgroundColor: 'white',
    borderRadius: '20px',
    border: 'none',
    overflow: 'hidden',
    boxShadow: '0 4px 14px rgba(0,0,0,0.12)',
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
  cardVisual: {
    position: 'relative',
    height: '150px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardEmoji: {
    fontSize: '5rem',
    lineHeight: 1,
    filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.25))',
  },
  cardImage: {
    height: '130px',
  },
  comingSoonBadge: {
    position: 'absolute',
    top: '12px',
    right: '12px',
    backgroundColor: 'rgba(255,255,255,0.92)',
    color: '#e65100',
    padding: '5px 12px',
    borderRadius: '20px',
    fontSize: '0.85rem',
    fontWeight: 'bold',
  },
  cardBody: {
    padding: '16px 18px 18px',
  },
  cardName: {
    margin: '0 0 6px',
    fontSize: '1.4rem',
    color: '#333',
  },
  cardDescription: {
    margin: 0,
    fontSize: '1rem',
    color: '#666',
    lineHeight: 1.5,
  },
  cardCount: {
    margin: '10px 0 0',
    fontSize: '0.95rem',
    color: '#4a90d9',
    fontWeight: 'bold',
  },
  share: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '12px 20px',
    maxWidth: '820px',
    margin: '24px auto 0',
    padding: '16px',
    backgroundColor: 'white',
    borderRadius: '20px',
    boxShadow: '0 4px 14px rgba(0,0,0,0.12)',
    textAlign: 'center',
  },
  shareQr: {
    display: 'block',
  },
  shareTitle: {
    margin: '0 0 6px',
    fontSize: '1.2rem',
    color: '#333',
  },
  shareText: {
    margin: 0,
    maxWidth: '300px',
    fontSize: '1rem',
    color: '#666',
  },
  buildRow: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '6px',
    margin: '24px 0 0',
  },
  debugButton: {
    padding: '4px 10px',
    fontSize: '0.7rem',
    borderRadius: '12px',
    border: '1px solid #ddd',
    backgroundColor: 'transparent',
    color: '#aaa',
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
  buildInfo: {
    margin: 0,
    textAlign: 'center',
    fontSize: '0.75rem',
    color: '#aaa',
  },
  updateButton: {
    padding: '6px 14px',
    fontSize: '0.8rem',
    borderRadius: '16px',
    border: '1px solid #ccc',
    backgroundColor: 'white',
    color: '#666',
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
  updateButtonReady: {
    border: 'none',
    backgroundColor: '#4a90d9',
    color: 'white',
    fontWeight: 'bold',
  },
  updateNote: {
    margin: 0,
    fontSize: '0.75rem',
    color: '#888',
  },
};
