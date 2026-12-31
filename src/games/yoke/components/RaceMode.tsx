import { useState } from 'react';
import { useTapGuard } from '../../../hooks/useTapGuard';
import { AVATARS, Profile } from '../../../services/profileService';
import { WORLDS } from '../logic/config';
import { Level } from '../logic/race';
import { RaceScreen } from './RaceScreen';

interface Props {
  profile: Profile | null;
  others: Profile[]; // きょうだいなど（右の人のはじめの選択に使う）
  onExit: () => void;
}

export interface RaceEntry {
  avatar: string;
  level: Level;
}

const LEVELS: { id: Level; name: string }[] = [
  { id: 'easy', name: 'やさしい' },
  { id: 'normal', name: 'ふつう' },
  { id: 'hard', name: 'むずかしい' },
];

const levelForAge = (age: number): Level => (age <= 4 ? 'easy' : age <= 6 ? 'normal' : 'hard');

function firstEntries(profile: Profile | null, others: Profile[]): [RaceEntry, RaceEntry] {
  const left = { avatar: profile?.avatar ?? AVATARS[0], level: levelForAge(profile?.age ?? 6) };
  const other = others[0];
  const avatar = other && other.avatar !== left.avatar ? other.avatar : AVATARS.find(a => a !== left.avatar)!;
  return [left, { avatar, level: other ? levelForAge(other.age) : left.level }];
}

/**
 * ふたりで きょうそう: キャラクター・むずかしさ・世界を選ぶ → 走る
 * 星・アイテム・セーブには さわらない
 */
export function RaceMode({ profile, others, onExit }: Props) {
  const [entries, setEntries] = useState(() => firstEntries(profile, others));
  const [world, setWorld] = useState(0);
  const [round, setRound] = useState(0); // 0 = 選んでいるところ。再戦のたびに増える
  const ready = useTapGuard(undefined, round === 0);

  if (round > 0) {
    return (
      <RaceScreen
        key={round}
        entries={entries}
        world={world}
        onAgain={() => setRound(n => n + 1)}
        onSetup={() => setRound(0)}
        onExit={onExit}
      />
    );
  }

  const change = (side: number, patch: Partial<RaceEntry>) => {
    setEntries(prev => prev.map((e, i) => (i === side ? { ...e, ...patch } : e)) as [RaceEntry, RaceEntry]);
  };

  return (
    <div className="yoke-title">
      <header className="yoke-title-header">
        <button className="yoke-home" onClick={onExit} aria-label="もどる">←</button>
        <h1>👫 ふたりで きょうそう</h1>
        <span style={{ width: 44 }} />
      </header>
      <div className="yoke-title-body">
        <p className="yoke-race-rule">さきに ゴールした ひとの かち！ うえに いくほど はやいけど、よけるのは むずかしいよ</p>
        <div className="yoke-race-sides">
          {entries.map((entry, side) => (
            <section key={side} className="yoke-card" aria-label={side === 0 ? 'ひだりの ひと' : 'みぎの ひと'}>
              <h2>{side === 0 ? '👈 ひだり' : 'みぎ 👉'}</h2>
              <div className="yoke-gift">{entry.avatar}</div>
              <div className="yoke-race-avatars" role="group" aria-label="キャラクター">
                {AVATARS.map(a => (
                  <button
                    key={a}
                    className={a === entry.avatar ? 'is-selected' : ''}
                    aria-pressed={a === entry.avatar}
                    disabled={a === entries[1 - side].avatar}
                    onClick={() => change(side, { avatar: a })}
                  >
                    {a}
                  </button>
                ))}
              </div>
              <div className="yoke-race-choices" role="group" aria-label="むずかしさ">
                {LEVELS.map(l => (
                  <button key={l.id} className={l.id === entry.level ? 'is-selected' : ''} aria-pressed={l.id === entry.level} onClick={() => change(side, { level: l.id })}>
                    {l.name}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
        <div className="yoke-race-choices" role="group" aria-label="せかい">
          {WORLDS.map((w, i) => (
            <button key={w.id} className={i === world ? 'is-selected' : ''} aria-pressed={i === world} onClick={() => setWorld(i)}>
              {w.emoji} {w.name}
            </button>
          ))}
        </div>
        <button className="yoke-main yoke-race-start" disabled={!ready} onClick={() => setRound(1)}>🏁 スタート！</button>
        <p className="yoke-race-turn">📱 よこむきに すると、おおきく なるよ</p>
      </div>
    </div>
  );
}
