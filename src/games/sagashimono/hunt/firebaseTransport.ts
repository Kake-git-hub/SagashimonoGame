/**
 * 運び役の本物: きせかえゲームと同じ Firebase（プロジェクト dressup-game-89f6e）の関数 `studio` を呼ぶ
 *
 * チケットは、きせかえゲームと共通（同じ Google アカウントで入ると、同じ残り枚数）。
 * Firebase の部品は大きいので、このファイルは「えを つくる」を使うときに初めて読みこむ（backend.ts の loadHuntBackend）。
 * アプリの名前（sagashimono-hunt）を分けて、同じブラウザで開いた きせかえゲームのログインとは別に持つ。
 * 匿名の利用者は作らない（Google でログインした人だけが、サーバーを呼ぶ）。
 */
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { getFunctions, httpsCallable } from 'firebase/functions';
import type { HuntTransport } from './remoteBackend';

// きせかえゲームの Firebase の設定値（公開してよい値。Gemini のキーとは別物で、キーはサーバーにだけある）
const firebaseConfig = {
  apiKey: 'AIzaSyADG-s1EIeQdpWte0PQ9D9VvQNI4XqltlY',
  authDomain: 'dressup-game-89f6e.firebaseapp.com',
  projectId: 'dressup-game-89f6e',
  storageBucket: 'dressup-game-89f6e.firebasestorage.app',
  messagingSenderId: '389373249780',
  appId: '1:389373249780:web:30eff72e457ff1ca2e36a1',
};
// サーバーの関数を置いてある場所（東京）
const FUNCTIONS_REGION = 'asia-northeast1';

export function createFirebaseTransport(): HuntTransport {
  const app = initializeApp(firebaseConfig, 'sagashimono-hunt');
  const auth = getAuth(app);
  const studio = httpsCallable(getFunctions(app, FUNCTIONS_REGION), 'studio', { timeout: 180_000 });
  return {
    async account() {
      await auth.authStateReady();
      const user = auth.currentUser;
      // 匿名の利用者（ここでは作らないが、念のため）は、ログインしていない扱い
      if (!user || user.isAnonymous) return null;
      return { email: user.email ?? user.providerData[0]?.email ?? '' };
    },
    // async にしない: ボタンを押した、その場で窓を開く（何かを待ってからだと、ブラウザが窓を止める）
    login() {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      return signInWithPopup(auth, provider).then(() => undefined);
    },
    async logout() {
      await signOut(auth);
    },
    async call<T>(data: Record<string, unknown>): Promise<T> {
      return (await studio(data)).data as T;
    },
  };
}
