import { AnimatePresence, motion } from 'framer-motion';
import { PhoneOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Candle, Holly } from '../../components/Decor';
import { Button, useNow } from '../../components/ui';
import { usePV } from './ctx';

const KEY = 'case1225.phonesDown';
const AGAIN_MS = 5 * 60_000; // pops up again if they pick the phone up 5+ minutes later in the same break

/**
 * During breaks (banquet, intermission…) a gentle full-screen reminder asks guests to
 * put their phones down. It appears when the break starts and again whenever someone
 * picks their phone back up 5+ minutes after dismissing it.
 */
export default function PhonesDown() {
  const { view, offset } = usePV();
  const now = useNow(offset, 15_000);
  const stage = view.stages[view.event.stageIndex];
  const next = view.stages[view.event.stageIndex + 1];
  const anyLive = Object.values(view.party.games).some((g) => g.status === 'live');
  const isBreak = stage?.kind === 'break' && view.event.status === 'live' && !anyLive;
  const [dismissed, setDismissed] = useState<{ id: string; at: number } | null>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(KEY) || 'null');
    } catch {
      return null;
    }
  });
  const [, bump] = useState(0);
  useEffect(() => {
    const onShow = () => document.visibilityState === 'visible' && bump((n) => n + 1);
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);

  const show = isBreak && (!dismissed || dismissed.id !== stage.id || now - dismissed.at > AGAIN_MS);
  const close = () => {
    const d = { id: stage.id, at: Date.now() + offset };
    setDismissed(d);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(d));
    } catch {
      /* ignore */
    }
  };

  return (
    <AnimatePresence>
      {show && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="night fixed inset-0 z-[65] flex flex-col items-center justify-center px-6 text-center safe-top safe-bottom">
          <Holly className="absolute right-4 top-16 h-10 w-16 text-[#3f7a58] opacity-70" />
          <motion.div initial={{ scale: 0.9, y: 10 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', damping: 16 }} className="paper w-full max-w-sm p-7">
            <div className="flex items-end justify-center gap-3">
              <Candle className="h-16 w-7" />
              <PhoneOff className="mb-1 h-10 w-10 text-berry" />
              <Candle className="h-16 w-7" />
            </div>
            <div className="label mt-4">{stage.title}</div>
            <h2 className="mt-1 font-display text-[30px] font-semibold leading-tight">Phones down, please 🎄</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-pine/80">
              It’s a break — enjoy the food, the drinks and the company. Nothing happens in the app until the host calls everyone back.
            </p>
            {next && <p className="mt-3 rounded-xl bg-[#efe2c4] px-3 py-2 text-sm">Up next: <b>{next.title}</b>{next.plannedStart ? ` · around ${next.plannedStart}` : ''}</p>}
            <Button size="lg" className="mt-5 w-full" onClick={close}>OK — phone away</Button>
            <p className="mt-3 text-xs text-pine/50">This reminder comes back if you check your phone again during the break.</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
