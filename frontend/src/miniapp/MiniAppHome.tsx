import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { PlusCircle, Package, Archive, BarChart3, Truck, CalendarCheck2, ArrowRight } from 'lucide-react';
import { useTelegramAuth } from './TelegramAuthContext';

export const MiniAppHome: React.FC = () => {
  const { user, stats, refreshProfile } = useTelegramAuth();

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return 'Xayrli tong';
    if (h < 18) return 'Xayrli kun';
    return 'Xayrli kech';
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-4"
    >
      {/* Hero Greeting Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#6335F5] to-[#4820D8] p-5 text-white shadow-purple-glow">
        <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10 blur-xl" />
        <p className="text-xs font-medium text-white/80">{greeting()},</p>
        <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight">
          {user?.firstName} {user?.lastName ?? ''}
        </h1>
        <p className="mt-1 text-xs text-white/75">MMSh Logistika • Smart Logistics. Real-Time Control.</p>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white/15 p-3 backdrop-blur-md">
            <div className="flex items-center gap-1.5 text-xs text-white/80">
              <Truck className="h-4 w-4 text-[#20D997]" />
              <span>Aktual yuklar</span>
            </div>
            <p className="mt-1 text-2xl font-extrabold">{stats.totalActive}</p>
          </div>
          <div className="rounded-2xl bg-white/15 p-3 backdrop-blur-md">
            <div className="flex items-center gap-1.5 text-xs text-white/80">
              <CalendarCheck2 className="h-4 w-4 text-[#20D997]" />
              <span>Bugun qo‘shilgan</span>
            </div>
            <p className="mt-1 text-2xl font-extrabold">{stats.todayCount}</p>
          </div>
        </div>
      </div>

      {/* Primary CTA */}
      <Link
        to="/app/add-cargo"
        className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-venus border border-[#6335F5]/15 active:scale-[0.99] transition-transform"
      >
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6335F5] to-[#4820D8] text-white shadow-purple-glow">
            <PlusCircle className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#17143D]">Yangi yuk joylashtirish</h2>
            <p className="text-xs text-[#77749A]">Doskada real vaqtda darhol ko‘rinadi</p>
          </div>
        </div>
        <ArrowRight className="h-5 w-5 text-[#6335F5]" />
      </Link>

      {/* Quick Navigation Grid */}
      <div className="grid grid-cols-2 gap-3">
        <Link to="/app/my-cargos" className="venus-card p-4 active:scale-[0.98] transition-transform">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F2EFFF] text-[#6335F5]">
            <Package className="h-5 w-5" />
          </div>
          <h3 className="mt-3 text-sm font-bold text-[#17143D]">Mening yuklarim</h3>
          <p className="mt-0.5 text-xs text-[#77749A]">{stats.myActive} ta faol yuk</p>
        </Link>

        <Link to="/app/archive" className="venus-card p-4 active:scale-[0.98] transition-transform">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-[#20D997]">
            <Archive className="h-5 w-5" />
          </div>
          <h3 className="mt-3 text-sm font-bold text-[#17143D]">Arxiv</h3>
          <p className="mt-0.5 text-xs text-[#77749A]">Yopilgan yuklar tarixi</p>
        </Link>

        <Link to="/app/profile" className="venus-card col-span-2 flex items-center justify-between p-4 active:scale-[0.98] transition-transform">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F2EFFF] text-[#6335F5]">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#17143D]">Statistika va Profil</h3>
              <p className="text-xs text-[#77749A]">
                Faol: {stats.myActive} • Yopilgan: {stats.myClosed}
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-[#77749A]" />
        </Link>
      </div>
    </motion.div>
  );
};
