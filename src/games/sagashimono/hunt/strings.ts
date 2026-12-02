// 「えを つくる」の文言（子ども向けは、ひらがな中心。おうちのひと向けの所だけ、漢字まじり）
import type { HuntErrorCode } from './backend';

export const HUNT_TEXT = {
  title: '✨ えを つくる',
  back: 'もどる',
  loading: 'よみこみちゅう...',
  tickets: (n: number) => `🎟 のこり ${n} まい`,
  loginLead: 'チケットを 1 まい つかうと、あたらしい さがしものの えが できるよ！',
  loginNote: 'おうちのひとへ: Google アカウントでログインすると使えます。チケットは「きせかえゲーム」と共通です（同じアカウントで入ると、同じ残り枚数）。',
  loginButton: 'おうちのひとと ログイン',
  gateTitle: '🔒 おうちのひとへ',
  gateLead: 'こたえを入力すると、Google のログインの窓が開きます',
  gateWrong: 'ちがいます',
  gateOpen: 'ログインする',
  chooseLead: 'どんな えに する？',
  freeLabel: 'じゆうに かく',
  freePlaceholder: 'れい: ゆきの ひの どうぶつえん',
  make: 'つくる（チケット 1 まい）',
  confirmLead: 'チケットを 1 まい つかうよ。いい？',
  confirmTheme: (theme: string) => (theme ? `「${theme}」の え` : 'おまかせの え'),
  yes: 'つくる！',
  no: 'やめる',
  starting: 'おねがい しているよ...',
  waitingLead: 'えを かいているよ…',
  waitingNote: '1〜2 ふん かかるよ。もどって ほかの パズルで あそんでいても だいじょうぶ。できたら いちらんに ふえるよ。',
  madeLead: 'できたよ！',
  play: 'あそぶ',
  again: 'もう 1 まい つくる',
  failedLead: 'うまく かけなかったよ',
  failedNote: 'チケットは もどったよ。もういちど ためしてね。',
  retry: 'もういちど',
  noTicketsLead: 'チケットが ないよ',
  noTicketsNote: 'おうちのひとへ: チケットは「きせかえゲーム」のホームの「チケット」から購入できます。同じ Google アカウントでログインしてください。',
  shopLink: 'きせかえゲームを ひらく',
  userCode: (code: string) => `利用者コード: ${code}`,
  account: (email: string) => `ログイン中: ${email}`,
} as const;

export const DRESSUP_URL = 'https://kake-git-hub.github.io/DressUpGame/';

// テーマの札（theme = サーバーに送る文。空 = おまかせ）
export const HUNT_THEMES: { emoji: string; label: string; theme: string }[] = [
  { emoji: '🌊', label: 'うみ', theme: 'うみのなか' },
  { emoji: '🦁', label: 'どうぶつえん', theme: 'どうぶつえん' },
  { emoji: '🍰', label: 'おかしのくに', theme: 'おかしのくに' },
  { emoji: '🚀', label: 'うちゅう', theme: 'うちゅう' },
  { emoji: '🦖', label: 'きょうりゅう', theme: 'きょうりゅうのくに' },
  { emoji: '🏰', label: 'おしろ', theme: 'おとぎばなしの おしろ' },
  { emoji: '🚗', label: 'のりもの', theme: 'のりものが いっぱいの まち' },
  { emoji: '🎪', label: 'おまつり', theme: 'おまつり' },
  { emoji: '🎲', label: 'おまかせ', theme: '' },
];

// 失敗の文。サーバーが文つきで断ったとき（refused・limit）は、その文を先に使う
export function huntErrorText(code: HuntErrorCode, message = ''): string {
  switch (code) {
    case 'offline':
      return 'インターネットに つながっていないよ。つながってから、もういちど ためしてね。';
    case 'no-tickets':
      return 'チケットが たりないよ。';
    case 'old-server':
      return 'サーバーが ふるい ばんです（作者が載せ直すと、使えるようになります）。';
    case 'popup':
      return 'ログインの まどが とじられたか、ひらけなかったよ。もういちど ためしてね。';
    case 'limit':
      return message || 'いま、こみあっているよ。すこし まってから、もういちど ためしてね。';
    case 'refused':
      return message || 'うまく いかなかったよ。もういちど ためしてね。';
    default:
      return 'うまく いかなかったよ。すこし まってから、もういちど ためしてね。';
  }
}
