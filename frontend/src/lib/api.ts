const API_BASE = import.meta.env.VITE_API_URL || '';

export const TOKEN_KEYS = {
  ADMIN: 'mmsh_admin_token',
  MINIAPP: 'mmsh_miniapp_token',
} as const;

export type AuthScope = 'admin' | 'miniapp' | 'public';

function getToken(scope: AuthScope): string | null {
  if (scope === 'admin') return localStorage.getItem(TOKEN_KEYS.ADMIN);
  if (scope === 'miniapp') return sessionStorage.getItem(TOKEN_KEYS.MINIAPP);
  return null;
}

export function setMiniAppToken(token: string | null): void {
  // Always clear legacy localStorage key so accounts never mix on shared devices
  localStorage.removeItem(TOKEN_KEYS.MINIAPP);
  if (token) {
    sessionStorage.setItem(TOKEN_KEYS.MINIAPP, token);
  } else {
    sessionStorage.removeItem(TOKEN_KEYS.MINIAPP);
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { scope?: AuthScope } = {}
): Promise<T> {
  const { scope = 'public', headers, ...rest } = options;
  const token = getToken(scope);

  const mergedHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string>),
  };

  if (token) {
    mergedHeaders.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: mergedHeaders,
  });

  if (!res.ok) {
    let errMsg = `Xatolik (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) errMsg = data.error;
    } catch {
      // ignore json parse error
    }
    throw new Error(errMsg);
  }

  return res.json() as Promise<T>;
}

export async function downloadArchiveExcel(params: Record<string, string> = {}): Promise<void> {
  const token = localStorage.getItem(TOKEN_KEYS.ADMIN);
  const query = new URLSearchParams(params).toString();
  const url = `${API_BASE}/api/archive/export${query ? `?${query}` : ''}`;

  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error('Excel eksport qilishda xatolik yuz berdi');
  }
  const blob = await res.blob();
  const downloadUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = `mmsh-arxiv-${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(downloadUrl);
}
