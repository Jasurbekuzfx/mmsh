import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Plus,
  Send,
  Trash2,
  X,
  Radio,
  MessageSquare,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { CargoTelegramMessageItem, TelegramGroupItem } from '../types';
import { formatDateTime } from '../lib/format';
import { ConfirmModal } from '../components/ConfirmModal';

export const AdminTelegramGroupsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<TelegramGroupItem | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<TelegramGroupItem | null>(null);
  const [testNotice, setTestNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [chatId, setChatId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [autoPostEnabled, setAutoPostEnabled] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const { data: groupsData, isLoading } = useQuery({
    queryKey: ['admin-telegram-groups'],
    queryFn: () =>
      apiRequest<{ groups: TelegramGroupItem[] }>('/api/admin/telegram-groups', {
        scope: 'admin',
      }),
  });

  const { data: messagesData } = useQuery({
    queryKey: ['admin-telegram-messages'],
    queryFn: () =>
      apiRequest<{ messages: CargoTelegramMessageItem[] }>('/api/admin/telegram-messages', {
        scope: 'admin',
      }),
    refetchInterval: 15000,
  });

  const openAdd = () => {
    setEditing(null);
    setName('');
    setChatId('');
    setIsActive(true);
    setAutoPostEnabled(true);
    setFormError(null);
    setShowModal(true);
  };

  const openEdit = (g: TelegramGroupItem) => {
    setEditing(g);
    setName(g.name);
    setChatId(g.chatId);
    setIsActive(g.isActive);
    setAutoPostEnabled(g.autoPostEnabled);
    setFormError(null);
    setShowModal(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      if (editing) {
        return apiRequest(`/api/admin/telegram-groups/${editing.id}`, {
          method: 'PATCH',
          scope: 'admin',
          body: JSON.stringify({ name, chatId, isActive, autoPostEnabled }),
        });
      }
      return apiRequest('/api/admin/telegram-groups', {
        method: 'POST',
        scope: 'admin',
        body: JSON.stringify({ name, chatId, isActive, autoPostEnabled }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-telegram-groups'] });
      setShowModal(false);
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<TelegramGroupItem> }) =>
      apiRequest(`/api/admin/telegram-groups/${id}`, {
        method: 'PATCH',
        scope: 'admin',
        body: JSON.stringify(data),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-telegram-groups'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/admin/telegram-groups/${id}`, { method: 'DELETE', scope: 'admin' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-telegram-groups'] });
      setDeletingTarget(null);
    },
  });

  const handleTest = async (group: TelegramGroupItem) => {
    setTestingId(group.id);
    setTestNotice(null);
    try {
      const res = await apiRequest<{ ok: boolean; messageId?: number; error?: string }>(
        `/api/admin/telegram-groups/${group.id}/test`,
        { method: 'POST', scope: 'admin' }
      );
      setTestNotice({
        type: 'ok',
        text: `✅ "${group.name}" guruhiga test xabar muvaffaqiyatli yuborildi (Message ID: ${res.messageId})`,
      });
    } catch (err) {
      setTestNotice({
        type: 'err',
        text: `❌ "${group.name}" xatolik: ${err instanceof Error ? err.message : 'Yuborilmadi'}`,
      });
    } finally {
      setTestingId(null);
      queryClient.invalidateQueries({ queryKey: ['admin-telegram-groups'] });
    }
  };

  const groups = groupsData?.groups || [];
  const messages = messagesData?.messages || [];

  const statusBadge = (status: CargoTelegramMessageItem['status']) => {
    switch (status) {
      case 'SENT':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'CLOSED':
        return 'bg-[#F2EFFF] text-[#6335F5] border-[#6335F5]/20';
      case 'FAILED':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      default:
        return 'bg-amber-50 text-amber-700 border-amber-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#17143D]">Telegram guruhlar</h1>
          <p className="text-sm text-[#77749A]">
            MMSH APP orqali qo‘shilgan yuklar tanlangan faol guruhlarga avtomatik e‘lon qilinadi va yopilganda ustidan chiziladi
          </p>
        </div>
        <button onClick={openAdd} className="btn-purple text-xs">
          <Plus className="h-4 w-4" />
          <span>Guruh qo‘shish</span>
        </button>
      </div>

      {testNotice && (
        <div
          className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-sm font-bold ${
            testNotice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <span>{testNotice.text}</span>
          <button onClick={() => setTestNotice(null)} className="p-1 opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Groups Table */}
      <div className="venus-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#6335F5]/10 bg-[#F2EFFF]/60 text-xs font-extrabold uppercase text-[#77749A]">
                <th className="px-4 py-3.5">Guruh nomi</th>
                <th className="px-4 py-3.5">Chat ID</th>
                <th className="px-4 py-3.5">Faol</th>
                <th className="px-4 py-3.5">Avto-e‘lon</th>
                <th className="px-4 py-3.5">Yuborilgan</th>
                <th className="px-4 py-3.5">Bot holati</th>
                <th className="px-4 py-3.5 text-right">Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#6335F5]/8">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-[#77749A]">
                    Yuklanmoqda...
                  </td>
                </tr>
              ) : groups.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <Radio className="mx-auto h-9 w-9 text-[#77749A]/40" />
                    <p className="mt-2 font-bold text-[#17143D]">Hozircha Telegram guruh qo‘shilmagan</p>
                    <p className="mt-1 text-xs text-[#77749A]">
                      «Guruh qo‘shish» tugmasini bosib, bot qo‘shilgan guruhning Chat ID sini kiriting.
                    </p>
                  </td>
                </tr>
              ) : (
                groups.map((g) => (
                  <tr key={g.id} className="hover:bg-[#F8F8FF]">
                    <td className="px-4 py-3.5 font-extrabold text-[#17143D]">{g.name}</td>
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#6335F5]">
                      {g.chatId}
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        onClick={() =>
                          toggleMutation.mutate({ id: g.id, data: { isActive: !g.isActive } })
                        }
                        className={`rounded-full px-3 py-1 text-xs font-extrabold transition-colors ${
                          g.isActive
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border border-slate-200'
                        }`}
                      >
                        {g.isActive ? 'Faol' : 'Nofaol'}
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold">
                        <input
                          type="checkbox"
                          checked={g.autoPostEnabled}
                          onChange={(e) =>
                            toggleMutation.mutate({
                              id: g.id,
                              data: { autoPostEnabled: e.target.checked },
                            })
                          }
                          className="h-4 w-4 accent-[#6335F5]"
                        />
                        <span>{g.autoPostEnabled ? 'Yoqiq' : 'O‘chiq'}</span>
                      </label>
                    </td>
                    <td className="px-4 py-3.5 font-bold text-[#17143D]">
                      {g._count?.messages ?? 0} ta
                    </td>
                    <td className="max-w-[220px] px-4 py-3.5 text-xs">
                      {g.lastTestStatus === 'OK' ? (
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Tayyor
                        </span>
                      ) : g.lastTestStatus === 'FAILED' ? (
                        <span
                          className="inline-flex items-center gap-1 font-bold text-rose-600 truncate"
                          title={g.lastError || ''}
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{g.lastError || 'Xatolik'}</span>
                        </span>
                      ) : (
                        <span className="text-[#77749A]">Tekshirilmagan</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleTest(g)}
                          disabled={testingId === g.id}
                          className="btn-mint px-2.5 py-1.5 text-xs"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>{testingId === g.id ? '...' : 'Test'}</span>
                        </button>
                        <button
                          onClick={() => openEdit(g)}
                          className="btn-lavender px-2.5 py-1.5 text-xs"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => setDeletingTarget(g)}
                          className="inline-flex items-center rounded-xl bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delivery & Edit Logs Table */}
      <div className="venus-card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-[#6335F5]/10 px-5 py-4">
          <MessageSquare className="h-5 w-5 text-[#6335F5]" />
          <div>
            <h2 className="text-base font-extrabold text-[#17143D]">
              Yuborilgan e‘lonlar va xatoliklar jurnali
            </h2>
            <p className="text-xs text-[#77749A]">
              Har bir guruhdagi message_id, holat (SENT / CLOSED / FAILED) va Telegram xatoliklari
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#6335F5]/10 bg-[#F2EFFF]/60 font-extrabold uppercase text-[#77749A]">
                <th className="px-4 py-3">Yuk</th>
                <th className="px-4 py-3">Guruh / Chat ID</th>
                <th className="px-4 py-3">Message ID</th>
                <th className="px-4 py-3">Holati</th>
                <th className="px-4 py-3">Yuborilgan / Yopilgan</th>
                <th className="px-4 py-3">Xatolik</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#6335F5]/8">
              {messages.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-[#77749A]">
                    Hozircha guruhlarga yuborilgan e‘lonlar yo‘q
                  </td>
                </tr>
              ) : (
                messages.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F8F8FF]">
                    <td className="px-4 py-3">
                      <span className="font-extrabold text-[#6335F5]">
                        {m.cargo?.code || m.cargoId.slice(0, 8)}
                      </span>
                      {m.cargo && (
                        <p className="text-[11px] font-semibold text-[#17143D]">
                          {m.cargo.origin} → {m.cargo.destination}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#17143D]">{m.group?.name || '—'}</p>
                      <p className="font-mono text-[11px] text-[#77749A]">{m.chatId}</p>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-[#17143D]">
                      {m.messageId ?? '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-lg border px-2 py-0.5 font-extrabold ${statusBadge(
                          m.status
                        )}`}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#77749A]">
                      <div>{m.sentAt ? formatDateTime(m.sentAt) : '—'}</div>
                      {m.closedAt && (
                        <div className="text-[10px] font-semibold text-[#6335F5]">
                          Yopildi: {formatDateTime(m.closedAt)}
                        </div>
                      )}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-rose-600" title={m.lastError || ''}>
                      {m.lastError || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Group Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17143D]/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-venus-lg space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#17143D]">
                {editing ? 'Guruhni tahrirlash' : 'Yangi Telegram guruh qo‘shish'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-xl p-1 text-[#77749A]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl bg-rose-50 p-3 text-xs font-semibold text-rose-600">
                {formError}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-bold text-[#17143D]">Guruh nomi *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Masalan: MMSh Asosiy Yuklar"
                className="venus-input"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#17143D]">Chat ID *</label>
              <input
                type="text"
                required
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="-1001234567890 yoki @guruh_nomi"
                className="venus-input font-mono"
              />
              <p className="mt-1 text-[11px] text-[#77749A]">
                Bot (@mmshibot) ushbu guruhga admin qilib qo‘shilgan bo‘lishi kerak.
              </p>
            </div>

            <div className="flex items-center gap-6 pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#17143D]">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 accent-[#6335F5]"
                />
                <span>Faol</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#17143D]">
                <input
                  type="checkbox"
                  checked={autoPostEnabled}
                  onChange={(e) => setAutoPostEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#6335F5]"
                />
                <span>Avtomatik e‘lon yuborish</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="btn-lavender text-xs"
              >
                Bekor qilish
              </button>
              <button type="submit" disabled={saveMutation.isPending} className="btn-purple text-xs">
                {saveMutation.isPending ? 'Saqlanmoqda...' : 'Saqlash'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmModal
        open={Boolean(deletingTarget)}
        title="Telegram guruhni o‘chirish"
        description={
          deletingTarget
            ? `"${deletingTarget.name}" (${deletingTarget.chatId}) guruhini ro‘yxatdan o‘chirmoqchimisiz? Avval yuborilgan xabarlar tarixi saqlanib qoladi.`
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
