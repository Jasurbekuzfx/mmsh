import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, MapPin, PackagePlus, Scale, Sparkles, Truck, X } from 'lucide-react';
import { getTruckMeta } from '../lib/format';
import { TruckType } from '../types';

export interface CelebrationEvent {
  eventId: string;
  type: 'created' | 'closed';
  code: string;
  origin: string;
  destination: string;
  cargoType?: string;
  truckType?: TruckType;
  weight?: string;
  price?: string | null;
  startedAt: number;
  durationMs: number;
}

interface CargoCelebrationOverlayProps {
  event: CelebrationEvent | null;
  onClose?: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  decay: number;
  gravity: number;
  rotation: number;
  vRot: number;
  shape: 'rect' | 'circle' | 'spark';
}

const CREATED_COLORS = ['#6335F5', '#8C6BFF', '#20D997', '#FFFFFF', '#A78BFA', '#34D399'];
const CLOSED_COLORS = ['#F59E0B', '#FCD34D', '#FBBF24', '#20D997', '#6335F5', '#FFFFFF'];

/**
 * Pure visual Canvas fireworks & confetti backdrop (100% silent, z-10 behind the card).
 */
const CelebrationCanvas: React.FC<{ mode: 'created' | 'closed' }> = ({ mode }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = mode === 'closed' ? CLOSED_COLORS : CREATED_COLORS;
    const particles: Particle[] = [];
    let animId = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const spawnFirework = (cx: number, cy: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const speed = (mode === 'closed' ? 3.5 : 2.6) + Math.random() * (mode === 'closed' ? 6.5 : 4.5);
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 3 + Math.random() * 4,
          color: palette[Math.floor(Math.random() * palette.length)],
          alpha: 1,
          decay: 0.011 + Math.random() * 0.009,
          gravity: 0.06,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.18,
          shape: Math.random() > 0.45 ? 'spark' : 'circle',
        });
      }
    };

    const spawnConfettiBatch = (count: number) => {
      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * canvas.width,
          y: -15 - Math.random() * 140,
          vx: (Math.random() - 0.5) * 2.2,
          vy: 2.0 + Math.random() * 3.0,
          size: 6 + Math.random() * 6,
          color: palette[Math.floor(Math.random() * palette.length)],
          alpha: 0.95,
          decay: 0.0025 + Math.random() * 0.002,
          gravity: 0.025,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.15,
          shape: 'rect',
        });
      }
    };

    // Initial perimeter bursts (positioned around left/right/top edges so card text stays crystal clear)
    const triggerPerimeterBursts = () => {
      const w = canvas.width;
      const h = canvas.height;
      const spots =
        mode === 'closed'
          ? [
              [w * 0.14, h * 0.24],
              [w * 0.86, h * 0.24],
              [w * 0.12, h * 0.72],
              [w * 0.88, h * 0.72],
              [w * 0.5, h * 0.12],
            ]
          : [
              [w * 0.16, h * 0.25],
              [w * 0.84, h * 0.25],
              [w * 0.18, h * 0.76],
              [w * 0.82, h * 0.76],
            ];
      const spot = spots[Math.floor(Math.random() * spots.length)];
      spawnFirework(spot[0], spot[1], mode === 'closed' ? 46 : 30);
    };

    spawnConfettiBatch(mode === 'closed' ? 75 : 50);
    triggerPerimeterBursts();
    triggerPerimeterBursts();

    const burstTimer = window.setInterval(() => {
      triggerPerimeterBursts();
      spawnConfettiBatch(mode === 'closed' ? 24 : 16);
    }, mode === 'closed' ? 950 : 1250);

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= 0.99;
        p.rotation += p.vRot;
        p.alpha -= p.decay;

        if (p.alpha <= 0 || p.y > canvas.height + 40) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === 'rect') {
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.6);
        } else if (p.shape === 'spark') {
          ctx.beginPath();
          ctx.roundRect(-p.size, -1.5, p.size * 2, 3, 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      window.clearInterval(burstTimer);
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [mode]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-10 h-full w-full"
    />
  );
};

