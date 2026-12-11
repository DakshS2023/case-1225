/**
 * First-login tutorial for the Grinch ONLY (replaces the normal tour on the Grinch's phone).
 * It renders only when the server has sent the Grinch's private data, which nobody else receives.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { Check, EyeOff, Gamepad2, Home as HomeIcon, KeyRound, LogOut, Trophy, Vote } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '../../components/ui';
import { cx } from '../../lib/format';

const KEY = (pid: string) => `case1225.tour.g4.${pid}`;
export function hasSeenGrinchTour(pid: string) {
  try {
    return localStorage.getItem(KEY(pid)) === '1';
  } catch {
    return true;
  }
}
export function setSeenGrinchTour(pid: string, v: boolean) {
  try {
    if (v) localStorage.setItem(KEY(pid), '1');
    else localStorage.removeItem(KEY(pid));
  } catch {
    /* ignore */
  }
}

/** A miniature of the real top bar, with the secret key highlighted. */
function MockHeader({ onKey, tapped }: { onKey: () => void; tapped: boolean }) {
  return (
    <div className="rounded-xl bg-ink px-3 py-2.5 text-paper">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-sm font-semibold">Case <i className="gold-text">1225</i></span>
        <div className="flex items-center gap-1.5">
          <motion.button
            onClick={onKey}
            animate={tapped ? {} : { scale: [1, 1.15, 1] }}
            transition={{ repeat: Infinity, duration: 1.4 }}
            className={cx('relative rounded-full border p-1.5', tapped ? 'border-signal text-signal' : 'border-amber text-amber')}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {!tapped && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-crit" />}
          </motion.button>
          <span className="flex items-center gap-1 rounded-full border border-line px-2 py-1 text-[10px] text-steel"><LogOut className="h-3 w-3" /> Log out</span>
        </div>
      </div>
    </div>
  );
}

export function GrinchTour({ name, onDone, onOpenSecret }: { name: string; onDone: () => void; onOpenSecret: () => void }) {
  const [i, setI] = useState(0);
  const [keyTapped, setKeyTapped] = useState(false);
  const slides: { title: string; body: ReactNode; next?: string; canNext?: boolean }[] = [
    {
      title: 'Before we start…',
      body: (
        <>
          <EyeOff className="mx-auto h-10 w-10 text-berry" />
          <p className="mt-3">This guide is just for you, {name}. Make sure <b>nobody can see your screen</b> right now.</p>
        </>
      ),
      next: 'Nobody’s looking',
    },
    {
      title: 'You are the Grinch.',
      body: (
        <>
          <p>Only you — and the host — know. Everyone plays five games together, and you quietly try to make them lose.</p>
          <div className="mt-3 space-y-1.5 rounded-xl bg-[#efe2c4] px-3 py-2.5 text-left text-sm">
            <div>🎄 Group loses a game → <b>+10 Grinch points</b></div>
            <div>🤫 Secret mission done → <b>bonus points</b> (hidden until the end)</div>
            <div>🗳️ Fewer than <b>7</b> people vote for you → <b>you get away with it</b></div>
          </div>
        </>
      ),
    },
    {
      title: 'Use the app like everyone else',
      body: (
        <>
          <p>Your four buttons at the bottom are exactly the same as everyone’s — use them normally so nothing looks different.</p>
          <div className="mt-3 grid grid-cols-4 gap-1 text-[11px]">
            {[
              [<HomeIcon key="h" className="mx-auto h-5 w-5" />, 'Home'],
              [<Gamepad2 key="g" className="mx-auto h-5 w-5" />, 'Game'],
              [<Trophy key="t" className="mx-auto h-5 w-5" />, 'Score'],
              [<Vote key="v" className="mx-auto h-5 w-5" />, 'Vote'],
            ].map(([ic, t]) => (
              <div key={t as string} className="rounded-lg bg-white/60 py-2 text-berry">{ic}<div className="mt-1 text-pine">{t}</div></div>
            ))}
          </div>
          <p className="mt-3 text-sm text-pine/70">When you’re the describer in Taboo, your phone shows the card just like anyone else’s would.</p>
        </>
      ),
    },
    {
      title: 'Your secret key',
      body: (
        <>
          <p>Only <b>your</b> phone has a little 🔑 at the top. It opens your secret page. A <b>red dot</b> means a private note arrived.</p>
          <div className="mt-3"><MockHeader tapped={keyTapped} onKey={() => setKeyTapped(true)} /></div>
          <p className={cx('mt-2 text-sm', keyTapped ? 'font-semibold text-[#2f6b4a]' : 'text-pine/70')}>{keyTapped ? 'That’s the one! It opens behind a privacy screen — tap “Open”, then “Hide” when you’re done.' : 'Practice: tap the glowing key.'}</p>
        </>
      ),
      canNext: keyTapped,
    },
    {
      title: 'Secret missions',
      body: (
        <>
          <p>Your missions are on your secret page all night. Do them whenever there’s a natural moment — the host watches and marks them.</p>
          <div className="mt-3 rounded-xl bg-ink p-3 text-left text-paper">
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-semibold">Example mission</span>
              <span className="rounded-full bg-crit/20 px-2 py-0.5 text-[10px] font-semibold text-[#f0a0a8]">+10</span>
            </div>
            <p className="mt-1 text-[12px] text-paper/85">Get two people to hum a carol without asking them to. <i>(Just an example — your real missions are on your secret page.)</i></p>
          </div>
          <p className="mt-3 text-sm text-pine/70">Each is worth bonus points. You’ll get a private note when one is marked.</p>
        </>
      ),
    },
    {
      title: 'How to sabotage',
      body: (
        <ul className="space-y-2 text-left text-[15px]">
          <li>🎧 <b>Silent Santa:</b> mumble a little, turn your head.</li>
          <li>🔢 <b>1–25:</b> “accidentally” speak at the same time as someone.</li>
          <li>🗣️ <b>Taboo:</b> vague clues; confident wrong guesses.</li>
          <li>🎄 <b>Memory Test:</b> point at the wrong ornaments.</li>
          <li>🃏 <b>Face Down:</b> push the group to take risks.</li>
        </ul>
      ),
    },
    {
      title: 'How to stay hidden',
      body: (
        <ul className="space-y-2 text-left text-[15px]">
          <li>🎭 Let the group win sometimes — and celebrate with them.</li>
          <li>😅 Own your mistakes cheerfully: “oops, my bad!”</li>
          <li>🕵️ Join the hunt and gently suspect others.</li>
          <li>📱 Don’t check your phone more than anyone else.</li>
          <li>🗳️ In the final vote, vote for someone else.</li>
        </ul>
      ),
    },
    {
      title: 'You’re ready, Grinch.',
      body: (
        <>
          <p>Your missions, your secret points and the full <b>Grinch handbook</b> are on your secret page any time.</p>
          <p className="mt-3 text-sm text-pine/70">You can replay this guide from there too.</p>
        </>
      ),
    },
  ];
  const s = slides[i];
  const last = i === slides.length - 1;
  return (
    <div className="night fixed inset-0 z-[70] flex flex-col px-5 pb-6 pt-10 safe-top safe-bottom">
      <div className="flex justify-between">
        <span className="label !text-crit">Private guide · {i + 1}/{slides.length}</span>
        <button className="text-sm text-steel hover:text-paper" onClick={onDone}>Skip</button>
      </div>
      <div className="flex flex-1 items-center">
        <AnimatePresence mode="wait">
          <motion.div key={i} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.25 }} className="paper w-full p-6 text-center">
            <h2 className="font-display text-[26px] font-semibold leading-tight">{s.title}</h2>
            <div className="mt-3 text-[15px] leading-relaxed text-pine/85">{s.body}</div>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="mb-4 flex justify-center gap-1.5">
        {slides.map((_, j) => <span key={j} className={cx('h-1.5 rounded-full transition-all', j === i ? 'w-6 bg-crit' : 'w-1.5 bg-line')} />)}
      </div>
      <div className="flex gap-2">
        {i > 0 && <Button variant="secondary" size="lg" onClick={() => setI(i - 1)}>Back</Button>}
        {!last ? (
          <Button size="lg" className="flex-1" disabled={s.canNext === false} onClick={() => setI(i + 1)} icon={i === 0 ? <Check className="h-5 w-5" /> : undefined}>{s.next ?? 'Next'}</Button>
        ) : (
          <>
            <Button size="lg" variant="danger" className="flex-1" onClick={onOpenSecret}>My secret page</Button>
            <Button size="lg" className="flex-1" onClick={onDone}>Start playing</Button>
          </>
        )}
      </div>
    </div>
  );
}
