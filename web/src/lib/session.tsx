// Who is signed in, and the server's settings. Works offline: the last known account is kept
// on the device, so an installed app opens without a connection.

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { createAuthClient } from 'better-auth/react';
import { magicLinkClient } from 'better-auth/client/plugins';
import { client, onTermsNeeded, unwrap, ApiError, NetworkError, type Schemas } from '../server/client.ts';
import { queryClient } from '../server/query-client.ts';
import { clearAll, load, save } from './storage.ts';
import { t } from './i18n.ts';

export const authClient = createAuthClient({ plugins: [magicLinkClient()] });

export type Me = Schemas['SessionUserDto'];
export type ServerConfig = Schemas['ServerConfigDto'];

type SessionState = {
  status: 'loading' | 'signed-in' | 'signed-out';
  me: Me | null;
  offline: boolean;
  config: ServerConfig | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const ME_KEY = 'paperclip:me';
const CONFIG_KEY = 'paperclip:config';
const Ctx = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(() => load<Me>(ME_KEY));
  const [status, setStatus] = useState<SessionState['status']>('loading');
  const [offline, setOffline] = useState(false);
  const [config, setConfig] = useState<ServerConfig | null>(() => load<ServerConfig>(CONFIG_KEY));

  const refresh = useCallback(async () => {
    try {
      const r = await unwrap(client.GET('/api/me'));
      setMe(r.user);
      save(ME_KEY, r.user);
      setStatus('signed-in');
      setOffline(false);
    } catch (e) {
      if (e instanceof NetworkError) {
        setOffline(true);
        setStatus(load<Me>(ME_KEY) ? 'signed-in' : 'signed-out');
      } else if (e instanceof ApiError && e.status === 401) {
        setMe(null);
        save(ME_KEY, undefined);
        queryClient.clear();
        setStatus('signed-out');
        setOffline(false);
      } else {
        setStatus('signed-out');
      }
    }
  }, []);

  useEffect(() => {
    refresh();
    unwrap(client.GET('/api/config')).then((c) => { setConfig(c); save(CONFIG_KEY, c); }).catch(() => {});
    const back = () => refresh();
    window.addEventListener('online', back);
    // Lot 12: terms that changed while the app was open show as soon as the server says so.
    const stop = onTermsNeeded(() => void refresh());
    return () => {
      window.removeEventListener('online', back);
      stop();
    };
  }, [refresh]);

  const signOut = useCallback(async () => {
    await authClient.signOut().catch(() => null);
    clearAll();
    // Nothing of the previous account stays in memory either.
    queryClient.clear();
    setMe(null);
    setStatus('signed-out');
  }, []);

  return <Ctx.Provider value={{ status, me, offline, config, refresh, signOut }}>{children}</Ctx.Provider>;
}

export function useSession(): SessionState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}

/** Better Auth answers `{ error: { message } }`; this turns it into a sentence. */
export function authError(r: { error?: { message?: string; status?: number } | null }): string | null {
  if (!r.error) return null;
  if (r.error.message) return r.error.message;
  return r.error.status != null ? t('The server answered {status}.', { status: r.error.status }) : t('The server answered with an error.');
}
