import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Calendar, Clock, Minimize2, Package, Phone, Scale, Truck } from 'lucide-react';
import { Cargo } from '../types';
import { formatDate, formatTime, getCargoTruckTypes, getTruckMeta } from '../lib/format';

interface FullscreenCargoGridProps {
  cargos: Cargo[];
  recentNewIds: Set<string>;
  isLoading: boolean;
  onExitFullscreen: () => void;
}

export const FullscreenCargoGrid: React.FC<FullscreenCargoGridProps> = ({
  cargos,
  recentNewIds,
  isLoading,
  onExitFullscreen,
}) => {
  // Strictly deduplicate by cargo.id to guarantee no duplicates across toggles/reconnects
  const uniqueCargos = useMemo(() => {
    const seen = new Set<string>();
    return cargos.filter((c) => {
      if (seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });
  }, [cargos]);

  return (
    <div className="min-h-screen w-full bg-[#F8F8FF] p-3">
      {isLoading && uniqueCargos.length === 0 ? (
        <div className="flex min-h-[90vh] items-center justify-center text-sm font-semibold text-[#77749A]">
          Yuklar yuklanmoqda...
        </div>
      ) : uniqueCargos.length === 0 ? (
        <div className="flex min-h-[90vh] flex-col items-center justify-center text-center">
          <Package className="h-12 w-12 text-[#6335F5]/40" />
          <p className="mt-3 text-base font-bold text-[#17143D]">Hozircha aktual yuklar yo‘q</p>
          <p className="mt-1 text-xs text-[#77749A]">
            Yangi yuk joylashtirilishi bilan shu yerda avtomatik paydo bo‘ladi
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          <AnimatePresence initial={false}>
            {uniqueCargos.map((cargo) => {
              const trucks = getCargoTruckTypes(cargo).map(getTruckMeta);
              const isNew = recentNewIds.has(cargo.id);

              return (
                <motion.article
                  key={cargo.id}
                  layout
                  initial={{ opacity: 0, scale: 0.92, y: -10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
                  transition={{ duration: 0.25 }}
                  className={`relative flex flex-col justify-between rounded-2xl border bg-white p-3 shadow-venus transition-all ${
                    isNew
                      ? 'border-[#6335F5] ring-2 ring-[#6335F5]/40 bg-[#F2EFFF]/40'
                      : 'border-[#6335F5]/12 hover:border-[#6335F5]/30'
                  }`}
                >
                  {/* Top Row: ID + ACTIVE badge */}
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#F2EFFF] px-2 py-0.5 text-[11px] font-extrabold text-[#6335F5]">
                      {isNew && (
                        <span className="h-1.5 w-1.5 animate-ping rounded-full bg-[#6335F5]" />
                      )}
                      {cargo.code}
                    </span>

                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#20D997]" />
                      ACTIVE
                    </span>
                  </div>

                  {/* Route */}
                  <div className="mt-2">
                    <h3
                      className="truncate text-[14px] font-extrabold leading-snug text-[#17143D]"
                      title={`${cargo.origin} → ${cargo.destination}`}
                    >
                      {cargo.origin} <span className="text-[#6335F5]">→</span> {cargo.destination}
                    </h3>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p
                        className="truncate text-[12px] font-semibold text-[#77749A]"
                        title={cargo.cargoType}
                      >
                        {cargo.cargoType}
                      </p>
                      <span
                        className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#F2EFFF] px-1.5 py-0.5 text-[11px] font-bold text-[#6335F5]"
                        title="Yuklash sanasi"
                      >
                        <Calendar className="h-3 w-3 shrink-0" />
                        <span>{formatDate(cargo.loadingDate)}</span>
                      </span>
                    </div>
                  </div>

                  {/* Specs: Truck Types + Weight + Optional Price */}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {trucks.map((truck) => (
                      <span
                        key={truck.value}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${truck.badgeClass}`}
                      >
                        <Truck className="h-3 w-3" />
                        {truck.label}
                      </span>
                    ))}

                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#F8F8FF] px-2 py-0.5 text-[11px] font-bold text-[#17143D] border border-[#6335F5]/10">
                      <Scale className="h-3 w-3 text-[#6335F5]" />
                      {cargo.weight}
                    </span>

                    {cargo.price && (
                      <span className="inline-flex rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700">
                        {cargo.price}
                      </span>
                    )}
                  </div>

                  {/* Footer: Phone + Full Date & Time (never truncated) */}
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-[#6335F5]/10 pt-2 text-[11px]">
                    <span className="inline-flex min-w-0 items-center gap-1 font-bold text-[#17143D]">
                      <Phone className="h-3 w-3 shrink-0 text-[#6335F5]" />
                      <span className="whitespace-nowrap">{cargo.phone}</span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold text-[#77749A]">
                      <Clock className="h-3 w-3 shrink-0 text-[#77749A]" />
                      <span>
                        {formatTime(cargo.createdAt)} · {formatDate(cargo.createdAt)}
                      </span>
                    </span>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Subtle corner exit button (appears clearly on hover; ESC also exits) */}
      <button
        onClick={onExitFullscreen}
        title="Fullscreen rejimidan chiqish (ESC)"
        className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-1.5 rounded-xl bg-white/80 px-3 py-2 text-xs font-bold text-[#6335F5] shadow-venus border border-[#6335F5]/15 opacity-30 hover:opacity-100 backdrop-blur-md transition-opacity"
      >
        <Minimize2 className="h-4 w-4" />
        <span>ESC</span>
      </button>
    </div>
  );
};
