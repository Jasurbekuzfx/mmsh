import React from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, User as UserIcon, Phone, Hash, Package, CheckCircle2 } from 'lucide-react';
import { useTelegramAuth } from './TelegramAuthContext';

export const MiniAppProfilePage: React.FC = () => {
  const { user, stats } = useTelegramAuth();

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      <div className="venus-card p-5 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-[#6335F5] to-[#4820D8] text-white shadow-purple-glow">
          <UserIcon className="h-8 w-8" />
        </div>
        <h1 className="mt-3 text-xl font-extrabold text-[#17143D]">
          {user?.firstName} {user?.lastName ?? ''}
        </h1>
        <p className="text-xs font-medium text-[#77749A]">
          {user?.username ? `@${user.username}` : 'MMSh Logistika dispetcheri'}
        </p>
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#F2EFFF] px-3 py-1 text-xs font-bold text-[#6335F5]">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>{user?.role}</span>
        </div>
      </div>

      {/* Personal Stats */}
      <div className="grid grid-cols-2 gap-3">
        <div className="venus-card p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#77749A]">
            <Package className="h-4 w-4 text-[#6335F5]" />
            <span>Faol yuklarim</span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#17143D]">{stats.myActive}</p>
        </div>
        <div className="venus-card p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#77749A]">
            <CheckCircle2 className="h-4 w-4 text-[#20D997]" />
            <span>Yopilgan yuklarim</span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#17143D]">{stats.myClosed}</p>
        </div>
      </div>

      {/* Details Card */}
      <div className="venus-card divide-y divide-[#6335F5]/10 p-4 text-sm">
        <div className="flex items-center justify-between py-2.5">
          <span className="flex items-center gap-2 text-[#77749A]">
            <Hash className="h-4 w-4" />
            Telegram ID
          </span>
          <span className="font-bold text-[#17143D]">{user?.telegramId || '—'}</span>
        </div>
        <div className="flex items-center justify-between py-2.5">
          <span className="flex items-center gap-2 text-[#77749A]">
            <Phone className="h-4 w-4" />
            Telefon
          </span>
          <span className="font-bold text-[#17143D]">{user?.phone || 'Kiritilmagan'}</span>
        </div>
      </div>
    </motion.div>
  );
};
