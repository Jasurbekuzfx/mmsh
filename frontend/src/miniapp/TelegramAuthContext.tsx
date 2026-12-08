import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest, TOKEN_KEYS } from '../lib/api';
import { User } from '../types';

interface MiniAppStats {
  myActive: number;
  myClosed: number;
  totalActive: number;
  todayCount: number;
}

interface TelegramAuthContextValue {
  user: User | null;
  stats: MiniAppStats;
  loading: boolean;
  error: string | null;
  devMode: boolean;
  refreshProfile: () => Promise<void>;
}

const defaultStats: MiniAppStats = {
  myActive: 0,
  myClosed: 0,
  totalActive: 0,
  todayCount: 0,
};

const TelegramAuthContext = createContext<TelegramAuthContextValue>({
  user: null,
  stats: defaultStats,
  loading: true,
  error: null,
  devMode: false,
  refreshProfile: async () => {},
});

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready: () => void;
        expand: () => void;
        initData: string;
        setHeaderColor?: (color: string) => void;
        setBackgroundColor?: (color: string) => void;
      };
    };
  }
}

export const TelegramAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [stats, setStats] = useState<MiniAppStats>(defaultStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [devMode, setDevMode] = useState(false);

  const refreshProfile = useCallback(async () => {
    try {
      const data = await apiRequest<{ user: User; stats: MiniAppStats }>('/api/auth/me', {
        scope: 'miniapp',
      });
      setUser(data.user);
      setStats(data.stats);
    } catch {
      // handled by initial auth
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const tg = window.Telegram?.WebApp;
        if (tg) {
          tg.ready();
          tg.expand();
          tg.setHeaderColor?.('#F8F8FF');
          tg.setBackgroundColor?.('#F8F8FF');
        }

        let initData = tg?.initData || '';
        if (!initData) {
          // Fallback: extract tgWebAppData from URL hash if script loaded slowly
          const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
          const fromHash = hashParams.get('tgWebAppData');
          if (fromHash) initData = fromHash;
        }
        const res = await apiRequest<{ token: string; user: User; devMode?: boolean }>(
          '/api/auth/telegram',
          {
            method: 'POST',
            body: JSON.stringify({ initData: initData || undefined }),
          }
        );

        if (!active) return;
        localStorage.setItem(TOKEN_KEYS.MINIAPP, res.token);
        setUser(res.user);
        setDevMode(Boolean(res.devMode));

        const me = await apiRequest<{ user: User; stats: MiniAppStats }>('/api/auth/me', {
          scope: 'miniapp',
        });
        if (!active) return;
        setUser(me.user);
        setStats(me.stats);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Autentifikatsiya xatoligi');
      } finally {
        if (active) setLoading(false);
      }
    };

    init();
    return () => {
      active = false;
    };
  }, []);

  return (
    <TelegramAuthContext.Provider value={{ user, stats, loading, error, devMode, refreshProfile }}>
      {children}
    </TelegramAuthContext.Provider>
  );
};

export function useTelegramAuth() {
  return useContext(TelegramAuthContext);
}
