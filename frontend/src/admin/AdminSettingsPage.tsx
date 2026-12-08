import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { BellRing, CheckCircle2, Play, RotateCcw, Save, Send, Volume2, Eye, Megaphone } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  playRandomSpotlightVoice,
  playSpotlightVoice,
  SPOTLIGHT_VOICES,
  unlockAudio,
} from '../lib/sound';
import { ReminderLogItem, ReminderMode, SystemSettings } from '../types';
import { formatDateTime } from '../lib/format';

const INTERVAL_OPTIONS = [1, 3, 5, 10, 15, 30];

export const AdminSettingsPage: React.FC = () => {
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => apiRequest<{ settings: SystemSettings }>('/api/settings'),
  });

  const { data: logsData } = useQuery({
    queryKey: ['admin-reminder-logs'],
    queryFn: () => apiRequest<{ logs: ReminderLogItem[] }>('/api/settings/reminders/logs'),
  });

  const [companyName, setCompanyName] = useState('MMSh Logistika');
  const [interval, setIntervalVal] = useState(5);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [visualEnabled, setVisualEnabled] = useState(true);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('22:00');
  const [mode, setMode] = useState<ReminderMode>('ALL_ACTIVE');
  const [remindersActive, setRemindersActive] = useState(true);
  const [spotlightSoundEnabled, setSpotlightSoundEnabled] = useState(true);
  const [spotlightVolume, setSpotlightVolume] = useState(85);
  const [selectedVoiceFile, setSelectedVoiceFile] = useState<string>(SPOTLIGHT_VOICES[0].file);
  const [lastPlayedVoice, setLastPlayedVoice] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const s = data?.settings;
    if (!s) return;
    setCompanyName(s.companyName);
    setIntervalVal(s.reminderIntervalMinutes);
    setSoundEnabled(s.soundEnabled);
    setVisualEnabled(s.visualEnabled);
    setStartTime(s.reminderStartTime);
    setEndTime(s.reminderEndTime);
    setMode(s.reminderMode);
    setRemindersActive(s.remindersActive);
    setSpotlightSoundEnabled(s.spotlightSoundEnabled ?? true);
    setSpotlightVolume(s.spotlightVolume ?? 85);
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiRequest('/api/settings', {
        method: 'PATCH',
        scope: 'admin',
        body: JSON.stringify({
          companyName,
          reminderIntervalMinutes: interval,
          soundEnabled,
          visualEnabled,
          reminderStartTime: startTime,
          reminderEndTime: endTime,
          reminderMode: mode,
          remindersActive,
          spotlightSoundEnabled,
          spotlightVolume,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    },
  });

  const testMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ triggered: boolean; reason?: string }>('/api/settings/reminders/test', {
        method: 'POST',
        scope: 'admin',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-reminder-logs'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#17143D]">Eslatma va Tizim sozlamalari</h1>
          <p className="text-sm text-[#77749A]">
            Server tomonidan boshqariladigan avtomatik eslatmalar tizimi
          </p>
        </div>
        <button
          onClick={() => testMutation.mutate()}
          disabled={testMutation.isPending}
          className="btn-lavender text-xs"
        >
          <Send className="h-4 w-4" />
          <span>{testMutation.isPending ? 'Yuborilmoqda...' : 'Hozir test signal yuborish'}</span>
        </button>
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-bold text-emerald-700">
          <CheckCircle2 className="h-5 w-5" />
          <span>Sozlamalar saqlandi va barcha Desktop Dashboard ekranlariga uzatildi!</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main Settings Form */}
        <div className="venus-card space-y-6 p-6 lg:col-span-2">
          {/* Active Toggle */}
          <div className="flex items-center justify-between rounded-2xl bg-[#F2EFFF]/70 p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#6335F5] text-white">
                <BellRing className="h-5 w-5" />
              </div>
              <div>
                <p className="font-extrabold text-[#17143D]">Avtomatik eslatmalar</p>
                <p className="text-xs text-[#77749A]">
                  Faqat ACTIVE yuklar uchun ishlaydi, CLOSED yuklar uchun to‘xtaydi
                </p>
              </div>
            </div>
            <label className="relative inline-flex cursor-pointer items-center">
              <input
                type="checkbox"
                checked={remindersActive}
                onChange={(e) => setRemindersActive(e.target.checked)}
                className="peer sr-only"
              />
              <div className="h-7 w-12 rounded-full bg-slate-300 after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all peer-checked:bg-[#6335F5] peer-checked:after:translate-x-5" />
            </label>
          </div>

          {/* Interval Selection */}
          <div>
            <label className="mb-2 block text-xs font-extrabold uppercase tracking-wider text-[#77749A]">
              Eslatma intervali (daqiqa)
            </label>
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              {INTERVAL_OPTIONS.map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => setIntervalVal(min)}
                  className={`rounded-2xl border py-3 text-center font-extrabold transition-all ${
                    interval === min
                      ? 'border-[#6335F5] bg-gradient-to-br from-[#6335F5] to-[#4820D8] text-white shadow-purple-glow'
                      : 'border-[#6335F5]/15 bg-[#F8F8FF] text-[#17143D] hover:bg-[#F2EFFF]'
                  }`}
                >
                  <div className="text-lg">{min}</div>
                  <div className={`text-[10px] ${interval === min ? 'text-white/80' : 'text-[#77749A]'}`}>
                    daqiqa
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Sound & Visual toggles */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-[#6335F5]/10 bg-[#F8F8FF] p-4">
              <div className="flex items-center gap-3">
                <Volume2 className="h-5 w-5 text-[#6335F5]" />
                <div>
                  <p className="text-sm font-bold text-[#17143D]">Ovozli signal</p>
                  <p className="text-xs text-[#77749A]">Dashboardda ovoz chalinadi</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={soundEnabled}
                onChange={(e) => setSoundEnabled(e.target.checked)}
                className="h-5 w-5 accent-[#6335F5]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-[#6335F5]/10 bg-[#F8F8FF] p-4">
              <div className="flex items-center gap-3">
                <Eye className="h-5 w-5 text-[#20D997]" />
                <div>
                  <p className="text-sm font-bold text-[#17143D]">Vizual signal</p>
                  <p className="text-xs text-[#77749A]">Ekranda bildirishnoma chiqadi</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={visualEnabled}
                onChange={(e) => setVisualEnabled(e.target.checked)}
                className="h-5 w-5 accent-[#6335F5]"
              />
            </label>
          </div>

          {/* Time Window & Mode */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#17143D]">
                Boshlanish vaqti
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="venus-input"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#17143D]">
                Tugash vaqti
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="venus-input"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#17143D]">
                Eslatma rejimi
              </label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as ReminderMode)}
                className="venus-input"
              >
                <option value="ALL_ACTIVE">Barcha aktual yuklar</option>
                <option value="PER_CARGO">Har bir yuk kesimida</option>
                <option value="URGENT_ONLY">Faqat shoshilinch (24 soat)</option>
              </select>
            </div>
          </div>

          {/* Spotlight Funny Voice Announcements Settings */}
          <div className="rounded-2xl border border-[#6335F5]/15 bg-[#F8F8FF] p-4 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F2EFFF] text-[#6335F5]">
                  <Megaphone className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-extrabold text-[#17143D]">
                    Cargo Spotlight — Ovozli e‘lonlar
                  </p>
                  <p className="text-xs text-[#77749A]">
                    Telegram'dan «Doskada eslatish» bosilganda 10 ta kulgili ovozdan biri chalinadi
                  </p>
                </div>
              </div>
              <label className="relative inline-flex cursor-pointer items-center">
                <input
                  type="checkbox"
                  checked={spotlightSoundEnabled}
                  onChange={(e) => setSpotlightSoundEnabled(e.target.checked)}
                  className="peer sr-only"
                />
                <div className="h-7 w-12 rounded-full bg-slate-300 after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all peer-checked:bg-[#6335F5] peer-checked:after:translate-x-5" />
              </label>
            </div>

            {/* Volume Slider 0-100% */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
                <span className="text-[#17143D]">Ovoz balandligi</span>
                <span className="rounded-lg bg-[#F2EFFF] px-2 py-0.5 font-mono text-[#6335F5]">
                  {spotlightVolume}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={spotlightVolume}
                onChange={(e) => setSpotlightVolume(Number(e.target.value))}
                className="w-full accent-[#6335F5] cursor-pointer"
              />
            </div>

            {/* Test Random Voice & Replay Selected Voice */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <select
                value={selectedVoiceFile}
                onChange={(e) => setSelectedVoiceFile(e.target.value)}
                className="venus-input sm:col-span-6 text-xs font-semibold"
              >
                {SPOTLIGHT_VOICES.map((v) => (
                  <option key={v.file} value={v.file}>
                    {v.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={async () => {
                  await unlockAudio();
                  await playSpotlightVoice(selectedVoiceFile, spotlightVolume);
                  setLastPlayedVoice(selectedVoiceFile);
                }}
                className="btn-lavender sm:col-span-3 py-2 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Qayta ijro</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  await unlockAudio();
                  const res = await playRandomSpotlightVoice(spotlightVolume);
                  setSelectedVoiceFile(res.file);
                  setLastPlayedVoice(res.file);
                }}
                className="btn-mint sm:col-span-3 py-2 text-xs"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Test ovozi</span>
              </button>
            </div>

            {lastPlayedVoice && (
              <p className="text-[11px] font-semibold text-[#6335F5]">
                Oxirgi tekshirilgan fayl: <span className="font-mono">{lastPlayedVoice}</span>
              </p>
            )}
          </div>

          {/* Company Name */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-[#17143D]">Kompaniya nomi</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="venus-input"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending}
              className="btn-purple"
            >
              <Save className="h-4 w-4" />
              <span>{saveMutation.isPending ? 'Saqlanmoqda...' : 'Sozlamalarni saqlash'}</span>
            </button>
          </div>
        </div>

        {/* Recent Reminder Logs */}
        <div className="venus-card flex flex-col p-5">
          <h2 className="text-base font-extrabold text-[#17143D]">So‘nggi eslatmalar tarixi</h2>
          <p className="text-xs text-[#77749A]">Server tomonidan yuborilgan signallar</p>
          <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto max-h-[460px]">
            {!logsData?.logs?.length ? (
              <p className="py-10 text-center text-xs text-[#77749A]">Tarix bo‘sh</p>
            ) : (
              logsData.logs.slice(0, 15).map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-[#6335F5]/10 bg-[#F8F8FF] p-3 text-xs"
                >
                  <div className="flex items-center justify-between font-bold">
                    <span className="text-[#6335F5]">{log.intervalMinutes} daq</span>
                    <span className="text-[#77749A]">{formatDateTime(log.triggeredAt)}</span>
                  </div>
                  <p className="mt-1 font-semibold text-[#17143D]">{log.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
