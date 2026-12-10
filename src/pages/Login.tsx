import { motion } from 'framer-motion';
import { ArrowLeft, Delete, Monitor, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Candle, Divider, Holly, Snow } from '../components/Decor';
import { DevBanner, Logo } from '../components/ui';
import { IS_DEV_MODE } from '../lib/backend';
import { cx } from '../lib/format';
import { useSession } from '../state/session';

export default function LoginPage() {
  const { backend, session, login } = useSession();
  const nav = useNavigate();
  const [roster, setRoster] = useState<{ id: string; name: string }[]>([]);
  const [who, setWho] = useState<{ id: string; name: string } | null>(null);
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);

  useEffect(() => {
    backend?.roster().then(setRoster).catch(() => setErr('Cannot reach CASE 1225. Check your Wi-Fi and try again.'));
  }, [backend]);

  // Submit automatically on the 4th digit.
  useEffect(() => {
    if (pin.length !== 4 || !who || busy) return;
    setBusy(true);
    setErr('');
    login(who.id, pin)
      .then((s) => nav(s.role === 'admin' ? '/admin' : '/app', { replace: true }))
      .catch((x) => {
        setErr((x as Error).message);
        setPin('');
        setShake((n) => n + 1);
      })
      .finally(() => setBusy(false));
  }, [pin]); // eslint-disable-line react-hooks/exhaustive-deps

  if (session) return <Navigate to={session.role === 'admin' ? '/admin' : '/app'} replace />;

  const press = (d: string) => setPin((p) => (p.length < 4 ? p + d : p));

  return (
    <div className="night relative min-h-[100dvh] overflow-hidden">
      <Snow />
      {IS_DEV_MODE && <DevBanner />}
      <div className="relative z-10 mx-auto flex min-h-[100dvh] max-w-md flex-col px-5 pb-8 pt-12 safe-top">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
          <div className="flex items-end justify-between">
            <div>
              <div className="label mb-5 !text-signal">Wintergate Hall · Christmas Eve</div>
              <Logo size="lg" />
            </div>
            <Candle className="mb-1 h-20 w-9" />
          </div>
          {!who && <p className="mt-5 max-w-xs font-display text-lg italic leading-relaxed text-paper/80">Twelve guests. One mystery. A very merry Christmas.</p>}
          {!who && <Holly className="mt-4 h-8 w-14 text-[#3f7a58]" />}
        </motion.div>

        <div className="mt-8 flex-1">
          {!who ? (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}>
              <Divider className="mb-4" />
              <div className="label mb-3">Who are you?</div>
              <div className="grid grid-cols-3 gap-2">
                {roster.map((p) => (
                  <button key={p.id} onClick={() => setWho(p)} className="rounded-xl border border-line bg-navy/80 px-2 py-4 font-display text-[17px] font-medium transition hover:border-signal/60 active:scale-[0.98]">
                    {p.name}
                  </button>
                ))}
              </div>
              <button onClick={() => setWho({ id: 'daksh', name: 'The Host' })} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line px-3 py-3 text-sm text-steel transition hover:border-amber/60 hover:text-amber">
                <ShieldCheck className="h-4 w-4" /> Host (Chief Investigator)
              </button>
              {err && <p className="mt-4 text-sm text-crit">{err}</p>}
            </motion.div>
          ) : (
            <motion.div initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} className="paper p-5">
              <button type="button" onClick={() => { setWho(null); setPin(''); setErr(''); }} className="label mb-3 flex items-center gap-1.5 hover:text-pine">
                <ArrowLeft className="h-3.5 w-3.5" /> Not you?
              </button>
              <div className="text-center">
                <div className="label">Welcome</div>
                <div className="font-display text-3xl font-semibold">{who.name}</div>
                <p className="mt-1 text-sm text-pine/70">Enter your 4-digit PIN</p>
                <motion.div key={shake} animate={shake ? { x: [0, -10, 10, -6, 6, 0] } : {}} className="my-5 flex justify-center gap-3">
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className={cx('h-4 w-4 rounded-full border-2 border-[#b08a43] transition', i < pin.length && 'bg-berry border-berry')} />
                  ))}
                </motion.div>
                {err && <p className="-mt-2 mb-3 text-sm text-berry">{err}</p>}
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button key={d} disabled={busy} onClick={() => press(d)} className="h-16 rounded-2xl border border-[#d8c49a] bg-white/70 font-display text-2xl font-semibold text-pine transition active:scale-95 active:bg-[#efe2c4]">
                    {d}
                  </button>
                ))}
                <span />
                <button disabled={busy} onClick={() => press('0')} className="h-16 rounded-2xl border border-[#d8c49a] bg-white/70 font-display text-2xl font-semibold text-pine transition active:scale-95 active:bg-[#efe2c4]">
                  0
                </button>
                <button disabled={busy || !pin} onClick={() => setPin((p) => p.slice(0, -1))} className="flex h-16 items-center justify-center rounded-2xl text-pine/70 disabled:opacity-30" aria-label="Delete digit">
                  <Delete className="h-6 w-6" />
                </button>
              </div>
              <p className="mt-4 text-center text-xs text-pine/60">Forgotten your PIN? Ask the host — they can look it up.</p>
              {IS_DEV_MODE && <p className="mt-2 text-center text-[11px] text-berry">Rehearsal mode · host PIN 2512 · guest PINs are in Host → Settings</p>}
            </motion.div>
          )}
        </div>

        <Link to="/display" className="label mt-10 flex items-center justify-center gap-2 hover:text-paper">
          <Monitor className="h-3.5 w-3.5" /> Open the TV screen
        </Link>
      </div>
    </div>
  );
}
