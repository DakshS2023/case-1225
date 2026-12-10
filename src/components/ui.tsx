import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, Lock, X } from 'lucide-react';
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { clock, cx } from '../lib/format';
import { useSession } from '../state/session';

// ---------------------------------------------------------------- Button
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'amber';
export function Button({ variant = 'primary', size = 'md', loading, icon, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean; icon?: ReactNode }) {
  const v = {
    primary: 'bg-gradient-to-b from-[#ecd498] to-signal text-pine hover:brightness-105 font-semibold shadow-[0_6px_18px_-8px_rgba(221,191,126,0.6)]',
    secondary: 'border border-line bg-navy2 text-paper hover:border-signal/60',
    ghost: 'text-steel hover:text-paper hover:bg-navy2',
    danger: 'bg-berry text-cream hover:bg-[#8f2333] font-semibold border border-crit/50',
    amber: 'bg-amber text-pine hover:brightness-105 font-semibold',
  }[variant];
  const s = { sm: 'h-9 px-3.5 text-[13px] rounded-full gap-1.5', md: 'h-12 px-5 text-[15px] rounded-full gap-2', lg: 'h-14 px-6 text-base rounded-full gap-2.5' }[size];
  return (
    <button {...rest} disabled={rest.disabled || loading} className={cx('inline-flex select-none items-center justify-center whitespace-nowrap transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40', v, s, className)}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

/** Button that runs an async handler and shows a spinner meanwhile. */
export function AsyncButton({ onRun, ...rest }: Omit<Parameters<typeof Button>[0], 'onClick'> & { onRun: () => Promise<unknown> | unknown }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      {...rest}
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await onRun();
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}

// ---------------------------------------------------------------- Surfaces
export function Card({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={cx('card relative overflow-hidden', onClick && 'cursor-pointer transition hover:border-signal/50 active:scale-[0.995]', className)}>
      {children}
    </div>
  );
}

export function SectionTitle({ kicker, title, right, className }: { kicker?: string; title: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cx('mb-3 flex items-end justify-between gap-3', className)}>
      <div>
        {kicker && <div className="label mb-1">{kicker}</div>}
        <h2 className="font-display text-[22px] font-semibold text-paper">{title}</h2>
      </div>
      {right}
    </div>
  );
}

export function PageHeader({ kicker, title, sub, right }: { kicker: string; title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-[60%] flex-1">
        <div className="label mb-1.5 text-signal">{kicker}</div>
        <h1 className="font-display text-[30px] font-semibold leading-tight">{title}</h1>
        {sub && <p className="mt-1 text-sm text-steel">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

// ---------------------------------------------------------------- Badges
const CLASS_COLORS: Record<string, string> = {
  RESTRICTED: 'text-steel border-steel/40',
  CONFIDENTIAL: 'text-signal border-signal/40',
  SECRET: 'text-amber border-amber/50',
  'TOP SECRET': 'text-crit border-crit/60',
};
export function ClassBadge({ c, className }: { c: string; className?: string }) {
  return <span className={cx('inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-medium tracking-[0.16em]', CLASS_COLORS[c] ?? CLASS_COLORS.RESTRICTED, className)}>{c}</span>;
}

export function Badge({ tone = 'steel', children, className, dot }: { tone?: 'steel' | 'signal' | 'amber' | 'crit' | 'green'; children: ReactNode; className?: string; dot?: boolean }) {
  const t = { steel: 'bg-steel/10 text-steel', signal: 'bg-signal/15 text-signal', amber: 'bg-amber/15 text-amber', crit: 'bg-crit/20 text-[#f0a0a8]', green: 'bg-emerald-400/10 text-emerald-200' }[tone];
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.1em]', t, className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current blink" />}
      {children}
    </span>
  );
}

export function StatusPill({ status }: { status: 'locked' | 'live' | 'closed' }) {
  if (status === 'live') return <Badge tone="crit" dot>Live now</Badge>;
  if (status === 'closed') return <Badge tone="steel">Finished</Badge>;
  return <Badge tone="steel">Coming up</Badge>;
}

export function Stat({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: ReactNode; accent?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="label mb-1">{label}</div>
      <div className={cx('font-display text-2xl font-extrabold tabular-nums tracking-tight', accent && 'text-signal')}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-steel">{sub}</div>}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="label mb-1.5 block">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-steel">{hint}</span>}
    </label>
  );
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-line px-6 py-10 text-center">
      <div className="mb-3 text-steel">{icon ?? <Lock className="h-6 w-6" />}</div>
      <div className="font-display text-base font-bold">{title}</div>
      {children && <div className="mt-1 max-w-xs text-sm text-steel">{children}</div>}
    </div>
  );
}

