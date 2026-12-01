import type { SnakeColor } from './types';

export const SNAKE_PALETTE: SnakeColor[] = [
  { id: 'emerald', name: 'Emerald', body: '#10b981', head: '#34d399', glow: 'rgba(16, 185, 129, 0.45)' },
  { id: 'cyan', name: 'Cyan', body: '#06b6d4', head: '#22d3ee', glow: 'rgba(6, 182, 212, 0.45)' },
  { id: 'coral', name: 'Coral', body: '#f43f5e', head: '#fb7185', glow: 'rgba(244, 63, 94, 0.45)' },
  { id: 'amber', name: 'Amber', body: '#f59e0b', head: '#fbbf24', glow: 'rgba(245, 158, 11, 0.45)' },
  { id: 'violet', name: 'Violet', body: '#8b5cf6', head: '#a78bfa', glow: 'rgba(139, 92, 246, 0.45)' },
  { id: 'magenta', name: 'Magenta', body: '#ec4899', head: '#f472b6', glow: 'rgba(236, 72, 153, 0.45)' },
  { id: 'lime', name: 'Lime', body: '#84cc16', head: '#a3e635', glow: 'rgba(132, 204, 22, 0.45)' },
  { id: 'sky', name: 'Sky', body: '#3b82f6', head: '#60a5fa', glow: 'rgba(59, 130, 246, 0.45)' },
  { id: 'tangerine', name: 'Tangerine', body: '#f97316', head: '#fb923c', glow: 'rgba(249, 115, 22, 0.45)' },
  { id: 'teal', name: 'Teal', body: '#14b8a6', head: '#2dd4bf', glow: 'rgba(20, 184, 166, 0.45)' },
  { id: 'fuchsia', name: 'Fuchsia', body: '#d946ef', head: '#e879f9', glow: 'rgba(217, 70, 239, 0.45)' },
  { id: 'crimson', name: 'Crimson', body: '#ef4444', head: '#f87171', glow: 'rgba(239, 68, 68, 0.45)' },
];

export function allocateUniqueColor(usedColorIds: Iterable<string>, seedIndex = 0): SnakeColor {
  const used = new Set(usedColorIds);
  const available = SNAKE_PALETTE.filter((c) => !used.has(c.id));
  if (available.length > 0) {
    return available[Math.abs(seedIndex) % available.length];
  }
  return SNAKE_PALETTE[Math.abs(seedIndex) % SNAKE_PALETTE.length];
}
