import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, Search, Trash2 } from 'lucide-react';
import { apiRequest, downloadArchiveExcel } from '../lib/api';
import { formatDateTime, getTruckMeta, TRUCK_TYPES } from '../lib/format';
import { CargoArchiveItem } from '../types';
import { ConfirmModal } from '../components/ConfirmModal';

export const AdminArchivePage: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [truckType, setTruckType] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [exporting, setExporting] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<CargoArchiveItem | null>(null);

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/archive/${id}`, { method: 'DELETE', scope: 'admin' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-archive'] });
      setDeletingTarget(null);
    },
  });

  const { data, isLoading } = useQuery({
    queryKey: ['admin-archive', search, truckType, fromDate, toDate],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (truckType) params.set('truckType', truckType);
      if (fromDate) params.set('fromDate', fromDate);
      if (toDate) params.set('toDate', toDate);
      return apiRequest<{ items: CargoArchiveItem[] }>(`/api/archive?${params.toString()}`, {
        scope: 'admin',
      });
    },
  });

  const handleExport = async () => {
    setExporting(true);
    try {
      const params: Record<string, string> = {};
      if (search.trim()) params.search = search.trim();
      if (truckType) params.truckType = truckType;
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;
      await downloadArchiveExcel(params);
    } finally {
      setExporting(false);
    }
  };

  const items = data?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#17143D]">Yuklar arxivi</h1>
          <p className="text-sm text-[#77749A]">
            Barcha yopilgan yuklar doimiy saqlanadi (avtomatik o‘chirilmaydi)
          </p>
        </div>
        <button onClick={handleExport} disabled={exporting} className="btn-mint text-xs">
          <FileSpreadsheet className="h-4 w-4" />
          <span>{exporting ? 'Yuklanmoqda...' : 'Excel (.xlsx) eksport'}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="venus-card grid grid-cols-1 gap-3 p-4 md:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#77749A]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ID, yo‘nalish, dispetcher..."
            className="venus-input pl-10"
          />
        </div>
        <select value={truckType} onChange={(e) => setTruckType(e.target.value)} className="venus-input">
          <option value="">Barcha mashinalar</option>
          {TRUCK_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="venus-input"
          title="Boshlanish sanasi"
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="venus-input"
          title="Tugash sanasi"
        />
      </div>

      {/* Archive Table */}
      <div className="venus-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#6335F5]/10 bg-[#F2EFFF]/60 text-xs font-extrabold uppercase text-[#77749A]">
                <th className="px-4 py-3.5">Yuk ID</th>
                <th className="px-4 py-3.5">Yo‘nalish</th>
                <th className="px-4 py-3.5">Yuk turi</th>
                <th className="px-4 py-3.5">Mashina turi</th>
                <th className="px-4 py-3.5">Og‘irligi</th>
                <th className="px-4 py-3.5">Narxi</th>
                <th className="px-4 py-3.5">Joylashtirgan</th>
                <th className="px-4 py-3.5">Joylashtirilgan vaqt</th>
                <th className="px-4 py-3.5">Yopilgan vaqt</th>
                <th className="px-4 py-3.5 text-right">Amal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#6335F5]/8">
              {isLoading ? (
                <tr>
                  <td colSpan={10} className="px-6 py-12 text-center text-[#77749A]">
                    Yuklanmoqda...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-6 py-12 text-center text-[#77749A]">
                    Arxivda ma‘lumot topilmadi
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const truck = getTruckMeta(item.truckType);
                  return (
                    <tr key={item.id} className="hover:bg-[#F8F8FF]">
                      <td className="px-4 py-3.5 font-extrabold text-[#6335F5]">{item.cargoCode}</td>
                      <td className="px-4 py-3.5 font-bold text-[#17143D]">
                        {item.origin} → {item.destination}
                      </td>
                      <td className="px-4 py-3.5 text-[#77749A]">{item.cargoType}</td>
                      <td className="px-4 py-3.5">
                        <span className={`rounded-lg border px-2.5 py-0.5 text-xs font-bold ${truck.badgeClass}`}>
                          {truck.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-semibold">{item.weight}</td>
                      <td className="px-4 py-3.5 font-bold text-emerald-700">
                        {item.price || 'Kelishiladi'}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-[#17143D]">{item.ownerName}</p>
                        <p className="text-[11px] text-[#77749A]">Yopdi: {item.closedByName}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#77749A]">
                        {formatDateTime(item.postedAt)}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold text-emerald-700">
                        {formatDateTime(item.closedAt)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          onClick={() => setDeletingTarget(item)}
                          title="Arxivdan o‘chirish"
                          className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-100 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>O‘chirish</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deletingTarget)}
        title="Arxiv yozuvini o‘chirish"
        description={
          deletingTarget
            ? `${deletingTarget.cargoCode} (${deletingTarget.origin} → ${deletingTarget.destination}) yozuvini arxivdan butunlay o‘chirmoqchimisiz?`
            : ''
        }
        confirmLabel="Ha, o‘chirish"
        danger={true}
        loading={deleteMutation.isPending}
        onCancel={() => setDeletingTarget(null)}
        onConfirm={() => deletingTarget && deleteMutation.mutate(deletingTarget.id)}
      />
    </div>
  );
};
