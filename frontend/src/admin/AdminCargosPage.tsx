import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Edit3, Search, Trash2, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatDate, formatTime, getCargoTruckTypes, getTruckMeta, TRUCK_TYPES } from '../lib/format';
import { Cargo, TruckType } from '../types';
import { ConfirmModal } from '../components/ConfirmModal';

export const AdminCargosPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [truckType, setTruckType] = useState('');
  const [closingTarget, setClosingTarget] = useState<Cargo | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<Cargo | null>(null);
  const [editing, setEditing] = useState<Cargo | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-cargos', search, truckType],
    queryFn: () => {
      const params = new URLSearchParams({ status: 'ACTIVE' });
      if (search.trim()) params.set('search', search.trim());
      if (truckType) params.set('truckType', truckType);
      return apiRequest<{ cargos: Cargo[] }>(`/api/cargos?${params.toString()}`, {
        scope: 'admin',
      });
    },
  });

  const closeMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/cargos/${id}/close`, { method: 'POST', scope: 'admin' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-cargos'] });
      setClosingTarget(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/cargos/${id}`, { method: 'DELETE', scope: 'admin' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-cargos'] });
      setDeletingTarget(null);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      apiRequest(`/api/cargos/${id}`, {
        method: 'PATCH',
        scope: 'admin',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-cargos'] });
      setEditing(null);
    },
  });

  const cargos = data?.cargos || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#17143D]">Aktual yuklar</h1>
        <p className="text-sm text-[#77749A]">
          Administrator istalgan faol yukni tahrirlashi yoki yopishi mumkin
        </p>
      </div>

      <div className="venus-card flex flex-wrap gap-3 p-4">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#77749A]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ID, yo‘nalish, yuk turi, telefon..."
            className="venus-input pl-10"
          />
        </div>
        <select
          value={truckType}
          onChange={(e) => setTruckType(e.target.value)}
          className="venus-input w-44"
        >
          <option value="">Barcha mashinalar</option>
          {TRUCK_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <div className="venus-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#6335F5]/10 bg-[#F2EFFF]/60 text-xs font-extrabold uppercase text-[#77749A]">
                <th className="px-4 py-3.5">ID</th>
                <th className="px-4 py-3.5">Yo‘nalish</th>
                <th className="px-4 py-3.5">Yuk turi</th>
                <th className="px-4 py-3.5">Mashina</th>
                <th className="px-4 py-3.5">Og‘irligi</th>
                <th className="px-4 py-3.5">Narxi</th>
                <th className="px-4 py-3.5">Yuklash</th>
                <th className="px-4 py-3.5">Dispetcher</th>
                <th className="px-4 py-3.5 text-right">Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#6335F5]/8">
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="px-6 py-12 text-center text-[#77749A]">
                    Yuklanmoqda...
                  </td>
                </tr>
              ) : cargos.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-12 text-center text-[#77749A]">
                    Aktual yuklar topilmadi
                  </td>
                </tr>
              ) : (
                cargos.map((c) => {
                  const trucks = getCargoTruckTypes(c).map(getTruckMeta);
                  return (
                    <tr key={c.id} className="hover:bg-[#F8F8FF]">
                      <td className="px-4 py-3.5 font-extrabold text-[#6335F5]">{c.code}</td>
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-[#17143D]">
                          {c.origin} → {c.destination}
                        </p>
                        <p className="text-xs text-[#77749A]">{c.phone}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold">{c.cargoType}</p>
                        <p className="max-w-[200px] truncate text-xs text-[#77749A]">{c.description}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          {trucks.map((truck) => (
                            <span
                              key={truck.value}
                              className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold ${truck.badgeClass}`}
                            >
                              {truck.label}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-bold">
                        {c.weight} / {c.volume}
                      </td>
                      <td className="px-4 py-3.5">
                        {c.price ? (
                          <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700">
                            {c.price}
                          </span>
                        ) : (
                          <span className="text-xs text-[#77749A]">Kelishiladi</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold">
                        <div>{formatDate(c.loadingDate)}</div>
                        <div className="text-[#77749A]">{formatTime(c.createdAt)}</div>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-bold">
                        {c.owner.firstName} {c.owner.lastName ?? ''}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => setEditing(c)}
                            className="btn-lavender px-3 py-1.5 text-xs"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Tahrirlash</span>
                          </button>
                          <button
                            onClick={() => setClosingTarget(c)}
                            className="btn-mint px-3 py-1.5 text-xs"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Yopish</span>
                          </button>
                          <button
                            onClick={() => setDeletingTarget(c)}
                            title="Butunlay o‘chirish"
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-100 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>O‘chirish</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <AdminEditCargoModal
          cargo={editing}
          saving={updateMutation.isPending}
          onClose={() => setEditing(null)}
          onSave={(body) => updateMutation.mutate({ id: editing.id, body })}
        />
      )}

      <ConfirmModal
        open={Boolean(closingTarget)}
        title="Yukni yopish (Admin)"
        description={
          closingTarget
            ? `${closingTarget.code} (${closingTarget.origin} → ${closingTarget.destination}) yukini yopib, arxivga o‘tkazmoqchimisiz? Barcha ochiq Dashboard ekranlarida avtomatik yangilanadi.`
            : ''
        }
        confirmLabel="Ha, yopish"
        danger={false}
        loading={closeMutation.isPending}
        onCancel={() => setClosingTarget(null)}
        onConfirm={() => closingTarget && closeMutation.mutate(closingTarget.id)}
      />

      <ConfirmModal
        open={Boolean(deletingTarget)}
        title="Yukni butunlay o‘chirish"
        description={
          deletingTarget
            ? `${deletingTarget.code} (${deletingTarget.origin} → ${deletingTarget.destination}) yukini bazadan butunlay o‘chirmoqchimisiz? Bu amalni ortga qaytarib bo‘lmaydi.`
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

const AdminEditCargoModal: React.FC<{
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17143D]/40 p-4 backdrop-blur-sm">
      <form
        onSubmit={(e) => {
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
        }}
        className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-venus-lg space-y-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-[#17143D]">Yukni tahrirlash ({cargo.code})</h3>
          <button type="button" onClick={onClose} className="rounded-xl p-1 text-[#77749A]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <input value={origin} onChange={(e) => setOrigin(e.target.value)} className="venus-input" required />
          <input value={destination} onChange={(e) => setDestination(e.target.value)} className="venus-input" required />
        </div>
        <input value={cargoType} onChange={(e) => setCargoType(e.target.value)} className="venus-input" required />
        <div className="grid grid-cols-4 gap-2">
          {TRUCK_TYPES.map((t) => {
            const active = truckTypes.includes(t.value);
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => toggleTruckType(t.value)}
                className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition-all ${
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
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="venus-input" rows={2} required />
        <div className="grid grid-cols-2 gap-3">
          <input value={weight} onChange={(e) => setWeight(e.target.value)} className="venus-input" required />
          <input value={volume} onChange={(e) => setVolume(e.target.value)} className="venus-input" required />
        </div>
        <input value={price} onChange={(e) => setPrice(e.target.value)} className="venus-input" placeholder="Narxi (masalan: $3 200)" />
        <div className="grid grid-cols-2 gap-3">
          <input type="date" value={loadingDate} onChange={(e) => setLoadingDate(e.target.value)} className="venus-input" required />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} className="venus-input" required />
        </div>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="venus-input" rows={2} placeholder="Qo‘shimcha izoh" />
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-lavender text-xs">Bekor qilish</button>
          <button type="submit" disabled={saving} className="btn-purple text-xs">
            {saving ? 'Saqlanmoqda...' : 'Saqlash'}
          </button>
        </div>
      </form>
    </div>
  );
};
