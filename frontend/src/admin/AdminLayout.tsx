import React, { useEffect } from 'react';
import { Navigate, NavLink, Outlet, Link } from 'react-router-dom';
import {
  Archive,
  BarChart3,
  LayoutDashboard,
  LogOut,
  Monitor,
  Package,
  Send,
  Settings,
  Users,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAdminAuth } from './AdminAuthContext';
import { createSocket } from '../lib/socket';

const sidebarLinks = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Foydalanuvchilar', icon: Users },
  { to: '/admin/cargos', label: 'Aktual yuklar', icon: Package },
  { to: '/admin/archive', label: 'Arxiv', icon: Archive },
  { to: '/admin/telegram-groups', label: 'Telegram guruhlar', icon: Send },
  { to: '/admin/settings', label: 'Eslatma & Sozlamalar', icon: Settings },
  { to: '/admin/statistics', label: 'Statistika & Audit', icon: BarChart3 },
];

export const AdminLayout: React.FC = () => {
  const { admin, loading, logout } = useAdminAuth();

  useEffect(() => {
    if (!admin) return;
    const socket = createSocket('admin', admin.id);
    return () => {
      socket.disconnect();
    };
  }, [admin]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F8FF]">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-[#F2EFFF] border-t-[#6335F5]" />
      </div>
    );
  }

  if (!admin) {
    return <Navigate to="/admin/login" replace />;
  }

  return (
    <div className="flex min-h-screen bg-[#F8F8FF] text-[#17143D]">
      {/* Left Sidebar */}
      <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col border-r border-[#6335F5]/10 bg-white/95 px-4 py-5">
        <div className="px-2">
          <BrandLogo moduleName="ADMIN" showSlogan />
        </div>

        <nav className="mt-8 flex-1 space-y-1.5">
          {sidebarLinks.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-[#6335F5] to-[#4820D8] text-white shadow-purple-glow'
                      : 'text-[#77749A] hover:bg-[#F2EFFF] hover:text-[#6335F5]'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-[#6335F5]/10 pt-4">
          <Link
            to="/board"
            className="btn-lavender w-full justify-start px-3.5 py-2.5 text-xs"
          >
            <Monitor className="h-4 w-4" />
            <span>Yuklar doskasini ochish</span>
          </Link>

          <div className="flex items-center justify-between rounded-xl bg-[#F8F8FF] px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold text-[#17143D]">
                {admin.firstName} {admin.lastName ?? ''}
              </p>
              <p className="truncate text-[11px] text-[#77749A]">@{admin.username}</p>
            </div>
            <button
              onClick={logout}
              title="Chiqish"
              className="rounded-lg p-1.5 text-[#77749A] hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 overflow-x-hidden p-6 lg:p-8">
        <div className="mx-auto max-w-7xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
};
