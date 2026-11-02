import type { CharacterRole } from '@/services/dramaApi';

export const ROLE_META: Record<CharacterRole, { label: string; tone: 'muted' | 'ember' | 'jade' | 'rust' }> = {
  protagonist: { label: '主角', tone: 'ember' },
  antagonist: { label: '对手', tone: 'rust' },
  supporting: { label: '配角', tone: 'muted' },
  cameo: { label: '客串', tone: 'muted' },
  unknown: { label: '待定', tone: 'muted' },
};

export const GENDER_LABEL: Record<string, string> = {
  male: '男',
  female: '女',
  unknown: '未注明',
};

export const PROVENANCE_LABEL: Record<string, string> = {
  stated: '原文明写',
  inferred: '合理推敲',
  mixed: '明写 + 推敲',
};

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('zh-CN').format(value);
}

export function formatChars(value: number): string {
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(2)} 亿`;
  if (value >= 10_000) return `${(value / 10_000).toFixed(value >= 100_000 ? 0 : 1)} 万`;
  return formatNumber(value);
}

export function formatDateTime(value: number | undefined | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '—';
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}m ${String(rest).padStart(2, '0')}s`;
}

export function confidenceLabel(value: number): string {
  return `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
}
