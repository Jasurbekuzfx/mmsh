import { TruckType } from '../types';

export const TRUCK_TYPES: Array<{ value: TruckType; label: string; badgeClass: string }> = [
  {
    value: 'TENT',
    label: 'Tent',
    badgeClass: 'bg-[#F2EFFF] text-[#6335F5] border-[#6335F5]/20',
  },
  {
    value: 'REF',
    label: 'Ref',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  {
    value: 'MEGA',
    label: 'Mega',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  {
    value: 'CONTAINER',
    label: 'Container',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
];

export const CARGO_TYPE_PRESETS = [
  'Meva-sabzavot',
  'Oziq-ovqat',
  'Tekstil',
  'Qurilish mollari',
  'Avto ehtiyot qismlar',
  'Maishiy texnika',
  'Kimyoviy mahsulotlar',
  'Mebel va jihozlar',
  'Boshqa',
];

export function getTruckMeta(type: TruckType) {
  return TRUCK_TYPES.find((t) => t.value === type) || TRUCK_TYPES[0];
}

export function getCargoTruckTypes(item: {
  truckType: TruckType;
  truckTypes?: TruckType[] | null;
}): TruckType[] {
  if (item.truckTypes && item.truckTypes.length > 0) {
    return item.truckTypes;
  }
  return [item.truckType];
}

export function formatDate(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}.${month}.${year}`;
}

export function formatTime(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function formatDateTime(iso: string | Date): string {
  return `${formatDate(iso)} ${formatTime(iso)}`;
}

export function formatCountdown(targetIso?: string | null, nowMs = Date.now()): string {
  if (!targetIso) return '00:00';
  const diffSec = Math.max(0, Math.floor((new Date(targetIso).getTime() - nowMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
