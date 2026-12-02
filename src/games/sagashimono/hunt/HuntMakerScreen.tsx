import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTapGuard } from '../../../hooks/useTapGuard';
import { generateParentGate } from '../../../services/quiz';
import { getCustomPuzzle, saveCustomPuzzle } from '../../../services/storageService';
import { HuntError, loadHuntBackend, toHuntError } from './backend';
import type { HuntBackend, HuntErrorCode } from './backend';
import { INITIAL, stepOf } from './flow';
import type { HuntFlow } from './flow';
import { DRESSUP_URL, HUNT_TEXT as T, HUNT_THEMES, huntErrorText } from './strings';
import { isHuntDeleted, noteHuntSession, pendingHuntJob, setPendingHuntJob } from './sync';
import { huntPuzzleId, toCustomPuzzle } from './toPuzzle';
import { HUNT_THEME_MAX, outcomeOf } from './wire';
import './hunt.css';

const POLL_MS = 3000;

interface Props {
  onBack: () => void;
  // できたパズルで遊ぶ
  onPlay: (puzzleId: string) => void;
}

/**
 * AI で、さがしものの絵とお題を作る画面（チケット 1 枚）
 * チケット・生成・保存は、きせかえゲームと同じサーバーが決める（backend.ts）
 */
export function HuntMakerScreen({ onBack, onPlay }: Props) {
  const [flow, setFlow] = useState<HuntFlow>(() => ({ ...INITIAL, jobId: pendingHuntJob() }));
  const [notice, setNotice] = useState<string | null>(null); // その場に出す、失敗の文
  const [busy, setBusy] = useState(false); // サーバーの返事を待っている（連打で 2 回たのまない）
  const [chip, setChip] = useState<number | null>(null);
  const [free, setFree] = useState('');
  const [gateInput, setGateInput] = useState('');
  const [gateWrong, setGateWrong] = useState(false);
  const gate = useMemo(() => generateParentGate(), []);
  const backendRef = useRef<HuntBackend | null>(null);
  const busyRef = useRef(false);
  const step = stepOf(flow);
  // 画面が切り替わった直後の連打で、次の画面のボタンを押してしまわないように
  const ready = useTapGuard(undefined, step);

  const patch = useCallback((change: Partial<HuntFlow>) => setFlow((prev) => ({ ...prev, ...change })), []);
  const setJob = useCallback(
    (jobId: string | null) => {
      setPendingHuntJob(jobId);
      patch({ jobId });
    },
    [patch],
  );
  // 先へ進めない失敗は画面を替え、ほかは、その場に文を出す
  const fail = useCallback(
    (error: unknown) => {
      const e = toHuntError(error);
      if (e.code === 'old-server') patch({ blocked: e.code });
      else setNotice(huntErrorText(e.code, e.message));
    },
    [patch],
  );

  // 裏側と、いまの利用者を読みこむ
  const load = useCallback(async () => {
    setNotice(null);
    patch({ loading: true, blocked: null });
    try {
      const backend = await loadHuntBackend();
      backendRef.current = backend;
      const user = await backend.current();
      noteHuntSession(!!user);
      patch({ loading: false, user, ...(user ? {} : { jobId: null }) });
    } catch (error) {
      const code: HuntErrorCode = error instanceof HuntError ? error.code : 'unknown';
      patch({ loading: false, blocked: code === 'popup' ? 'unknown' : code });
    }
  }, [patch]);
  useEffect(() => {
    void load();
  }, [load]);

  // 作りかけを待つ（3 秒ごとに聞く。画面を離れたら、聞くのをやめる = サーバーは作り続ける）
  const waiting = step === 'waiting' && !flow.loading;
  const jobId = flow.jobId;
  useEffect(() => {
    if (!waiting || !jobId) return;
    let stop = false;
    let timer = 0;
    const ask = async () => {
      const backend = backendRef.current;
      if (stop || !backend) return;
      try {
        const outcome = outcomeOf(await backend.job(jobId));
        if (stop) return;
        if (outcome.state === 'made') {
          const puzzleId = huntPuzzleId(outcome.itemId);
          let puzzle = await getCustomPuzzle(puzzleId);
          const item = puzzle ? null : (await backend.items()).find((i) => i.id === outcome.itemId);
          // もう取りこんで、消したあと（端末で消した・サーバーからも消えた）: 待つのをやめる（消した絵を、また取りこまない）
          if (!puzzle && (!item || isHuntDeleted(puzzleId))) {
            await backend.ack(jobId).catch(() => undefined);
            if (!stop) setJob(null);
            return;
          }
          if (!puzzle && item) {
            puzzle = toCustomPuzzle(item, await backend.picture(item.id));
            await saveCustomPuzzle(puzzle);
          }
          await backend.ack(jobId).catch(() => undefined);
          if (stop || !puzzle) return;
          setNotice(null);
          patch({ result: { state: 'made', puzzleId, name: puzzle.name, image: puzzle.imageData } });
          return;
        }
        if (outcome.state === 'failed') {
          await backend.ack(jobId).catch(() => undefined);
          const user = await backend.current().catch(() => null);
          if (stop) return;
          setNotice(null);
          patch({ result: { state: 'failed' }, ...(user ? { user } : {}) });
          return;
        }
        setNotice(null);
      } catch (error) {
        if (stop) return;
        const e = toHuntError(error);
        // 見つからない仕事（ほかのアカウントのもの・古いもの）は、待つのをやめる
        if (e.code === 'refused') {
          setJob(null);
          return;
        }
        setNotice(huntErrorText(e.code, e.message));
      }
      timer = window.setTimeout(ask, POLL_MS);
    };
    void ask();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [waiting, jobId, patch, setJob]);

  // 1 回に 1 つだけ（返事を待っている間の連打は、捨てる）
  const once = async (work: (backend: HuntBackend) => Promise<void>) => {
    const backend = backendRef.current;
    if (!backend || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await work(backend);
    } catch (error) {
      fail(error);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  // かけ算の関門 → その場で、Google の窓を開く（押した、その場で開く。先に何かを待つと、ブラウザが窓を止める）
  const handleGate = () => {
    if (Number(gateInput) !== gate.answer) {
      setGateWrong(true);
      setGateInput('');
      return;
    }
    void once(async (backend) => {
      const user = await backend.login();
      noteHuntSession(true);
      setGateInput('');
      patch({ user, gate: false });
    });
  };

  const theme = chip !== null ? HUNT_THEMES[chip].theme : free.trim().slice(0, HUNT_THEME_MAX);
  const chosen = chip !== null || free.trim().length > 0;
  const handleStart = () =>
    once(async (backend) => {
      patch({ confirm: false });
      const started = await backend.start(theme);
      patch({ user: started.user, result: null });
      setJob(started.jobId);
    });
  const handleAgain = () => {
    setJob(null);
    setChip(null);
    setFree('');
    patch({ result: null, confirm: false });
  };

  const result = flow.result;
  return (
    <div className="hunt-screen">
      <header className="hunt-header">
        <button className="hunt-back" onClick={onBack} aria-label={T.back}>
          ←
        </button>
        <h1 className="hunt-title">{T.title}</h1>
        {flow.user && <span className="hunt-tickets">{T.tickets(flow.user.tickets)}</span>}
      </header>

      <main className="hunt-main">
        {step === 'loading' && (
          <div className="hunt-card">
            <div className="loading-spinner" />
            <p>{T.loading}</p>
          </div>
        )}

        {step === 'blocked' && (
          <div className="hunt-card">
            <p className="hunt-lead">{huntErrorText(flow.blocked ?? 'unknown')}</p>
            <div className="hunt-buttons">
              <button className="hunt-primary" disabled={!ready} onClick={() => void load()}>
                {T.retry}
              </button>
              <button className="hunt-secondary" onClick={onBack}>
                {T.back}
              </button>
            </div>
          </div>
        )}

        {step === 'login' && (
          <div className="hunt-card">
            <p className="hunt-lead">{T.loginLead}</p>
            <p className="hunt-note">{T.loginNote}</p>
            <button className="hunt-primary" disabled={!ready} onClick={() => patch({ gate: true })}>
              {T.loginButton}
            </button>
          </div>
        )}

        {step === 'gate' && (
          <div className="hunt-card">
            <p className="hunt-lead">{T.gateTitle}</p>
            <p className="hunt-note">{T.gateLead}</p>
            <p className="hunt-gate-prompt">{gate.prompt}</p>
            <input
              className="hunt-gate-input"
              type="number"
              inputMode="numeric"
              value={gateInput}
              onChange={(e) => {
                setGateInput(e.target.value);
                setGateWrong(false);
              }}
              aria-label="こたえ"
            />
            {gateWrong && <p className="hunt-error">{T.gateWrong}</p>}
            <div className="hunt-buttons">
              <button className="hunt-primary" disabled={!ready || busy} onClick={handleGate}>
                {T.gateOpen}
              </button>
              <button
                className="hunt-secondary"
                onClick={() => {
                  // ログインの窓が、閉じても返事をくれない端末でも、やり直せるように
                  busyRef.current = false;
                  setBusy(false);
                  patch({ gate: false });
                }}
              >
                {T.back}
              </button>
            </div>
          </div>
        )}

        {step === 'no-tickets' && flow.user && (
          <div className="hunt-card">
            <p className="hunt-lead">{T.noTicketsLead}</p>
            <p className="hunt-note">{T.noTicketsNote}</p>
            <a className="hunt-link" href={DRESSUP_URL} target="_blank" rel="noreferrer">
              {T.shopLink}
            </a>
            <p className="hunt-small">{T.userCode(flow.user.userCode)}</p>
            <p className="hunt-small">{T.account(flow.user.email)}</p>
            <div className="hunt-buttons">
              <button className="hunt-secondary" disabled={!ready} onClick={() => void load()}>
                {T.retry}
              </button>
            </div>
          </div>
        )}

        {step === 'choose' && (
          <div className="hunt-card hunt-card-wide">
            <p className="hunt-lead">{T.chooseLead}</p>
            <div className="hunt-chips">
              {HUNT_THEMES.map((t, i) => (
                <button
                  key={t.label}
                  className={`hunt-chip${chip === i ? ' hunt-chip-on' : ''}`}
                  aria-pressed={chip === i}
                  onClick={() => {
                    setChip(i);
                    setFree('');
                  }}
                >
                  <span className="hunt-chip-emoji">{t.emoji}</span>
                  {t.label}
                </button>
              ))}
            </div>
            <label className="hunt-free">
              <span>{T.freeLabel}</span>
              <input
                type="text"
                value={free}
                maxLength={HUNT_THEME_MAX}
                placeholder={T.freePlaceholder}
                onChange={(e) => {
                  setFree(e.target.value);
                  setChip(null);
                }}
              />
            </label>
            <button className="hunt-primary" disabled={!ready || !chosen || busy} onClick={() => patch({ confirm: true })}>
              {T.make}
            </button>
          </div>
        )}

        {step === 'confirm' && (
          <div className="hunt-card">
            <p className="hunt-lead">{T.confirmLead}</p>
            <p className="hunt-note">{T.confirmTheme(chip !== null ? HUNT_THEMES[chip].theme : theme)}</p>
            <div className="hunt-buttons">
              <button className="hunt-primary" disabled={!ready || busy} onClick={() => void handleStart()}>
                {busy ? T.starting : T.yes}
              </button>
              <button className="hunt-secondary" disabled={busy} onClick={() => patch({ confirm: false })}>
                {T.no}
              </button>
            </div>
          </div>
        )}

        {step === 'waiting' && (
          <div className="hunt-card">
            <div className="hunt-brush" aria-hidden="true">
              🖌️
            </div>
            <p className="hunt-lead">{T.waitingLead}</p>
            <p className="hunt-note">{T.waitingNote}</p>
            <button className="hunt-secondary" onClick={onBack}>
              {T.back}
            </button>
          </div>
        )}

        {step === 'made' && result?.state === 'made' && (
          <div className="hunt-card hunt-card-wide">
            <p className="hunt-lead">{T.madeLead}</p>
            <img className="hunt-picture" src={result.image} alt={result.name} />
            <p className="hunt-name">{result.name}</p>
            <div className="hunt-buttons">
              <button className="hunt-primary" disabled={!ready} onClick={() => onPlay(result.puzzleId)}>
                {T.play}
              </button>
              <button className="hunt-secondary" disabled={!ready} onClick={handleAgain}>
                {T.again}
              </button>
            </div>
          </div>
        )}

        {step === 'failed' && (
          <div className="hunt-card">
            <p className="hunt-lead">{T.failedLead}</p>
            <p className="hunt-note">{T.failedNote}</p>
            <div className="hunt-buttons">
              <button className="hunt-primary" disabled={!ready} onClick={handleAgain}>
                {T.retry}
              </button>
              <button className="hunt-secondary" onClick={onBack}>
                {T.back}
              </button>
            </div>
          </div>
        )}

        {notice && step !== 'blocked' && (
          <p className="hunt-error" role="alert">
            {notice}
          </p>
        )}
      </main>
    </div>
  );
}

export default HuntMakerScreen;
