import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Archive, MapPin, Search } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatDateTime, getTruckMeta, TRUCK_TYPES } from '../lib/format';
import { CargoArchiveItem } from '../types';
import { useTelegramAuth } from './TelegramAuthContext';

export const MiniAppArchivePage: React.FC = () => {
  const { user } = useTelegramAuth();
  const [search, setSearch] = useState('');
  const [truckType, setTruckType] = useState('');
  const [onlyMine, setOnlyMine] = useState(true);

  const { data, isLoading } = useQuery({
    queryKey: ['miniapp-archive', user?.id, search, truckType, onlyMine],
    enabled: Boolean(user?.id),
    queryFn: () => {
      const params = new URLSearchParams();
      if (onlyMine) params.set('onlyMine', 'true');
      if (search.trim()) params.set('search', search.trim());
      if (truckType) params.set('truckType', truckType);
      return apiRequest<{ items: CargoArchiveItem[] }>(`/api/archive?${params.toString()}`, {
        scope: 'miniapp',
      });
    },
  });

  const items = data?.items || [];

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold text-[#17143D]">Yuklar arxivi</h1>
        <p className="text-xs text-[#77749A]">
          {onlyMine ? 'Faqat siz yopgan yuklar arxivi' : 'Kompaniyaning barcha yopilgan yuklari'}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F2EFFF] p-1">
        <button
          onClick={() => setOnlyMine(true)}
          className={`rounded-xl py-2 text-xs font-bold transition-all ${
            onlyMine ? 'bg-white text-[#6335F5] shadow-sm' : 'text-[#77749A]'
          }`}
        >
          Mening arxivim
        </button>
        <button
          onClick={() => setOnlyMine(false)}
          className={`rounded-xl py-2 text-xs font-bold transition-all ${
            !onlyMine ? 'bg-white text-[#6335F5] shadow-sm' : 'text-[#77749A]'
          }`}
        >
          Umumiy arxiv
        </button>
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#77749A]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ID, yo‘nalish, yuk turi..."
            className="venus-input pl-9"
          />
        </div>
        <select
          value={truckType}
          onChange={(e) => setTruckType(e.target.value)}
          className="venus-input w-28"
        >
          <option value="">Barchasi</option>
          {TRUCK_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-sm text-[#77749A]">Yuklanmoqda...</div>
      ) : items.length === 0 ? (
        <div className="venus-card p-8 text-center">
          <Archive className="mx-auto h-10 w-10 text-[#77749A]/50" />
          <p className="mt-3 text-sm font-semibold text-[#17143D]">Arxiv bo‘sh</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const truck = getTruckMeta(item.truckType);
            return (
              <div key={item.id} className="venus-card p-4">
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-[#F2EFFF] px-2.5 py-1 text-xs font-extrabold text-[#6335F5]">
                    {item.cargoCode}
                  </span>
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${truck.badgeClass}`}>
                    {truck.label}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5 text-sm font-bold text-[#17143D]">
                  <MapPin className="h-4 w-4 text-[#20D997]" />
                  <span>
                    {item.origin} → {item.destination}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#77749A]">
                  {item.cargoType} • {item.weight} • {item.ownerName}
                  {item.price ? ` • ${item.price}` : ''}
                </p>
                <div className="mt-2.5 flex items-center justify-between border-t border-[#6335F5]/10 pt-2 text-[11px] text-[#77749A]">
                  <span>Yopilgan: {formatDateTime(item.closedAt)}</span>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                    CLOSED
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};
