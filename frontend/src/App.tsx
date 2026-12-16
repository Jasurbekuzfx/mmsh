import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Desktop Board
import { BoardPage } from './board/BoardPage';

// Telegram Mini App (strictly isolated interface)
import { MiniAppLayout } from './miniapp/MiniAppLayout';
import { MiniAppHome } from './miniapp/MiniAppHome';
import { AddCargoPage } from './miniapp/AddCargoPage';
import { MyCargosPage } from './miniapp/MyCargosPage';
import { MiniAppArchivePage } from './miniapp/MiniAppArchivePage';
import { MiniAppProfilePage } from './miniapp/MiniAppProfilePage';
import { BroadcastPage } from './miniapp/BroadcastPage';

// Desktop Admin Panel (strictly isolated auth)
import { AdminAuthProvider } from './admin/AdminAuthContext';
import { AdminLoginPage } from './admin/AdminLoginPage';
import { AdminLayout } from './admin/AdminLayout';
import { AdminOverviewPage } from './admin/AdminOverviewPage';
import { AdminUsersPage } from './admin/AdminUsersPage';
import { AdminCargosPage } from './admin/AdminCargosPage';
import { AdminArchivePage } from './admin/AdminArchivePage';
import { AdminSettingsPage } from './admin/AdminSettingsPage';
import { AdminStatisticsPage } from './admin/AdminStatisticsPage';
import { AdminTelegramGroupsPage } from './admin/AdminTelegramGroupsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          {/* Default Desktop entry */}
          <Route path="/" element={<Navigate to="/board" replace />} />

          {/* Desktop Live Cargo Board */}
          <Route path="/board" element={<BoardPage />} />

          {/* Telegram Mini App — Independent interface, never redirects to /board */}
          <Route path="/app" element={<MiniAppLayout />}>
            <Route index element={<MiniAppHome />} />
            <Route path="add-cargo" element={<AddCargoPage />} />
            <Route path="my-cargos" element={<MyCargosPage />} />
            <Route path="broadcast" element={<BroadcastPage />} />
            <Route path="archive" element={<MiniAppArchivePage />} />
            <Route path="profile" element={<MiniAppProfilePage />} />
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Route>

          {/* Desktop Admin Panel — Protected by Admin JWT Auth */}
          <Route
            path="/admin/login"
            element={
              <AdminAuthProvider>
                <AdminLoginPage />
              </AdminAuthProvider>
            }
          />
          <Route
            path="/admin"
            element={
              <AdminAuthProvider>
                <AdminLayout />
              </AdminAuthProvider>
            }
          >
            <Route index element={<AdminOverviewPage />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="cargos" element={<AdminCargosPage />} />
            <Route path="archive" element={<AdminArchivePage />} />
            <Route path="telegram-groups" element={<AdminTelegramGroupsPage />} />
            <Route path="settings" element={<AdminSettingsPage />} />
            <Route path="statistics" element={<AdminStatisticsPage />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/board" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
};

export default App;
