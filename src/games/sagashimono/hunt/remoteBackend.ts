/**
 * 裏側の本体: サーバーの関数 `studio` を { op: '…' } で呼ぶ（運び役 = transport は、本物の Firebase か、偽物）
 */
import { HuntError, toHuntError } from './backend';
import type { HuntBackend, HuntUser } from './backend';
import { HUNT_API, HUNT_FILE } from './wire';
import type { WireHuntItem, WireJob, WireUser } from './wire';

export interface HuntTransport {
  // ログインしている Google のアカウント（前に開いたときのログインが残っていれば、それ）。していなければ null
  account(): Promise<{ email: string } | null>;
  // Google の小さい窓を開く。押した、その場で開くこと（中で、先に何かを待たない）
  login(): Promise<void>;
  logout(): Promise<void>;
  call<T>(data: Record<string, unknown>): Promise<T>;
}

export function createRemoteBackend(transport: HuntTransport): HuntBackend {
  const call = async <T>(data: Record<string, unknown>): Promise<T> => {
    try {
      return await transport.call<T>(data);
    } catch (error) {
      throw toHuntError(error);
    }
  };
  // ログインしているときだけ、サーバーを呼ぶ（匿名の利用者は作らない）
  const email = async (): Promise<string> => {
    const account = await transport.account().catch((error: unknown) => {
      throw toHuntError(error);
    });
    if (!account) throw new HuntError('refused', 'ログインしていません');
    return account.email;
  };
  const view = (user: WireUser, mail: string): HuntUser => ({ userCode: user.userCode, tickets: user.tickets, email: mail });
  const signIn = async (mail: string): Promise<HuntUser> => {
    const answer = await call<{ user: WireUser; api?: number }>({ op: 'signIn' });
    if (typeof answer.api !== 'number' || answer.api < HUNT_API) throw new HuntError('old-server');
    return view(answer.user, mail);
  };
  return {
    async current() {
      const account = await transport.account().catch((error: unknown) => {
        throw toHuntError(error);
      });
      return account ? signIn(account.email) : null;
    },
    async login() {
      try {
        await transport.login();
      } catch (error) {
        throw toHuntError(error);
      }
      return signIn(await email());
    },
    async logout() {
      await transport.logout().catch((error: unknown) => {
        throw toHuntError(error);
      });
    },
    async start(theme) {
      const mail = await email();
      const answer = await call<{ jobId: string; user: WireUser }>({ op: 'startJob', theme, target: { kind: 'hunt' } });
      return { jobId: answer.jobId, user: view(answer.user, mail) };
    },
    async job(jobId) {
      await email();
      return (await call<{ job: WireJob }>({ op: 'job', jobId })).job;
    },
    async openJobs() {
      await email();
      return (await call<{ jobs: WireJob[] }>({ op: 'jobs', hunt: true })).jobs;
    },
    async ack(jobId) {
      await email();
      await call({ op: 'ack', jobId });
    },
    async items() {
      await email();
      return (await call<{ items: WireHuntItem[] }>({ op: 'huntItems' })).items;
    },
    async picture(itemId) {
      await email();
      const { files } = await call<{ files: Record<string, string> }>({ op: 'itemFiles', id: itemId });
      const data = files?.[HUNT_FILE];
      if (!data) throw new HuntError('unknown');
      return `data:image/webp;base64,${data}`;
    },
    async remove(itemId) {
      await email();
      await call({ op: 'deleteItem', id: itemId });
    },
  };
}
