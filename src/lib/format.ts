export function clock(ms: number) {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
export function time(at: number | null | undefined) {
  if (!at) return '—';
  return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
export function timeSec(at: number | null | undefined) {
  if (!at) return '—';
  return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
export function ago(at: number, now: number) {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}
export function initials(name: string) {
  return name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
}
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
export function aceLabel(mode: string, custom: number) {
  return (
    { one: 'Ace counts as 1 (odd) → −1', eleven: 'Ace counts as 11 (odd) → −11', neutral: 'Ace is neutral → 0', custom: `Ace counts as ${custom >= 0 ? '+' : ''}${custom}`, unset: 'Ace value to be confirmed by the Chief Investigator' } as Record<string, string>
  )[mode] ?? mode;
}
