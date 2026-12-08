import React, { useState } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Lock, LogIn, Monitor, User as UserIcon } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAdminAuth } from './AdminAuthContext';

export const AdminLoginPage: React.FC = () => {
  const { admin, login } = useAdminAuth();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (admin) {
    return <Navigate to="/admin" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kirishda xatolik');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8F8FF] p-6">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        <div className="mb-6 flex justify-center">
          <BrandLogo moduleName="ADMIN" showSlogan />
        </div>

        <div className="venus-card p-8">
          <h1 className="text-2xl font-extrabold text-[#17143D]">Admin Panelga kirish</h1>
          <p className="mt-1 text-sm text-[#77749A]">
            Boshqaruv paneli faqat tizim administratorlari uchun
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#17143D]">Login</label>
              <div className="relative">
                <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#77749A]" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="venus-input pl-10"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#17143D]">Parol</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#77749A]" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="venus-input pl-10"
                />
              </div>
            </div>

            <button type="submit" disabled={submitting} className="btn-purple w-full py-3">
              <LogIn className="h-4 w-4" />
              <span>{submitting ? 'Tekshirilmoqda...' : 'Kirish'}</span>
            </button>
          </form>

          <div className="mt-6 border-t border-[#6335F5]/10 pt-4 text-center">
            <Link
              to="/board"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6335F5] hover:underline"
            >
              <Monitor className="h-4 w-4" />
              <span>Desktop Yuklar Doskasiga qaytish</span>
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
