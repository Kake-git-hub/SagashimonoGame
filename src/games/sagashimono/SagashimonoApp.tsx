import { lazy, Suspense, useState, useEffect, useCallback } from 'react';
import { Puzzle, PuzzleSummary, ScreenMode, CustomPuzzle } from '../../types';
import { fetchPuzzle, fetchPuzzleList, fetchServerPuzzleForEdit } from '../../services/puzzleService';
import { getCustomPuzzle } from '../../services/storageService';
import { PuzzleList, GameScreen, PuzzleEditor } from '../../components';

// AI で絵を作る画面（開いたときに初めて読みこむ）
const HuntMakerScreen = lazy(() => import('./hunt/HuntMakerScreen'));

// 開発者モードのkey
const DEV_MODE_KEY = 'sagashimono_dev_mode';

interface Props {
  // ホーム画面（ゲーム選択）へ戻る
  onExit: () => void;
}

/**
 * さがしものゲーム本体
 * パズル一覧 / ゲーム画面 / エディタ の切り替えを担当する
 */
export function SagashimonoApp({ onExit }: Props) {
  const [screen, setScreen] = useState<ScreenMode>('list');
  const [puzzleList, setPuzzleList] = useState<PuzzleSummary[]>([]);
  const [currentPuzzle, setCurrentPuzzle] = useState<Puzzle | null>(null);
  const [currentPuzzleIndex, setCurrentPuzzleIndex] = useState<number>(-1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listRefreshKey, setListRefreshKey] = useState(0);
  const [editPuzzle, setEditPuzzle] = useState<CustomPuzzle | null>(null);
  const [isServerPuzzleEdit, setIsServerPuzzleEdit] = useState(false); // サーバーパズル編集フラグ
  const [devMode, setDevMode] = useState(() => localStorage.getItem(DEV_MODE_KEY) === 'true');

  // 開発者モード切り替え
  const toggleDevMode = useCallback(() => {
    setDevMode(prev => {
      const newValue = !prev;
      if (newValue) {
        localStorage.setItem(DEV_MODE_KEY, 'true');
      } else {
        localStorage.removeItem(DEV_MODE_KEY);
      }
      return newValue;
    });
  }, []);

  // パズル一覧を読み込む
  useEffect(() => {
    fetchPuzzleList()
      .then(setPuzzleList)
      .catch(err => console.error('Failed to load puzzle list:', err));
  }, [listRefreshKey]);

  // パズルを選択
  const handleSelectPuzzle = useCallback(async (puzzleId: string) => {
    setLoading(true);
    setError(null);
    try {
      const puzzle = await fetchPuzzle(puzzleId);
      setCurrentPuzzle(puzzle);
      const index = puzzleList.findIndex(p => p.id === puzzleId);
      setCurrentPuzzleIndex(index);
      setScreen('game');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'エラーが発生しました');
    } finally {
      setLoading(false);
    }
  }, [puzzleList]);

  // 一覧に戻る
  const handleBackToList = useCallback(() => {
    setScreen('list');
    setCurrentPuzzle(null);
    // パズル作成後に一覧を更新
    setListRefreshKey(k => k + 1);
  }, []);

  // エディタを開く
  const handleOpenEditor = useCallback(() => {
    setEditPuzzle(null);
    setIsServerPuzzleEdit(false);
    setScreen('editor');
  }, []);

  // AI で絵を作る画面を開く
  const handleOpenHunt = useCallback(() => setScreen('hunt'), []);

  // 編集モードでエディタを開く
  const handleEditPuzzle = useCallback(async (puzzleId: string) => {
    const puzzle = await getCustomPuzzle(puzzleId);
    if (puzzle) {
      setEditPuzzle(puzzle);
      setIsServerPuzzleEdit(false);
      setScreen('editor');
    }
  }, []);

  // サーバーパズルを編集モードで開く（開発者モード用）
  const handleEditServerPuzzle = useCallback(async (puzzleId: string) => {
    setLoading(true);
    try {
      const puzzle = await fetchServerPuzzleForEdit(puzzleId);
      if (puzzle) {
        setEditPuzzle(puzzle);
        setIsServerPuzzleEdit(true); // サーバーパズル編集フラグを立てる
        setScreen('editor');
      } else {
        alert('パズルの取得に失敗しました');
      }
    } catch (err) {
      alert('エラー: ' + (err instanceof Error ? err.message : 'Unknown'));
    } finally {
      setLoading(false);
    }
  }, []);

  // パズル作成完了
  const handlePuzzleCreated = useCallback(() => {
    setListRefreshKey(k => k + 1);
    setEditPuzzle(null);
    setIsServerPuzzleEdit(false);
    setScreen('list');
  }, []);

  // 次のパズルへ
  const handleNextPuzzle = useCallback(async () => {
    if (currentPuzzleIndex < 0 || currentPuzzleIndex >= puzzleList.length - 1) {
      return;
    }
    const nextPuzzleId = puzzleList[currentPuzzleIndex + 1].id;
    await handleSelectPuzzle(nextPuzzleId);
  }, [currentPuzzleIndex, puzzleList, handleSelectPuzzle]);

  const hasNextPuzzle = currentPuzzleIndex >= 0 && currentPuzzleIndex < puzzleList.length - 1;

  // ローディング表示
  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
        <p>よみこみちゅう...</p>
      </div>
    );
  }

  // エラー表示
  if (error) {
    return (
      <div className="error-screen">
        <p>{error}</p>
        <button onClick={handleBackToList}>もどる</button>
      </div>
    );
  }

  // 画面切り替え
  switch (screen) {
    case 'game':
      return currentPuzzle ? (
        <GameScreen
          puzzle={currentPuzzle}
          onBack={handleBackToList}
          onNextPuzzle={handleNextPuzzle}
          hasNextPuzzle={hasNextPuzzle}
        />
      ) : null;

    case 'editor':
      return (
        <PuzzleEditor
          onBack={handleBackToList}
          onPuzzleCreated={handlePuzzleCreated}
          editPuzzle={editPuzzle}
          isServerPuzzle={isServerPuzzleEdit}
          devMode={devMode}
        />
      );

    case 'hunt':
      return (
        <Suspense fallback={<div className="loading-screen"><div className="loading-spinner" /><p>よみこみちゅう...</p></div>}>
          <HuntMakerScreen onBack={handleBackToList} onPlay={handleSelectPuzzle} />
        </Suspense>
      );

    case 'list':
    default:
      return (
        <PuzzleList
          onSelectPuzzle={handleSelectPuzzle}
          onOpenEditor={handleOpenEditor}
          onOpenHunt={handleOpenHunt}
          onEditPuzzle={handleEditPuzzle}
          onEditServerPuzzle={handleEditServerPuzzle}
          onExit={onExit}
          refreshKey={listRefreshKey}
          devMode={devMode}
          onToggleDevMode={toggleDevMode}
        />
      );
  }
}
