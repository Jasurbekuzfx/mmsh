import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, Lock, Send, Truck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { CARGO_TYPE_PRESETS, TRUCK_TYPES } from '../lib/format';
import { TruckType } from '../types';
import { useTelegramAuth } from './TelegramAuthContext';

export const AddCargoPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, refreshProfile } = useTelegramAuth();

  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [cargoType, setCargoType] = useState(CARGO_TYPE_PRESETS[0]);
  const [customCargoType, setCustomCargoType] = useState('');
  const [description, setDescription] = useState('');
  const [truckTypes, setTruckTypes] = useState<TruckType[]>(['TENT']);
  const [weight, setWeight] = useState('');
  const [volume, setVolume] = useState('');
  const [price, setPrice] = useState('');
  const [loadingDate, setLoadingDate] = useState(new Date().toISOString().slice(0, 10));
  const [phone, setPhone] = useState(user?.phone || '+998');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const toggleTruckType = (type: TruckType) => {
    setTruckTypes((prev) => {
      if (prev.includes(type)) {
        return prev.length > 1 ? prev.filter((t) => t !== type) : prev;
      }
      return [...prev, type];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const finalCargoType = cargoType === 'Boshqa' ? customCargoType.trim() : cargoType;
    if (!finalCargoType) {
      setError('Yuk turini kiriting');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/api/cargos', {
        method: 'POST',
        scope: 'miniapp',
        body: JSON.stringify({
          origin,
          destination,
          cargoType: finalCargoType,
          description,
          truckType: truckTypes[0],
          truckTypes,
          weight,
          volume,
          price: price.trim() || null,
          loadingDate,
          phone,
          notes: notes || null,
        }),
      });
      await refreshProfile();
      setSuccess(true);
      setTimeout(() => {
        navigate('/app/my-cargos');
      }, 1100);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yukni saqlashda xatolik');
    } finally {
      setSubmitting(false);
    }
  };

  if (user && user.role !== 'ADMIN' && !user.canPostCargo) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        className="venus-card mt-6 flex flex-col items-center p-7 text-center"
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
          <Lock className="h-8 w-8" />
        </div>
        <h2 className="mt-4 text-lg font-extrabold text-[#17143D]">
          Yuk joylashtirish ruxsati yo‘q
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[#77749A]">
          Faqat administrator ruxsat bergan foydalanuvchilar yuk qo‘sha oladi. Ruxsat olish uchun
          administratorga murojaat qiling.
        </p>
        {user.telegramId && (
          <div className="mt-4 rounded-xl bg-[#F8F8FF] px-3.5 py-2 text-xs text-[#77749A] border border-[#6335F5]/10">
            Sizning Telegram ID:{' '}
            <span className="font-mono font-bold text-[#6335F5]">{user.telegramId}</span>
          </div>
        )}
      </motion.div>
    );
  }

  if (success) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        className="venus-card mt-8 flex flex-col items-center p-8 text-center"
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-[#20D997]">
          <CheckCircle2 className="h-9 w-9" />
        </div>
        <h2 className="mt-4 text-xl font-extrabold text-[#17143D]">Yuk joylashtirildi!</h2>
        <p className="mt-1.5 text-sm text-[#77749A]">
          Yangi yuk MMSH BOARD ekranida darhol paydo bo‘ldi.
        </p>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <div className="mb-4">
        <h1 className="text-xl font-extrabold text-[#17143D]">Yangi yuk joylashtirish</h1>
        <p className="text-xs text-[#77749A]">Barcha maydonlarni to‘ldiring va doskaga chiqaring</p>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="venus-card space-y-4 p-4">
        {/* 1 & 2. Qayerdan / Qayerga */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#17143D]">1. Qayerdan *</label>
            <input
              type="text"
              required
              placeholder="Masalan: Toshkent"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              className="venus-input"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#17143D]">2. Qayerga *</label>
            <input
              type="text"
              required
              placeholder="Masalan: Moskva"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="venus-input"
            />
          </div>
        </div>

        {/* 3. Yuk turi */}
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#17143D]">3. Yuk turi *</label>
          <select
            value={cargoType}
            onChange={(e) => setCargoType(e.target.value)}
            className="venus-input"
          >
            {CARGO_TYPE_PRESETS.map((preset) => (
              <option key={preset} value={preset}>
                {preset}
              </option>
            ))}
          </select>
          {cargoType === 'Boshqa' && (
            <input
              type="text"
              required
              placeholder="Yuk turini yozing..."
              value={customCargoType}
              onChange={(e) => setCustomCargoType(e.target.value)}
              className="venus-input mt-2"
            />
          )}
        </div>

        {/* 4. Yuk haqida ma'lumot */}
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#17143D]">
            4. Yuk haqida ma‘lumot *
          </label>
          <textarea
            required
            rows={2}
            placeholder="Yukning xususiyatlari, qadoqlanishi, harorat rejimi..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="venus-input resize-none"
          />
        </div>

        {/* 5. Mashina turi */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#17143D]">
            5. Mashina turi * <span className="font-normal text-[#77749A]">(bir nechtasini tanlash mumkin)</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            {TRUCK_TYPES.map((t) => {
              const active = truckTypes.includes(t.value);
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => toggleTruckType(t.value)}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all ${
                    active
                      ? 'border-[#6335F5] bg-[#F2EFFF] text-[#6335F5] shadow-sm'
                      : 'border-[#6335F5]/10 bg-[#F8F8FF] text-[#77749A]'
                  }`}
                >
                  <Truck className="h-4 w-4" />
                  <span>{t.label}</span>
                  {active && <CheckCircle2 className="h-3.5 w-3.5" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* 6 & 7. Og'irligi / Hajmi */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#17143D]">6. Og‘irligi *</label>
            <input
              type="text"
              required
              placeholder="Masalan: 20 t"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              className="venus-input"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#17143D]">7. Hajmi *</label>
            <input
              type="text"
              required
              placeholder="Masalan: 86 m³"
              value={volume}
              onChange={(e) => setVolume(e.target.value)}
              className="venus-input"
            />
          </div>
        </div>

        {/* 8. Narxi */}
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#17143D]">
            8. Narxi (ixtiyoriy)
          </label>
          <input
            type="text"
            placeholder="Masalan: $3 200 yoki Kelishiladi"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="venus-input"
          />
        </div>

        {/* 9 & 10. Yuklash sanasi / Telefon raqami */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#17143D]">
              9. Yuklash sanasi *
            </label>
            <input
              type="date"
              required
              value={loadingDate}
              onChange={(e) => setLoadingDate(e.target.value)}
              className="venus-input"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#17143D]">
              10. Telefon raqami *
            </label>
            <input
              type="tel"
              required
              placeholder="+998901234567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="venus-input"
            />
          </div>
        </div>

        {/* 11. Qo'shimcha izoh */}
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#17143D]">
            11. Qo‘shimcha izoh
          </label>
          <textarea
            rows={2}
            placeholder="Ixtiyoriy eslatma yoki talablar..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="venus-input resize-none"
          />
        </div>

        <button type="submit" disabled={submitting} className="btn-purple w-full py-3 text-sm">
          <Send className="h-4 w-4" />
          <span>{submitting ? 'Joylashtirilmoqda...' : 'Yukni joylashtirish'}</span>
        </button>
      </form>
    </motion.div>
  );
};
