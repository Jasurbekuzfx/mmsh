import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { BellRing, CheckCircle2, Edit3, Eye, MapPin, Megaphone, Phone, Truck, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatDate, getCargoTruckTypes, getTruckMeta, TRUCK_TYPES } from '../lib/format';
import { Cargo, TruckType } from '../types';
import { ConfirmModal } from '../components/ConfirmModal';
import { useTelegramAuth } from './TelegramAuthContext';

export const MyCargosPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, refreshProfile } = useTelegramAuth();
  const [filter, setFilter] = useState<'ACTIVE' | 'CLOSED'>('ACTIVE');
  const [viewing, setViewing] = useState<Cargo | null>(null);
  const [editing, setEditing] = useState<Cargo | null>(null);
  const [closingTarget, setClosingTarget] = useState<Cargo | null>(null);
  const [spotlightTarget, setSpotlightTarget] = useState<Cargo | null>(null);
  const [spotlightFeedback, setSpotlightFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['miniapp-my-cargos', user?.id, filter],
    enabled: Boolean(user?.id),
    queryFn: () =>
      apiRequest<{ cargos: Cargo[] }>(`/api/cargos/mine?status=${filter}`, { scope: 'miniapp' }),
  });

  const closeMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/cargos/${id}/close`, { method: 'POST', scope: 'miniapp' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['miniapp-my-cargos'] });
      refreshProfile();
      setClosingTarget(null);
    },
  });

  const spotlightMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ ok: boolean; message: string }>(`/api/cargos/${id}/spotlight`, {
        method: 'POST',
        scope: 'miniapp',
      }),
    onSuccess: (res) => {
      setSpotlightTarget(null);
      setSpotlightFeedback({ type: 'success', text: res.message });
      setTimeout(() => setSpotlightFeedback(null), 5000);
    },
    onError: (err: Error) => {
      setSpotlightTarget(null);
      setSpotlightFeedback({ type: 'error', text: err.message });
      setTimeout(() => setSpotlightFeedback(null), 5000);
    },
  });

  const editMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      apiRequest(`/api/cargos/${id}`, {
        method: 'PATCH',
        scope: 'miniapp',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['miniapp-my-cargos'] });
      setEditing(null);
    },
  });

  const cargos = data?.cargos || [];

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-[#17143D]">Mening yuklarim</h1>
          <p className="text-xs text-[#77749A]">Faqat o‘zingiz joylashtirgan yuklar</p>
        </div>
      </div>

      {/* Status Tabs */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F2EFFF] p-1">
        {(['ACTIVE', 'CLOSED'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`rounded-xl py-2 text-xs font-bold transition-all ${
              filter === tab
                ? 'bg-white text-[#6335F5] shadow-sm'
                : 'text-[#77749A] hover:text-[#17143D]'
            }`}
          >
            {tab === 'ACTIVE' ? 'Aktual yuklar' : 'Yopilganlar'}
          </button>
        ))}
      </div>

      {spotlightFeedback && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-bold ${
            spotlightFeedback.type === 'success'
              ? 'border-[#6335F5]/20 bg-[#F2EFFF] text-[#4820D8]'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          {spotlightFeedback.text}
        </div>
      )}

      {isLoading ? (
        <div className="py-12 text-center text-sm text-[#77749A]">Yuklanmoqda...</div>
      ) : cargos.length === 0 ? (
        <div className="venus-card p-8 text-center">
          <Truck className="mx-auto h-10 w-10 text-[#77749A]/50" />
          <p className="mt-3 text-sm font-semibold text-[#17143D]">Yuklar topilmadi</p>
          <p className="mt-1 text-xs text-[#77749A]">
            {filter === 'ACTIVE'
              ? 'Sizda hozircha faol yuklar mavjud emas.'
              : 'Yopilgan yuklar bu yerda ko‘rinadi.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {cargos.map((cargo) => {
            const trucks = getCargoTruckTypes(cargo).map(getTruckMeta);
            return (
              <div key={cargo.id} className="venus-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-lg bg-[#F2EFFF] px-2.5 py-1 text-xs font-extrabold text-[#6335F5]">
                    {cargo.code}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {trucks.map((truck) => (
                      <span
                        key={truck.value}
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${truck.badgeClass}`}
                      >
                        {truck.label}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-2 text-base font-extrabold text-[#17143D]">
                  <MapPin className="h-4 w-4 shrink-0 text-[#6335F5]" />
                  <span>
                    {cargo.origin} → {cargo.destination}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#77749A]">
                  <span>{cargo.cargoType}</span>
                  <span>• {cargo.weight}</span>
                  <span>• {cargo.volume}</span>
                  <span>• {formatDate(cargo.loadingDate)}</span>
                  {cargo.price && (
                    <span className="rounded-lg bg-emerald-50 px-2 py-0.5 font-extrabold text-emerald-700">
                      {cargo.price}
                    </span>
                  )}
                </div>

                {cargo.status === 'ACTIVE' && (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setSpotlightTarget(cargo)}
                      className="btn-purple py-2.5 text-xs"
                    >
                      <BellRing className="h-4 w-4" />
                      <span>Doskada eslatish</span>
                    </button>
                    <button
                      onClick={() => navigate(`/app/broadcast?cargoId=${cargo.id}`)}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-[#6335F5]/20 bg-[#F2EFFF] py-2.5 text-xs font-extrabold text-[#6335F5] transition-colors hover:bg-[#E7E0FF]"
                    >
                      <Megaphone className="h-4 w-4" />
                      <span>TG tarqatish</span>
                    </button>
                  </div>
                )}

                <div className="mt-3 flex items-center gap-2 border-t border-[#6335F5]/10 pt-3">
                  <button
                    onClick={() => setViewing(cargo)}
                    className="btn-lavender flex-1 py-2 text-xs"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Ko‘rish</span>
                  </button>
                  {cargo.status === 'ACTIVE' && (
                    <>
                      <button
                        onClick={() => setEditing(cargo)}
                        className="btn-lavender flex-1 py-2 text-xs"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Tahrirlash</span>
                      </button>
                      <button
                        onClick={() => setClosingTarget(cargo)}
                        className="btn-mint flex-1 py-2 text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Yopish</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* View Detail Modal */}
      {viewing && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#17143D]/40 p-4 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-venus-lg">
            <div className="flex items-center justify-between">
              <span className="rounded-lg bg-[#F2EFFF] px-2.5 py-1 text-xs font-extrabold text-[#6335F5]">
                {viewing.code}
              </span>
              <button
                onClick={() => setViewing(null)}
                className="rounded-xl p-1.5 text-[#77749A] hover:bg-[#F2EFFF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <h3 className="mt-3 text-lg font-extrabold text-[#17143D]">
              {viewing.origin} → {viewing.destination}
            </h3>
            <p className="mt-1 text-sm text-[#77749A]">{viewing.description}</p>
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-[#F8F8FF] p-3 text-xs">
              <div>
                <span className="text-[#77749A]">Yuk turi:</span>
                <p className="font-bold text-[#17143D]">{viewing.cargoType}</p>
              </div>
              <div>
                <span className="text-[#77749A]">Mashina:</span>
                <p className="font-bold text-[#17143D]">
                  {getCargoTruckTypes(viewing).map((t) => getTruckMeta(t).label).join(' / ')}
                </p>
              </div>
              <div>
                <span className="text-[#77749A]">Og‘irligi / Hajmi:</span>
                <p className="font-bold text-[#17143D]">
                  {viewing.weight} / {viewing.volume}
                </p>
              </div>
              <div>
                <span className="text-[#77749A]">Yuklash sanasi:</span>
                <p className="font-bold text-[#17143D]">{formatDate(viewing.loadingDate)}</p>
              </div>
              <div className="col-span-2">
                <span className="text-[#77749A]">Narxi:</span>
                <p className="font-extrabold text-emerald-700">{viewing.price || 'Kelishiladi'}</p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-[#6335F5]">
              <Phone className="h-4 w-4" />
              <span>{viewing.phone}</span>
            </div>
            {viewing.notes && (
              <p className="mt-2 rounded-xl bg-[#F2EFFF]/60 p-3 text-xs text-[#17143D]">
                <span className="font-semibold">Izoh:</span> {viewing.notes}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <EditCargoModal
          cargo={editing}
          saving={editMutation.isPending}
          onClose={() => setEditing(null)}
          onSave={(body) => editMutation.mutate({ id: editing.id, body })}
        />
      )}

      {/* Close Confirmation Modal */}
      <ConfirmModal
        open={Boolean(closingTarget)}
        title="Yukni yopishni tasdiqlang"
        description={
          closingTarget
            ? `${closingTarget.code} (${closingTarget.origin} → ${closingTarget.destination}) yukini yopmoqchimisiz? Yuk aktual doskadan olinib, arxivga saqlanadi.`
            : ''
        }
        confirmLabel="Ha, yopish"
        danger={false}
        loading={closeMutation.isPending}
        onCancel={() => setClosingTarget(null)}
        onConfirm={() => closingTarget && closeMutation.mutate(closingTarget.id)}
      />

      {/* Spotlight Confirmation Modal */}
      <ConfirmModal
        open={Boolean(spotlightTarget)}
        title="🔔 Doskada eslatish"
        description={
          spotlightTarget
            ? `Yukingiz (${spotlightTarget.code}: ${spotlightTarget.origin} → ${spotlightTarget.destination}) doskada 20 soniya davomida ko‘rsatiladi.`
            : ''
        }
        confirmLabel="Ha, eslatish"
        danger={false}
        loading={spotlightMutation.isPending}
        onCancel={() => setSpotlightTarget(null)}
        onConfirm={() => spotlightTarget && spotlightMutation.mutate(spotlightTarget.id)}
      />
    </motion.div>
  );
};

const EditCargoModal: React.FC<{
  cargo: Cargo;
  saving: boolean;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => void;
}> = ({ cargo, saving, onClose, onSave }) => {
  const [origin, setOrigin] = useState(cargo.origin);
  const [destination, setDestination] = useState(cargo.destination);
  const [cargoType, setCargoType] = useState(cargo.cargoType);
  const [description, setDescription] = useState(cargo.description);
  const [truckTypes, setTruckTypes] = useState<TruckType[]>(getCargoTruckTypes(cargo));
  const [weight, setWeight] = useState(cargo.weight);
  const [volume, setVolume] = useState(cargo.volume);
  const [price, setPrice] = useState(cargo.price || '');
  const [loadingDate, setLoadingDate] = useState(cargo.loadingDate.slice(0, 10));
  const [phone, setPhone] = useState(cargo.phone);
  const [notes, setNotes] = useState(cargo.notes || '');

  const toggleTruckType = (type: TruckType) => {
    setTruckTypes((prev) => {
      if (prev.includes(type)) {
        return prev.length > 1 ? prev.filter((t) => t !== type) : prev;
      }
      return [...prev, type];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      origin,
      destination,
      cargoType,
      description,
      truckType: truckTypes[0],
      truckTypes,
      weight,
      volume,
      price: price.trim() || null,
      loadingDate,
      phone,
      notes: notes || null,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17143D]/40 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-venus-lg space-y-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold text-[#17143D]">Yukni tahrirlash ({cargo.code})</h3>
          <button type="button" onClick={onClose} className="rounded-xl p-1 text-[#77749A]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input value={origin} onChange={(e) => setOrigin(e.target.value)} className="venus-input" placeholder="Qayerdan" required />
          <input value={destination} onChange={(e) => setDestination(e.target.value)} className="venus-input" placeholder="Qayerga" required />
        </div>
        <input value={cargoType} onChange={(e) => setCargoType(e.target.value)} className="venus-input" placeholder="Yuk turi" required />
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="venus-input" rows={2} placeholder="Tavsif" required />
        <div className="grid grid-cols-2 gap-2">
          {TRUCK_TYPES.map((t) => {
            const active = truckTypes.includes(t.value);
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => toggleTruckType(t.value)}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                  active
                    ? 'border-[#6335F5] bg-[#F2EFFF] text-[#6335F5]'
                    : 'border-[#6335F5]/10 bg-[#F8F8FF] text-[#77749A]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input value={weight} onChange={(e) => setWeight(e.target.value)} className="venus-input" placeholder="Og'irligi" required />
          <input value={volume} onChange={(e) => setVolume(e.target.value)} className="venus-input" placeholder="Hajmi" required />
        </div>
        <input value={price} onChange={(e) => setPrice(e.target.value)} className="venus-input" placeholder="Narxi (masalan: $3 200)" />
        <div className="grid grid-cols-2 gap-2">
          <input type="date" value={loadingDate} onChange={(e) => setLoadingDate(e.target.value)} className="venus-input" required />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} className="venus-input" placeholder="Telefon" required />
        </div>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="venus-input" rows={2} placeholder="Izoh" />
        <div className="flex gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-lavender flex-1 text-xs">
            Bekor qilish
          </button>
          <button type="submit" disabled={saving} className="btn-purple flex-1 text-xs">
            {saving ? 'Saqlanmoqda...' : 'Saqlash'}
          </button>
        </div>
      </form>
    </div>
  );
};
