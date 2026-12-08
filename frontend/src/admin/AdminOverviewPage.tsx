import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Archive,
  BellRing,
  CalendarPlus,
  Package,
  Users,
  ArrowRight,
  Wifi,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { BoardPayload, StatisticsPayload } from '../types';
import { formatDate, getTruckMeta } from '../lib/format';

export const AdminOverviewPage: React.FC = () => {
  const { data: stats } = useQuery({
    queryKey: ['admin-statistics'],
    queryFn: () => apiRequest<StatisticsPayload>('/api/admin/statistics', { scope: 'admin' }),
  });

  const { data: board } = useQuery({
    queryKey: ['admin-board-preview'],
    queryFn: () => apiRequest<BoardPayload>('/api/cargos/board'),
  });

  const ov = stats?.overview;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#17143D]">Boshqaruv Paneli</h1>
          <p className="text-sm text-[#77749A]">MMSh Logistika tizimining umumiy holati</p>
        </div>
        <Link to="/admin/settings" className="btn-purple text-xs">
          <BellRing className="h-4 w-4" />
          <span>Eslatmalarni sozlash</span>
        </Link>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="venus-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[#77749A]">Aktual yuklar</span>
            <Package className="h-5 w-5 text-[#6335F5]" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-[#17143D]">{ov?.activeCargos ?? 0}</p>
        </div>

        <div className="venus-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[#77749A]">Bugungi yuklar</span>
            <CalendarPlus className="h-5 w-5 text-[#6335F5]" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-[#17143D]">{ov?.todayCargos ?? 0}</p>
        </div>

        <div className="venus-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[#77749A]">Arxivdagi yuklar</span>
            <Archive className="h-5 w-5 text-[#20D997]" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-[#17143D]">{ov?.closedCargos ?? 0}</p>
        </div>

        <div className="venus-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[#77749A]">Foydalanuvchilar</span>
            <Users className="h-5 w-5 text-[#6335F5]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-[#17143D]">{ov?.totalUsers ?? 0}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
              <Wifi className="h-3 w-3" />
              {ov?.onlineUsers ?? 0} onlayn
            </span>
          </div>
        </div>
      </div>

      {/* Recent Active Cargos */}
      <div className="venus-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-[#17143D]">So‘nggi aktual yuklar</h2>
          <Link
            to="/admin/cargos"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#6335F5] hover:underline"
          >
            <span>Barchasini boshqarish</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#6335F5]/10 text-xs font-bold uppercase text-[#77749A]">
                <th className="py-2.5 pr-4">ID</th>
                <th className="py-2.5 pr-4">Yo‘nalish</th>
                <th className="py-2.5 pr-4">Yuk turi</th>
                <th className="py-2.5 pr-4">Mashina</th>
                <th className="py-2.5 pr-4">Yuklash</th>
                <th className="py-2.5">Dispetcher</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#6335F5]/8">
              {(board?.cargos || []).slice(0, 6).map((c) => {
                const truck = getTruckMeta(c.truckType);
                return (
                  <tr key={c.id} className="hover:bg-[#F8F8FF]">
                    <td className="py-3 pr-4 font-extrabold text-[#6335F5]">{c.code}</td>
                    <td className="py-3 pr-4 font-bold">
                      {c.origin} → {c.destination}
                    </td>
                    <td className="py-3 pr-4 text-[#77749A]">{c.cargoType}</td>
                    <td className="py-3 pr-4">
                      <span className={`rounded-lg border px-2 py-0.5 text-xs font-bold ${truck.badgeClass}`}>
                        {truck.label}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs font-semibold">{formatDate(c.loadingDate)}</td>
                    <td className="py-3 text-xs font-semibold">
                      {c.owner.firstName} {c.owner.lastName ?? ''}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
