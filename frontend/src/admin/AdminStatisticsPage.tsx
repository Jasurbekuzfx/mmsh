import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, BarChart3, MapPin, ShieldCheck, Truck, Users } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { AuditLogItem, StatisticsPayload } from '../types';
import { formatDateTime, getTruckMeta } from '../lib/format';

export const AdminStatisticsPage: React.FC = () => {
  const [auditSearch, setAuditSearch] = useState('');

  const { data: stats } = useQuery({
    queryKey: ['admin-statistics'],
    queryFn: () => apiRequest<StatisticsPayload>('/api/admin/statistics', { scope: 'admin' }),
  });

  const { data: auditData } = useQuery({
    queryKey: ['admin-audit-logs', auditSearch],
    queryFn: () => {
      const params = new URLSearchParams();
      if (auditSearch.trim()) params.set('search', auditSearch.trim());
      return apiRequest<{ logs: AuditLogItem[] }>(`/api/admin/audit-logs?${params.toString()}`, {
        scope: 'admin',
      });
    },
  });

  const maxDaily = Math.max(1, ...(stats?.dailyTrend.map((d) => d.created) || [1]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#17143D]">Statistika va Audit Logs</h1>
        <p className="text-sm text-[#77749A]">
          Yuklar dinamikasi, dispetcherlar reytingi va tizim harakatlari jurnali
        </p>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 7-Day Activity Bar Chart */}
        <div className="venus-card p-5">
          <div className="mb-4 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#6335F5]" />
            <h2 className="text-base font-extrabold text-[#17143D]">Oxirgi 7 kunlik yuklar</h2>
          </div>
          <div className="flex h-48 items-end justify-between gap-2 pt-4">
            {(stats?.dailyTrend || []).map((day) => {
              const pct = Math.max(8, Math.round((day.created / maxDaily) * 100));
              return (
                <div key={day.date} className="flex flex-1 flex-col items-center gap-2">
                  <span className="text-xs font-extrabold text-[#6335F5]">{day.created}</span>
                  <div className="flex h-32 w-full items-end justify-center">
                    <div
                      style={{ height: `${pct}%` }}
                      className="w-full max-w-[36px] rounded-t-xl bg-gradient-to-t from-[#6335F5] to-[#8C6BFF] transition-all"
                    />
                  </div>
                  <span className="text-[10px] font-bold text-[#77749A]">{day.date.slice(5)}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Truck Types & Top Routes */}
        <div className="venus-card space-y-5 p-5">
          <div>
            <div className="mb-3 flex items-center gap-2">
              <Truck className="h-5 w-5 text-[#6335F5]" />
              <h2 className="text-base font-extrabold text-[#17143D]">Mashina turlari bo‘yicha</h2>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(stats?.byTruckType || []).map((item) => {
                const meta = getTruckMeta(item.truckType);
                return (
                  <div key={item.truckType} className="rounded-2xl bg-[#F8F8FF] p-3 text-center">
                    <span className={`inline-block rounded-lg border px-2 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                    <p className="mt-2 text-2xl font-extrabold text-[#17143D]">{item.count}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-2.5 flex items-center gap-2">
              <MapPin className="h-5 w-5 text-[#20D997]" />
              <h3 className="text-sm font-extrabold text-[#17143D]">Eng faol yo‘nalishlar</h3>
            </div>
            <div className="space-y-1.5">
              {(stats?.topRoutes || []).slice(0, 4).map((r) => (
                <div
                  key={r.route}
                  className="flex items-center justify-between rounded-xl bg-[#F8F8FF] px-3 py-2 text-xs font-bold"
                >
                  <span className="text-[#17143D]">{r.route}</span>
                  <span className="rounded-lg bg-[#F2EFFF] px-2 py-0.5 text-[#6335F5]">
                    {r.count} ta
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Top Dispatchers */}
      <div className="venus-card p-5">
        <div className="mb-4 flex items-center gap-2">
          <Users className="h-5 w-5 text-[#6335F5]" />
          <h2 className="text-base font-extrabold text-[#17143D]">Dispetcherlar faolligi</h2>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(stats?.topDispatchers || []).slice(0, 8).map((d, idx) => (
            <div
              key={d.id}
              className="flex items-center justify-between rounded-2xl border border-[#6335F5]/10 bg-[#F8F8FF] p-3.5"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F2EFFF] text-xs font-extrabold text-[#6335F5]">
                  #{idx + 1}
                </span>
                <div>
                  <p className="text-sm font-bold text-[#17143D]">{d.name}</p>
                  {d.username && <p className="text-[11px] text-[#77749A]">@{d.username}</p>}
                </div>
              </div>
              <span className="text-base font-extrabold text-[#6335F5]">{d.cargoCount}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Audit Logs Table */}
      <div className="venus-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#6335F5]/10 p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#6335F5]" />
            <h2 className="text-base font-extrabold text-[#17143D]">Audit Logs (Xavfsizlik jurnali)</h2>
          </div>
          <input
            type="text"
            value={auditSearch}
            onChange={(e) => setAuditSearch(e.target.value)}
            placeholder="Foydalanuvchi yoki harakat..."
            className="venus-input w-64 py-2 text-xs"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#6335F5]/10 bg-[#F2EFFF]/60 font-extrabold uppercase text-[#77749A]">
                <th className="px-4 py-3">Vaqt</th>
                <th className="px-4 py-3">Foydalanuvchi</th>
                <th className="px-4 py-3">Harakat</th>
                <th className="px-4 py-3">Obyekt</th>
                <th className="px-4 py-3">Tafsilotlar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#6335F5]/8">
              {(auditData?.logs || []).map((log) => (
                <tr key={log.id} className="hover:bg-[#F8F8FF]">
                  <td className="whitespace-nowrap px-4 py-3 text-[#77749A]">
                    {formatDateTime(log.createdAt)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-bold text-[#17143D]">
                    {log.actorName}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#F2EFFF] px-2 py-0.5 font-extrabold text-[#6335F5]">
                      <Activity className="h-3 w-3" />
                      {log.action}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#77749A]">
                    {log.entityType}
                  </td>
                  <td className="max-w-md truncate px-4 py-3 font-mono text-[11px] text-[#77749A]">
                    {log.details ? JSON.stringify(log.details) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
