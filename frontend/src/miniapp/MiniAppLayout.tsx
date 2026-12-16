import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Home, PlusCircle, Package, Megaphone, User as UserIcon, ShieldAlert } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { TelegramAuthProvider, useTelegramAuth } from './TelegramAuthContext';

const navItems = [
  { to: '/app', label: 'Asosiy', icon: Home, end: true },
  { to: '/app/add-cargo', label: 'Qo‘shish', icon: PlusCircle },
  { to: '/app/my-cargos', label: 'Yuklarim', icon: Package },
  { to: '/app/broadcast', label: 'Tarqatish', icon: Megaphone },
  { to: '/app/profile', label: 'Profil', icon: UserIcon },
];

const MiniAppShell: React.FC = () => {
  const { loading, error, devMode } = useTelegramAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8F8FF] p-6">
        <BrandLogo moduleName="APP" showSlogan />
        <div className="mt-6 h-8 w-8 animate-spin rounded-full border-4 border-[#F2EFFF] border-t-[#6335F5]" />
        <p className="mt-3 text-sm font-medium text-[#77749A]">MMSH APP yuklanmoqda...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8F8FF] p-6 text-center">
        <div className="venus-card max-w-sm p-6">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-500">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#17143D]">Kirishda xatolik</h2>
          <p className="mt-2 text-sm text-[#77749A]">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-[#F8F8FF] pb-24">
      {/* Top Glass Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#6335F5]/10 bg-white/85 px-4 py-3 backdrop-blur-xl">
        <BrandLogo moduleName="APP" />
        {devMode && (
          <span className="rounded-full bg-[#F2EFFF] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6335F5]">
            Demo
          </span>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 pt-4">
        <Outlet />
      </main>

      {/* Bottom Mobile Navigation */}
      <nav className="fixed bottom-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-t border-[#6335F5]/10 bg-white/95 px-2 py-2 backdrop-blur-xl">
        <div className="grid grid-cols-5 gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition-all ${
                    isActive
                      ? 'bg-[#F2EFFF] text-[#6335F5]'
                      : 'text-[#77749A] hover:text-[#17143D]'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export const MiniAppLayout: React.FC = () => (
  <TelegramAuthProvider>
    <MiniAppShell />
  </TelegramAuthProvider>
);
