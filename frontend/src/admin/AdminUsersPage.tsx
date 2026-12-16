import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ban, CheckCircle, Lock, Plus, Shield, ShieldCheck, User as UserIcon, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { User, UserRole } from '../types';
import { formatDateTime } from '../lib/format';

export const AdminUsersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [telegramId, setTelegramId] = useState('');
  const [phone, setPhone] = useState('+998');
  const [role, setRole] = useState<UserRole>('USER');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => apiRequest<{ users: User[] }>('/api/admin/users', { scope: 'admin' }),
  });

  const createMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiRequest('/api/admin/users', {
        method: 'POST',
        scope: 'admin',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setShowAdd(false);
      setFirstName('');
      setLastName('');
      setUsername('');
      setTelegramId('');
      setPhone('+998');
      setPassword('');
      setFormError(null);
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const toggleBlockMutation = useMutation({
    mutationFn: ({ id, isBlocked }: { id: string; isBlocked: boolean }) =>
      apiRequest(`/api/admin/users/${id}`, {
        method: 'PATCH',
        scope: 'admin',
        body: JSON.stringify({ isBlocked }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  const togglePostPermissionMutation = useMutation({
    mutationFn: ({ id, canPostCargo }: { id: string; canPostCargo: boolean }) =>
      apiRequest(`/api/admin/users/${id}`, {
        method: 'PATCH',
        scope: 'admin',
        body: JSON.stringify({ canPostCargo }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    createMutation.mutate({
      firstName,
      lastName: lastName || null,
      username: username || null,
      telegramId: telegramId || null,
      phone: phone || null,
      role,
      password: password || undefined,
    });
  };

  const users = data?.users || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#17143D]">Foydalanuvchilar</h1>
          <p className="text-sm text-[#77749A]">Dispetcherlar va administratorlarni boshqarish (100 tagacha)</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-purple text-xs">
          <Plus className="h-4 w-4" />
          <span>Foydalanuvchi qo‘shish</span>
        </button>
      </div>

      <div className="venus-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#6335F5]/10 bg-[#F2EFFF]/60 text-xs font-extrabold uppercase text-[#77749A]">
                <th className="px-4 py-3.5">Foydalanuvchi</th>
                <th className="px-4 py-3.5">Telegram ID</th>
                <th className="px-4 py-3.5">Telefon</th>
                <th className="px-4 py-3.5">Rol</th>
                <th className="px-4 py-3.5">Yuklar</th>
                <th className="px-4 py-3.5">Yuk qo‘shish</th>
                <th className="px-4 py-3.5">Holat</th>
                <th className="px-4 py-3.5 text-right">Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#6335F5]/8">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-[#77749A]">
                    Yuklanmoqda...
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#F8F8FF]">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2EFFF] text-[#6335F5]">
                          {u.role === 'ADMIN' ? <Shield className="h-4 w-4" /> : <UserIcon className="h-4 w-4" />}
                          {u.isOnline && (
                            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-[#20D997]" />
                          )}
                        </div>
                        <div>
                          <p className="font-bold text-[#17143D]">
                            {u.firstName} {u.lastName ?? ''}
                          </p>
                          <p className="text-xs text-[#77749A]">
                            {u.username ? `@${u.username}` : '—'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#77749A]">
                      {u.telegramId || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold">{u.phone || '—'}</td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                          u.role === 'ADMIN'
                            ? 'bg-[#6335F5] text-white'
                            : 'bg-[#F2EFFF] text-[#6335F5]'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-bold">{u._count?.cargos ?? 0}</td>
                    <td className="px-4 py-3.5">
                      {u.role === 'ADMIN' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F2EFFF] px-2.5 py-1 text-xs font-bold text-[#6335F5]">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Admin
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={togglePostPermissionMutation.isPending}
                          onClick={() =>
                            togglePostPermissionMutation.mutate({
                              id: u.id,
                              canPostCargo: !u.canPostCargo,
                            })
                          }
                          className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold transition-colors ${
                            u.canPostCargo
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200'
                          }`}
                        >
                          {u.canPostCargo ? (
                            <>
                              <ShieldCheck className="h-3.5 w-3.5" />
                              <span>Ruxsat bor</span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              <span>Ruxsat berish</span>
                            </>
                          )}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {u.isBlocked ? (
                        <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-600">
                          Bloklangan
                        </span>
                      ) : (
                        <div>
                          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                            Faol
                          </span>
                          {u.lastSeenAt && (
                            <p className="mt-0.5 text-[10px] text-[#77749A]">
                              {formatDateTime(u.lastSeenAt)}
                            </p>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        onClick={() =>
                          toggleBlockMutation.mutate({ id: u.id, isBlocked: !u.isBlocked })
                        }
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                          u.isBlocked
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-rose-50 text-rose-600 hover:bg-rose-100'
                        }`}
                      >
                        {u.isBlocked ? (
                          <>
                            <CheckCircle className="h-3.5 w-3.5" />
                            <span>Blokdan chiqarish</span>
                          </>
                        ) : (
                          <>
                            <Ban className="h-3.5 w-3.5" />
                            <span>Bloklash</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add User Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17143D]/40 p-4 backdrop-blur-sm">
          <form onSubmit={handleCreate} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-venus-lg space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#17143D]">Yangi foydalanuvchi</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="rounded-xl p-1 text-[#77749A]">
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl bg-rose-50 p-3 text-xs font-semibold text-rose-600">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Ism *" required className="venus-input" />
              <input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Familiya" className="venus-input" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" className="venus-input" />
              <input value={telegramId} onChange={(e) => setTelegramId(e.target.value)} placeholder="Telegram ID" className="venus-input" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Telefon" className="venus-input" />
              <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="venus-input">
                <option value="USER">USER (Dispetcher)</option>
                <option value="ADMIN">ADMIN</option>
              </select>
            </div>
            {role === 'ADMIN' && (
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Admin paroli (kamida 4 belgi) *"
                required
                className="venus-input"
              />
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="btn-lavender text-xs">
                Bekor qilish
              </button>
              <button type="submit" disabled={createMutation.isPending} className="btn-purple text-xs">
                {createMutation.isPending ? 'Saqlanmoqda...' : 'Qo‘shish'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