export function Spinner({ label = 'Lighting the candles' }: { label?: string }) {
  return (
    <div className="night flex min-h-[100dvh] flex-col items-center justify-center gap-5">
      <Logo />
      <div className="relative h-px w-40 overflow-hidden bg-line">
        <div className="sweep absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-signal to-transparent" />
      </div>
      <div className="label">{label}</div>
    </div>
  );
}

export function Logo({ size = 'md', sub = true }: { size?: 'sm' | 'md' | 'lg' | 'xl'; sub?: boolean }) {
  const t = { sm: 'text-[19px]', md: 'text-3xl', lg: 'text-[52px]', xl: 'text-[9vw] lg:text-[8rem]' }[size];
  return (
    <div className="select-none">
      <div className={cx('font-display font-bold leading-none tracking-[-0.01em]', t)}>
        Case <span className="gold-text italic">1225</span>
      </div>
      {sub && size !== 'sm' && <div className={cx('label mt-2 !text-signal/80', size === 'xl' && '!text-lg !tracking-[0.5em]')}>A Christmas Mystery</div>}
    </div>
  );
}

// ---------------------------------------------------------------- Sheet / modal
export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  // Portal: sheets must sit above the fixed tab bar regardless of where they are rendered.
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/70 backdrop-blur-[2px]" onClick={onClose} />
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className={cx('relative max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl border border-line bg-navy safe-bottom sm:rounded-2xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-navy/95 px-5 py-3.5 backdrop-blur">
              <div className="font-display text-base font-bold">{title}</div>
              <button onClick={onClose} className="-mr-2 rounded-md p-2 text-steel hover:text-paper" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

// ---------------------------------------------------------------- Time
export function useNow(offset = 0, every = 250) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset), every);
    return () => clearInterval(t);
  }, [offset, every]);
  return now;
}

export function remainingOf(t: { endsAt: number | null; pausedRemainingMs: number | null }, now: number): number | null {
  if (t.endsAt) return Math.max(0, t.endsAt - now);
  if (t.pausedRemainingMs !== null && t.pausedRemainingMs !== undefined) return t.pausedRemainingMs;
  return null;
}

export function Countdown({ t, offset, className, warnAt = 30_000 }: { t: { endsAt: number | null; pausedRemainingMs: number | null }; offset: number; className?: string; warnAt?: number }) {
  const now = useNow(offset);
  const rem = remainingOf(t, now);
  if (rem === null) return null;
  const paused = !t.endsAt;
  return (
    <span className={cx('font-mono tabular-nums', rem === 0 ? 'text-crit' : rem < warnAt ? 'text-amber' : 'text-paper', paused && 'opacity-60', className)}>
      {clock(rem)}
      {paused && <span className="ml-1.5 text-[0.6em] tracking-widest">PAUSED</span>}
    </span>
  );
}

// ---------------------------------------------------------------- Assets
export function AssetImage({ id, className, display, alt = '' }: { id: string | null; className?: string; display?: boolean; alt?: string }) {
  const { backend } = useSession();
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (id && backend) backend.getAsset(id, display).then((d) => live && setSrc(d));
    return () => {
      live = false;
    };
  }, [id, backend, display]);
  if (!id) return null;
  if (!src) return <div className={cx('animate-pulse bg-navy2', className)} />;
  return <img src={src} alt={alt} className={cx('object-cover', className)} />;
}

export function Avatar({ name, assetId, size = 44, className }: { name: string; assetId?: string | null; size?: number; className?: string }) {
  return (
    <div className={cx('relative shrink-0 overflow-hidden rounded-lg border border-line bg-navy2', className)} style={{ width: size, height: size }}>
      {assetId ? (
        <AssetImage id={assetId} className="h-full w-full" />
      ) : (
        <div className="flex h-full w-full items-center justify-center font-display font-bold text-steel" style={{ fontSize: size * 0.36 }}>
          {name.slice(0, 1).toUpperCase()}
          <span className="text-signal/70">{name.slice(1, 2).toLowerCase()}</span>
        </div>
      )}
    </div>
  );
}

export function Collapsible({ title, children, defaultOpen = false }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-lg border border-line">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium">
        {title}
        <span className="font-mono text-xs text-steel">{open ? '−' : '+'}</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="border-t border-line px-4 py-3 text-sm text-steel">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function DevBanner() {
  return (
    <div className="relative z-50 bg-berry px-3 py-1 text-center text-[10px] font-semibold uppercase tracking-[0.2em] text-cream/90">
      Rehearsal mode · local data · not secure
    </div>
  );
}
