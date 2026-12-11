/**
 * First-login tutorial for the Grinch ONLY (replaces the normal tour on the Grinch's phone).
 * It renders only when the server has sent the Grinch's private data, which nobody else receives.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { Check, EyeOff, Gamepad2, Home as HomeIcon, KeyRound, LogOut, Trophy, Vote, Wallet, Zap } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '../../components/ui';
import { cx } from '../../lib/format';

const KEY = (pid: string) => `case1225.tour.g.${pid}`;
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
          <span className="rounded-full border border-line px-2 py-1 text-[10px]">● Ivy</span>
          <span className="flex items-center gap-1 rounded-full border border-line px-2 py-1 text-[10px] text-steel"><LogOut className="h-3 w-3" /> Log out</span>
        </div>
      </div>
    </div>
  );
}

/** Tap-through practice of asking for a power — nothing is sent anywhere. */
function PowerPractice() {
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  useEffect(() => {
    if (step !== 2) return;
    const t = setTimeout(() => setStep(3), 1800);
    return () => clearTimeout(t);
  }, [step]);
  return (
    <div className="rounded-xl bg-ink p-3 text-left text-paper">
      <div className="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5">
        <Zap className={cx('h-4 w-4', step === 3 ? 'text-steel' : 'text-amber')} />
        <div className="flex-1">
          <div className="text-sm font-semibold">Double Trouble</div>
          <div className="text-[11px] text-steel">{step === 0 ? 'Secretly double the next card.' : step === 1 ? 'Ready to ask the host' : step === 2 ? 'Waiting for the host…' : 'Used'}</div>
        </div>
        {step === 0 && <button onClick={() => setStep(1)} className="rounded-full bg-berry px-3 py-1 text-xs font-semibold text-cream">Use</button>}
      </div>
      {step === 1 && (
        <button onClick={() => setStep(2)} className="mt-2 w-full rounded-full bg-berry py-2 text-xs font-semibold text-cream">Ask the host to approve</button>
      )}
      {step === 3 && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-2 rounded-lg border border-line px-3 py-2 text-[11px]">
          <b className="text-amber">UNKNOWN SENDER</b> · Double Trouble: approved. It’s done. Nobody knows it was you.
        </motion.div>
      )}
      <div className="mt-2 text-center text-[10px] text-steel">{step === 0 ? 'Practice: tap “Use”' : step === 1 ? 'Now tap “Ask the host to approve”' : step === 2 ? 'The host decides when…' : 'That’s all there is to it. (Practice only — nothing was sent.)'}</div>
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
          <p>Only you — and the host — know. Everyone else will spend the evening trying to work out who has been spoiling Christmas.</p>
          <div className="mt-3 rounded-xl bg-[#efe2c4] px-3 py-2.5 text-left text-sm">
            <b>You win</b> if fewer than <b>7</b> of the 12 guests name you in the final vote. You also collect <b>secret Grinch points</b> for every mission you pull off.
          </div>
        </>
      ),
    },
    {
      title: 'Use the app like everyone else',
      body: (
        <>
          <p>Your five buttons at the bottom are exactly the same as everyone’s — use them normally so nothing looks different.</p>
          <div className="mt-3 grid grid-cols-5 gap-1 text-[11px]">
            {[
              [<HomeIcon key="h" className="mx-auto h-5 w-5" />, 'Home'],
              [<Gamepad2 key="g" className="mx-auto h-5 w-5" />, 'Game'],
              [<Trophy key="t" className="mx-auto h-5 w-5" />, 'Points'],
              [<Wallet key="w" className="mx-auto h-5 w-5" />, 'Auction'],
              [<Vote key="v" className="mx-auto h-5 w-5" />, 'Vote'],
            ].map(([ic, t]) => (
              <div key={t as string} className="rounded-lg bg-white/60 py-2 text-berry">{ic}<div className="mt-1 text-pine">{t}</div></div>
            ))}
          </div>
          <p className="mt-3 text-sm text-pine/70">Play to win with your team most of the time — that’s your best disguise.</p>
        </>
      ),
    },
    {
      title: 'Your secret key',
      body: (
        <>
          <p>Only <b>your</b> phone has a little 🔑 at the top. It opens your secret page. A <b>red dot</b> means something new arrived.</p>
          <div className="mt-3"><MockHeader tapped={keyTapped} onKey={() => setKeyTapped(true)} /></div>
          <p className={cx('mt-2 text-sm', keyTapped ? 'font-semibold text-[#2f6b4a]' : 'text-pine/70')}>{keyTapped ? 'That’s the one! Your secret page opens behind a privacy screen — tap “Open”, then “Hide” when you’re done.' : 'Practice: tap the glowing key.'}</p>
        </>
      ),
      canNext: keyTapped,
    },
    {
      title: 'Secret missions',
      body: (
        <>
          <p>Each of the five games has <b>one secret mission</b>. The host switches it on during that game — it then appears on your secret page.</p>
          <div className="mt-3 rounded-xl bg-ink p-3 text-left text-paper">
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-semibold">Face Down</span>
              <span className="rounded-full bg-crit/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#f0a0a8]">Mission active</span>
            </div>
            <p className="mt-1 text-[12px] text-paper/85">Persuade the group to take unnecessary risks, so the total ends up over 50.</p>
          </div>
          <p className="mt-3 text-sm text-pine/70">Missions are done by <b>talking and suggesting</b> — never by cheating. The host decides if it worked: success = <b>+20 Grinch points</b>.</p>
        </>
      ),
    },
    {
      title: 'Special powers',
      body: (
        <>
          <p>Each game also has <b>one special power</b>. When the host offers it, a <b>Use</b> button appears. Using it only <i>asks</i> — the host approves at the right moment.</p>
          <div className="mt-3"><PowerPractice /></div>
        </>
      ),
    },
    {
      title: 'How to stay hidden',
      body: (
        <ul className="space-y-2 text-left text-[15px]">
          <li>🤫 Open your secret page only when nobody is near — then tap <b>Hide</b>.</li>
          <li>📱 Don’t check your phone more than anyone else does.</li>
          <li>🗣️ Sabotage with suggestions: “let’s try it this way…” is deniable.</li>
          <li>🎭 Have a cover story, join the hunt, and gently suspect others.</li>
          <li>🗳️ In the final vote, vote for someone else.</li>
        </ul>
      ),
    },
    {
      title: 'You’re ready, Grinch.',
      body: (
        <>
          <p>Your full <b>Grinch handbook</b> — every mission, every power, and tips — is on your secret page any time.</p>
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
