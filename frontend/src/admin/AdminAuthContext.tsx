import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest, TOKEN_KEYS } from '../lib/api';
import { User } from '../types';

interface AdminAuthContextValue {
  admin: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
}

const AdminAuthContext = createContext<AdminAuthContextValue>({
  admin: null,
  loading: true,
  login: async () => {},
  logout: () => {},
});

export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [admin, setAdmin] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const checkAuth = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_KEYS.ADMIN);
    if (!token) {
      setAdmin(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest<{ user: User }>('/api/auth/me', { scope: 'admin' });
      if (data.user.role === 'ADMIN') {
        setAdmin(data.user);
      } else {
        localStorage.removeItem(TOKEN_KEYS.ADMIN);
        setAdmin(null);
      }
    } catch {
      localStorage.removeItem(TOKEN_KEYS.ADMIN);
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const login = async (username: string, password: string) => {
    const res = await apiRequest<{ token: string; user: User }>('/api/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    localStorage.setItem(TOKEN_KEYS.ADMIN, res.token);
    setAdmin(res.user);
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEYS.ADMIN);
    setAdmin(null);
  };

  return (
    <AdminAuthContext.Provider value={{ admin, loading, login, logout }}>
      {children}
    </AdminAuthContext.Provider>
  );
};

export function useAdminAuth() {
  return useContext(AdminAuthContext);
}
