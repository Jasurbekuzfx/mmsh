import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BellRing, Clock, MapPin, Phone, Scale, Truck, User as UserIcon } from 'lucide-react';
import { SpotlightPayload } from '../types';
import { formatDateTime, getCargoTruckTypes, getTruckMeta } from '../lib/format';

interface CargoSpotlightOverlayProps {
  spotlight: SpotlightPayload | null;
}

export const CargoSpotlightOverlay: React.FC<CargoSpotlightOverlayProps> = ({ spotlight }) => {
  const [remainingSec, setRemainingSec] = useState(20);

  useEffect(() => {
    if (!spotlight) return;

    const updateTimer = () => {
      const diffMs = new Date(spotlight.endsAt).getTime() - Date.now();
      const secs = Math.max(0, Math.ceil(diffMs / 1000));
      setRemainingSec(secs);
    };

    updateTimer();
    const id = setInterval(updateTimer, 200);
    return () => clearInterval(id);
  }, [spotlight]);

  const isVisible = Boolean(spotlight && remainingSec > 0);
  const cargo = spotlight?.cargo;
  const truckLabel = cargo
    ? getCargoTruckTypes(cargo)
        .map((t) => getTruckMeta(t).label)
        .join(' / ')
    : null;
  const ownerName = cargo
    ? `${cargo.owner.firstName} ${cargo.owner.lastName ?? ''}`.trim()
    : '';
  const totalSec = spotlight?.durationSeconds || 10;
  const progressPct = Math.max(0, Math.min(100, (remainingSec / totalSec) * 100));

  return (
    <AnimatePresence>
      {isVisible && spotlight && cargo && truckLabel && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8">
          {/* Light translucent dim so surrounding cargos remain clearly visible */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="absolute inset-0 bg-[#17143D]/22 backdrop-blur-[2px]"
          />

          {/* Enlarged Center Spotlight Card with Purple Gradient Border & Soft Glow */}
          <motion.div
            key={cargo.id}
            initial={{ opacity: 0, scale: 0.72, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.75, y: 18 }}
            transition={{ type: 'spring', stiffness: 280, damping: 24 }}
            className="relative z-10 w-full max-w-2xl rounded-[28px] bg-gradient-to-br from-[#6335F5] via-[#916BFF] to-[#4820D8] p-[3.5px] shadow-[0_0_70px_rgba(99,53,245,0.45)]"
          >
            {/* Subtle animated pulse aura */}
            <motion.div
              animate={{ opacity: [0.35, 0.7, 0.35], scale: [1, 1.015, 1] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute -inset-2 -z-10 rounded-[34px] bg-gradient-to-r from-[#6335F5]/40 via-[#20D997]/25 to-[#4820D8]/40 blur-xl"
            />

            <div className="rounded-[25px] bg-white p-6 sm:p-7">
              {/* Top Row: Spotlight Label + Big Cargo ID + Countdown Timer */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#6335F5] to-[#4820D8] px-4 py-1.5 text-base font-extrabold tracking-wide text-white shadow-purple-glow">
                    <BellRing className="h-4 w-4 animate-bounce text-[#20D997]" />
                    {cargo.code}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700">
                    <span className="h-2 w-2 animate-ping rounded-full bg-[#20D997]" />
                    ACTIVE
                  </span>
                </div>

                {/* 10 -> 1 Countdown Timer */}
                <div className="flex items-center gap-2.5">
                  {spotlight.queueLength > 0 && (
                    <span className="rounded-xl bg-[#F2EFFF] px-2.5 py-1 text-xs font-bold text-[#6335F5]">
                      Navbatda: +{spotlight.queueLength}
                    </span>
                  )}
                  <div className="flex h-12 min-w-[52px] items-center justify-center rounded-2xl bg-[#F2EFFF] px-3 font-mono text-2xl font-extrabold text-[#6335F5] border border-[#6335F5]/20">
                    {remainingSec}
                  </div>
                </div>
              </div>

              {/* Countdown Progress Bar */}
              <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#F2EFFF]">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-[#6335F5] to-[#20D997]"
                  animate={{ width: `${progressPct}%` }}
                  transition={{ duration: 0.2, ease: 'linear' }}
                />
              </div>

              {/* Route Headline */}
              <div className="mt-5">
                <div className="flex items-center gap-2.5 text-2xl font-extrabold tracking-tight text-[#17143D] sm:text-3xl">
                  <MapPin className="h-7 w-7 shrink-0 text-[#6335F5]" />
                  <span>
                    {cargo.origin} <span className="text-[#6335F5]">→</span> {cargo.destination}
                  </span>
                </div>
                <p className="mt-1.5 text-base font-bold text-[#77749A]">
                  {cargo.cargoType}
                  {cargo.description ? ` — ${cargo.description}` : ''}
                </p>
              </div>

              {/* Core Specs Grid */}
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl bg-[#F8F8FF] p-3 border border-[#6335F5]/10">
                  <span className="flex items-center gap-1 text-[11px] font-bold uppercase text-[#77749A]">
                    <Truck className="h-3.5 w-3.5 text-[#6335F5]" />
                    Mashina
                  </span>
                  <p className="mt-1 text-sm font-extrabold text-[#17143D]">{truckLabel}</p>
                </div>

                <div className="rounded-2xl bg-[#F8F8FF] p-3 border border-[#6335F5]/10">
                  <span className="flex items-center gap-1 text-[11px] font-bold uppercase text-[#77749A]">
                    <Scale className="h-3.5 w-3.5 text-[#6335F5]" />
                    Og‘irligi
                  </span>
                  <p className="mt-1 text-sm font-extrabold text-[#17143D]">
                    {cargo.weight} {cargo.volume ? `• ${cargo.volume}` : ''}
                  </p>
                </div>

                <div className="rounded-2xl bg-emerald-50/70 p-3 border border-emerald-200/80">
                  <span className="text-[11px] font-bold uppercase text-emerald-700/80">Narxi</span>
                  <p className="mt-1 text-sm font-extrabold text-emerald-700">
                    {cargo.price || 'Kelishiladi'}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#F2EFFF]/70 p-3 border border-[#6335F5]/15">
                  <span className="flex items-center gap-1 text-[11px] font-bold uppercase text-[#6335F5]">
                    <Phone className="h-3.5 w-3.5" />
                    Telefon
                  </span>
                  <p className="mt-1 text-sm font-extrabold text-[#17143D]">{cargo.phone}</p>
                </div>
              </div>

              {/* Footer: Dispatcher + Posted Time */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#6335F5]/10 pt-4 text-sm">
                <div className="flex items-center gap-2 font-bold text-[#17143D]">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F2EFFF] text-[#6335F5]">
                    <UserIcon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="leading-tight">{ownerName}</p>
                    {cargo.owner.username && (
                      <p className="text-xs font-medium text-[#77749A]">@{cargo.owner.username}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 rounded-xl bg-[#F8F8FF] px-3 py-1.5 text-xs font-bold text-[#77749A]">
                  <Clock className="h-4 w-4 text-[#6335F5]" />
                  <span>Joylashtirilgan: {formatDateTime(cargo.createdAt)}</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
