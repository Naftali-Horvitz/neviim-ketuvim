import type { Today } from '@learning-tracker/shared';
import { describe, expect, it } from 'vitest';
import { behind, dueToday } from './todayTracks.ts';

const track = (id: string, daysBehind: number, status?: string, units = 1) => ({
  id,
  daysBehind,
  day: status ? { status, units: Array.from({ length: units }, () => ({})) } : null,
});

const today = {
  date: '2026-12-03',
  tracks: [
    track('done', 0, 'done'),
    track('now', 2, 'today'),
    track('rest', 0, 'rest', 0),
    track('ended', 5),
  ],
} as unknown as Today;

describe('today', () => {
  it('counts only tracks that have units today', () => {
    const { due, remaining } = dueToday(today);
    expect(due.map((t) => t.id)).toEqual(['done', 'now']);
    expect(remaining.map((t) => t.id)).toEqual(['now']);
  });

  it('lists tracks to catch up, the most behind first, also after they ended', () => {
    expect(behind(today).map((t) => t.id)).toEqual(['ended', 'now']);
  });
});
