import { AnimatePresence, motion } from 'framer-motion';
import { Gamepad2, Home as HomeIcon, Trophy, Users, Vote } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Ornament } from '../../components/Decor';
import { Button } from '../../components/ui';
import { cx } from '../../lib/format';

const KEY = (pid: string) => `case1225.onboarded.v4.${pid}`;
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
  { icon: <Ornament className="h-14 w-14" />, title: 'There’s a Grinch among us', text: 'Tonight everyone plays five games together. Win them as a group — but one of you is secretly the Grinch, trying to make the group lose. Vote for them at the end: 7 or more correct votes and the Grinch is caught.' },
  { icon: <Users className="h-10 w-10" />, title: 'Group vs Grinch', text: 'Every game the group wins gives +10 Group points. Every game the group loses gives the Grinch +10. Great teamwork can earn bonus Group points.' },
  { icon: <Gamepad2 className="h-10 w-10" />, title: 'The games are real', text: 'Silent Santa, 1–25, Taboo, The Memory Test and Face Down. Your phone shows the rules and, sometimes, a phrase or a card just for you — so keep your screen to yourself.' },
  { icon: <Trophy className="h-10 w-10" />, title: 'Watch everyone', text: 'Someone keeps getting it “wrong”? Someone saying odd things? Make a mental note. You’ll need it for the final vote.' },
  { icon: <Vote className="h-10 w-10" />, title: 'Four buttons, that’s all', text: 'Home · Game · Score · Vote. That’s everything you need tonight.' },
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
                <HomeIcon className="h-5 w-5" /> <Gamepad2 className="h-5 w-5" /> <Trophy className="h-5 w-5" /> <Vote className="h-5 w-5" />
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
