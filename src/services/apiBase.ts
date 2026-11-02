/** API 基址。开发期走 vite 代理，生产期由同源后端提供。
 *  不在这里放任何密钥；模型配置只在服务端 config JSON 中。 */
const rawBase = (import.meta.env.VITE_API_BASE as string | undefined) ?? '';
export const API_BASE = rawBase.replace(/\/+$/, '');
export const API_MODE = ((import.meta.env.VITE_API_MODE as string | undefined) ?? 'mock') as 'mock' | 'server';

export function apiUrl(path: string): string {
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(path), {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) detail = body.error;
    } catch {
      /* 非 JSON 错误体，保留状态码 */
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}