export const CargoCelebrationOverlay: React.FC<CargoCelebrationOverlayProps> = ({
  event,
  onClose,
}) => {
  const [remainingSec, setRemainingSec] = useState(20);

  useEffect(() => {
    if (!event) return;
    const endsAt = event.startedAt + event.durationMs;

    const tick = () => {
      const diff = endsAt - Date.now();
      setRemainingSec(Math.max(0, Math.ceil(diff / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [event]);

  const isClosed = event?.type === 'closed';
  const truck = event?.truckType ? getTruckMeta(event.truckType) : null;
  const totalSec = event ? Math.round(event.durationMs / 1000) : 10;
  const progressPct = Math.max(0, Math.min(100, (remainingSec / totalSec) * 100));

  return (
    <AnimatePresence>
      {event && (
        <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-8">
          {/* Soft backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-0 bg-[#17143D]/28 backdrop-blur-[2px]"
          />

          {/* Fireworks & Confetti Canvas strictly BEHIND the card (z-10) */}
          <CelebrationCanvas mode={event.type} />

          {/* Center Celebration Card (z-20 so fireworks never cover text) */}
          <motion.div
            key={event.eventId}
            initial={{ opacity: 0, scale: 0.6, y: 28 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.72, y: -16 }}
            transition={{ type: 'spring', stiffness: 260, damping: 22 }}
            className={`pointer-events-auto relative z-20 w-full max-w-xl rounded-[30px] p-[3.5px] ${
              isClosed
                ? 'bg-gradient-to-br from-[#F59E0B] via-[#20D997] to-[#6335F5] shadow-[0_0_80px_rgba(245,158,11,0.42)]'
                : 'bg-gradient-to-br from-[#6335F5] via-[#20D997] to-[#4820D8] shadow-[0_0_80px_rgba(99,53,245,0.45)]'
            }`}
          >
            {/* Outer soft pulse glow */}
            <motion.div
              animate={{ opacity: [0.35, 0.75, 0.35], scale: [1, 1.02, 1] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
              className={`pointer-events-none absolute -inset-3 -z-10 rounded-[36px] blur-2xl ${
                isClosed
                  ? 'bg-gradient-to-r from-amber-400/45 via-emerald-400/35 to-[#6335F5]/40'
                  : 'bg-gradient-to-r from-[#6335F5]/45 via-[#20D997]/35 to-[#4820D8]/45'
              }`}
            />

            <div className="rounded-[27px] bg-white p-6 sm:p-8 text-center">
              {/* Top Celebration Pill + Timer */}
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-md ${
                    isClosed
                      ? 'bg-gradient-to-r from-amber-500 to-emerald-500'
                      : 'bg-gradient-to-r from-[#6335F5] to-[#20D997]'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{isClosed ? 'YUK MUVAFFAQIYATLI YOPILDI!' : 'YANGI YUK QO‘SHILDI!'}</span>
                </span>

                <div className="flex items-center gap-2">
                  <span className="inline-flex h-10 min-w-[44px] items-center justify-center rounded-xl bg-[#F2EFFF] px-2.5 font-mono text-lg font-extrabold text-[#6335F5] border border-[#6335F5]/15">
                    {remainingSec}s
                  </span>
                  {onClose && (
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Oynani yopish"
                      title="Yopish"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#6335F5]/15 bg-[#F8F8FF] text-[#77749A] transition-colors hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Progress bar */}
              <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#F2EFFF]">
                <motion.div
                  className={`h-full rounded-full ${
                    isClosed
                      ? 'bg-gradient-to-r from-amber-400 via-[#20D997] to-[#6335F5]'
                      : 'bg-gradient-to-r from-[#6335F5] to-[#20D997]'
                  }`}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ duration: 0.2, ease: 'linear' }}
                />
              </div>

              {/* Emblem Icon + Cargo ID */}
              <div className="mt-5 flex flex-col items-center">
                <div
                  className={`flex h-16 w-16 items-center justify-center rounded-3xl text-white shadow-lg ${
                    isClosed
                      ? 'bg-gradient-to-br from-amber-400 via-emerald-500 to-[#6335F5]'
                      : 'bg-gradient-to-br from-[#6335F5] to-[#20D997]'
                  }`}
                >
                  {isClosed ? (
                    <CheckCircle2 className="h-9 w-9" />
                  ) : (
                    <PackagePlus className="h-9 w-9" />
                  )}
                </div>

                <span className="mt-3 rounded-xl bg-[#F2EFFF] px-4 py-1 text-sm font-extrabold tracking-wide text-[#6335F5]">
                  {event.code}
                </span>
              </div>

              {/* Route Headline */}
              <div className="mt-4 flex items-center justify-center gap-2 text-2xl font-extrabold tracking-tight text-[#17143D] sm:text-3xl">
                <MapPin className={`h-7 w-7 shrink-0 ${isClosed ? 'text-amber-500' : 'text-[#6335F5]'}`} />
                <span>
                  {event.origin}{' '}
                  <span className={isClosed ? 'text-emerald-500' : 'text-[#6335F5]'}>→</span>{' '}
                  {event.destination}
                </span>
              </div>

              {/* Details for NEW CARGO vs Subtitle for CLOSED CARGO */}
              {isClosed ? (
                <p className="mt-3 text-base font-bold text-emerald-700">
                  Yana bir yuk muvaffaqiyatli yopildi!
                </p>
              ) : (
                <div className="mt-5 grid grid-cols-3 gap-2.5 text-left">
                  <div className="rounded-2xl bg-[#F8F8FF] p-3 border border-[#6335F5]/10">
                    <span className="text-[10px] font-bold uppercase text-[#77749A]">Yuk turi</span>
                    <p className="mt-0.5 truncate text-xs font-extrabold text-[#17143D]">
                      {event.cargoType || '—'}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#F8F8FF] p-3 border border-[#6335F5]/10">
                    <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#77749A]">
                      <Truck className="h-3 w-3 text-[#6335F5]" />
                      Transport
                    </span>
                    <p className="mt-0.5 text-xs font-extrabold text-[#17143D]">
                      {truck?.label || event.truckType || '—'}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#F8F8FF] p-3 border border-[#6335F5]/10">
                    <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#77749A]">
                      <Scale className="h-3 w-3 text-[#20D997]" />
                      Og‘irligi
                    </span>
                    <p className="mt-0.5 text-xs font-extrabold text-[#17143D]">
                      {event.weight || '—'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
