export type Side = -1 | 1; // 左 | 右

export type Judge = 'great' | 'good' | 'miss';

// swing: ぶら下がって揺れている / move: 次の岩へ移っている / slip: ずり落ちている / summit: 頂上
export type GameMode = 'swing' | 'move' | 'slip' | 'summit';

export type GameEvent = 'camp' | 'summit';

export interface Hold {
  height: number; // m
  side: Side;
}

export interface GameState {
  mountain: number;
  goal: number;        // 頂上の高さ
  period: number;      // 揺れ 1 往復の秒数
  good: number;        // いちばん近づく瞬間から、これだけずれてもつかめる（秒）
  great: number;       // これだけずれても「ぴったり」
  mode: GameMode;
  t: number;           // いまの mode になってからの秒数
  hold: Hold;          // いまつかんでいる岩（move の間は、これからつかむ岩）
  from: Hold;          // move / slip で、動きはじめる前の岩
  fromLean: number;    // slip で、外したときの体の傾き
  camp: number;        // 着いた⛺の数（0 ならふもと）
  combo: number;       // ぴったりが続いている数
  grabs: number;       // つかめた回数
  judge: Judge | null; // 最後の判定
  judgeCount: number;  // 判定の通し番号（同じ判定が続いても、出し直すため）
  sinceJudge: number;
  trail: Hold[];       // これまでにつかんだ岩（新しいものが後ろ）
}

export interface YamaProgress {
  flags: number;   // 旗を立てた山の数（下から順に開く）
  camps: number[]; // 山ごとの、着いた⛺の数（0 ならふもとから）
}
