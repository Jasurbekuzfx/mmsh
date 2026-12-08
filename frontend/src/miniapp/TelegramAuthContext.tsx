import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiRequest, setMiniAppToken } from '../lib/api';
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
  const queryClient = useQueryClient();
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
        // Clear any previous session/cache so every Telegram user gets a strictly isolated account
        setMiniAppToken(null);
        queryClient.clear();

        const tg = window.Telegram?.WebApp;
        if (tg) {
          tg.ready();
          tg.expand();
          tg.setHeaderColor?.('#F8F8FF');
          tg.setBackgroundColor?.('#F8F8FF');
        }

        const readInitData = () => {
          const fromSdk = window.Telegram?.WebApp?.initData || '';
          if (fromSdk) return fromSdk;
          const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
          return hashParams.get('tgWebAppData') || '';
        };

        let initData = readInitData();
        // Wait briefly in case telegram-web-app.js finishes initializing on slow mobile connections
        if (!initData) {
          for (let i = 0; i < 8; i++) {
            await new Promise((r) => setTimeout(r, 120));
            initData = readInitData();
            if (initData) break;
          }
        }

        const res = await apiRequest<{ token: string; user: User; devMode?: boolean }>(
          '/api/auth/telegram',
          {
            method: 'POST',
            body: JSON.stringify({ initData: initData || undefined }),
          }
        );

        if (!active) return;
        setMiniAppToken(res.token);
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
  }, [queryClient]);

  return (
    <TelegramAuthContext.Provider value={{ user, stats, loading, error, devMode, refreshProfile }}>
      {children}
    </TelegramAuthContext.Provider>
  );
};

export function useTelegramAuth() {
  return useContext(TelegramAuthContext);
}
