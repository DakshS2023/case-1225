import { AnimatePresence, motion } from 'framer-motion';
import { Gamepad2, Home as HomeIcon, Trophy, Users, Vote, Wallet } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Ornament } from '../../components/Decor';
import { Button } from '../../components/ui';
import { cx } from '../../lib/format';

const KEY = (pid: string) => `case1225.onboarded.v3.${pid}`;
export function hasOnboarded(pid: string) {
  try {
    return localStorage.getItem(KEY(pid)) === '1';
  } catch {
    return true;
  }
}
export function setOnboarded(pid: string, v: boolean) {
  try {
    if (v) localStorage.setItem(KEY(pid), '1');
    else localStorage.removeItem(KEY(pid));
  } catch {
    /* ignore */
  }
}

const SLIDES: { icon: ReactNode; title: string; text: string }[] = [
  { icon: <Ornament className="h-14 w-14" />, title: 'There is a Grinch among us', text: 'One guest is secretly working against everyone tonight. Play five games, watch closely, and vote for the Grinch at the end. If 7 or more of you get it right, the investigators win.' },
  { icon: <Users className="h-10 w-10" />, title: 'You play in a team', text: 'For team games you’re in one of three teams of four. Teams may change between games — Home always shows your current team.' },
  { icon: <Gamepad2 className="h-10 w-10" />, title: 'The games are real', text: 'Cards, boxes, envelopes, towers. Your phone just shows the instructions, the timer and the results — so put it down and play.' },
  { icon: <Trophy className="h-10 w-10" />, title: 'Points vs credits', text: 'Team points decide the winning team. Credits are your own pocket money for the Christmas Auction. Spending credits never costs your team points.' },
  { icon: <Vote className="h-10 w-10" />, title: 'Five buttons, that’s all', text: 'Home · Game · Points · Auction · Vote. That’s everything you need tonight.' },
];

export function Onboarding({ name, onDone }: { name: string; onDone: () => void }) {
  const [i, setI] = useState(0);
  const s = SLIDES[i];
  const last = i === SLIDES.length - 1;
  return (
    <div className="night fixed inset-0 z-[70] flex flex-col px-5 pb-6 pt-10 safe-top safe-bottom">
      <div className="flex justify-between">
        <span className="label !text-signal">Quick tour · {i + 1}/{SLIDES.length}</span>
        <button className="text-sm text-steel hover:text-paper" onClick={onDone}>Skip</button>
      </div>
      <div className="flex flex-1 items-center">
        <AnimatePresence mode="wait">
          <motion.div key={i} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.3 }} className="paper w-full p-6 text-center">
            <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-berry text-amber">{s.icon}</div>
            {i === 0 && <div className="label">Welcome, {name}</div>}
            <h2 className="mt-1 font-display text-[26px] font-semibold leading-tight">{s.title}</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-pine/80">{s.text}</p>
            {i === 4 && (
              <div className="mt-4 flex justify-center gap-4 text-berry">
                <HomeIcon className="h-5 w-5" /> <Gamepad2 className="h-5 w-5" /> <Trophy className="h-5 w-5" /> <Wallet className="h-5 w-5" /> <Vote className="h-5 w-5" />
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="mb-4 flex justify-center gap-1.5">
        {SLIDES.map((_, j) => <span key={j} className={cx('h-1.5 rounded-full transition-all', j === i ? 'w-6 bg-signal' : 'w-1.5 bg-line')} />)}
      </div>
      <div className="flex gap-2">
        {i > 0 && <Button variant="secondary" size="lg" onClick={() => setI(i - 1)}>Back</Button>}
        <Button size="lg" className="flex-1" onClick={() => (last ? onDone() : setI(i + 1))}>{last ? 'Let the games begin' : 'Next'}</Button>
      </div>
    </div>
  );
}
