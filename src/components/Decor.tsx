/** Tasteful line-art decorations (gold on pine) and a light snowfall. No images, no libraries. */
import { useMemo } from 'react';
import { cx } from '../lib/format';

type P = { className?: string };
const G = 'currentColor';

export function Ornament({ className }: P) {
  return (
    <svg viewBox="0 0 64 80" className={className} fill="none" stroke={G} strokeWidth="1.6">
      <path d="M32 2v8" />
      <rect x="26" y="10" width="12" height="7" rx="1.5" />
      <circle cx="32" cy="46" r="27" />
      <path d="M7 40c8 6 42 6 50 0M6 52c9 6 43 6 52 0" opacity=".7" />
      <path d="M32 28l2.4 5 5.6.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.6-.8z" fill={G} fillOpacity=".25" />
    </svg>
  );
}
export function Holly({ className }: P) {
  return (
    <svg viewBox="0 0 80 48" className={className} fill="none" stroke={G} strokeWidth="1.5">
      <path d="M40 30C30 14 14 12 4 18c6 2 6 8 2 11 7-1 10 4 9 9 8-6 17-6 25-8zM40 30c10-16 26-18 36-12-6 2-6 8-2 11-7-1-10 4-9 9-8-6-17-6-25-8z" />
      <circle cx="36" cy="32" r="4" fill="#C8505E" stroke="none" />
      <circle cx="44" cy="33" r="4" fill="#C8505E" stroke="none" />
      <circle cx="40" cy="26" r="4" fill="#C8505E" stroke="none" />
    </svg>
  );
}
export function Present({ className }: P) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" stroke={G} strokeWidth="1.6">
      <rect x="8" y="24" width="48" height="34" rx="2" />
      <rect x="4" y="16" width="56" height="10" rx="2" />
      <path d="M32 16v42" />
      <path d="M32 16c-6-10-18-10-16-3 1 4 10 4 16 3zM32 16c6-10 18-10 16-3-1 4-10 4-16 3z" />
    </svg>
  );
}
export function Star({ className }: P) {
  return (
    <svg viewBox="0 0 48 48" className={className} fill={G}>
      <path d="M24 2l4.2 15.8L44 24l-15.8 6.2L24 46l-4.2-15.8L4 24l15.8-6.2z" />
    </svg>
  );
}
export function Candle({ className }: P) {
  return (
    <svg viewBox="0 0 32 72" className={className}>
      <ellipse className="flicker" cx="16" cy="12" rx="5" ry="10" fill="#E8C66E" opacity=".95" />
      <ellipse cx="16" cy="15" rx="2" ry="4" fill="#FBFAF6" opacity=".9" />
      <rect x="9" y="26" width="14" height="44" rx="2" fill="#F6EEDC" />
      <path d="M9 30c3 3 5 0 7 3s5 0 7-2" stroke="#d8c49a" fill="none" />
    </svg>
  );
}
export function Snowflake({ className }: P) {
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" stroke={G} strokeWidth="1.6" strokeLinecap="round">
      <path d="M24 4v40M6.7 14l34.6 20M6.7 34l34.6-20M24 10l-4-4M24 10l4-4M24 38l-4 4M24 38l4 4" />
    </svg>
  );
}

/** Gold hairline with a small star — used to separate sections. */
export function Divider({ className }: P) {
  return (
    <div className={cx('flex items-center gap-3 text-signal/70', className)}>
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-signal/50" />
      <Star className="h-2.5 w-2.5" />
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-signal/50" />
    </div>
  );
}

/** Gentle snowfall. Cheap CSS animation; hidden for reduced-motion users. */
export function Snow({ count = 28, className }: { count?: number; className?: string }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: (i * 37) % 100,
        size: 1.5 + ((i * 13) % 4),
        dur: 9 + ((i * 7) % 12),
        delay: -((i * 11) % 20),
        drift: ((i % 5) - 2) * 18,
        op: 0.25 + ((i * 3) % 5) / 10,
      })),
    [count],
  );
  return (
    <div aria-hidden className={cx('pointer-events-none fixed inset-0 z-0 overflow-hidden', className)}>
      {flakes.map((f, i) => (
        <span
          key={i}
          className="flake"
          style={{ left: `${f.left}%`, width: f.size, height: f.size, opacity: f.op, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s`, ['--drift' as string]: `${f.drift}px` }}
        />
      ))}
    </div>
  );
}
