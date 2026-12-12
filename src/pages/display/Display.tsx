/**
 * /display — the public TV. Unauthenticated and read-only: it receives only the public
 * DisplayView (no Grinch identity, missions, ballots or envelope contents before the reveal).
 */
import type { DisplayView } from '@engine/views.ts';
import { AnimatePresence, motion } from 'framer-motion';
import { Maximize, Volume2, VolumeX } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Candle, Divider, Holly, Snow } from '../../components/Decor';
import { AssetImage, Countdown, Logo, Spinner, useNow } from '../../components/ui';
import { markerUrl } from '../../lib/ar';
import { cx } from '../../lib/format';
import { armAudio, playCue } from '../../lib/sound';
import { useSession } from '../../state/session';
import { useView, ViewProvider } from '../../state/view';

export default function Display() {
  const { backend } = useSession();
  if (!backend) return <Spinner />;
  return (
    <ViewProvider backend={backend} as="display" fallback={<Spinner label="Connecting the screen" />}>
      <Screen />
    </ViewProvider>
  );
}

const useDV = () => useView<DisplayView>();

function Screen() {
  const { view, offset } = useDV();
  const [armed, setArmed] = useState(false);
  const [muted, setMuted] = useState(false);
  const lastCue = useRef<string | null | undefined>(undefined);
  const now = useNow(offset, 1000);

  useEffect(() => {
    const id = view.cue?.id ?? null;
    if (lastCue.current !== undefined && id !== lastCue.current && view.cue?.sound && armed && !muted) playCue(view.cue.sound);
    lastCue.current = id;
  }, [view.cue, armed, muted]);

  const scene = pickScene(view, now);

  return (
    <div className="night-lg relative h-[100dvh] w-full cursor-default overflow-hidden text-paper">
      <Snow count={60} />
      <Holly className="pointer-events-none absolute -left-[1vw] bottom-[2vh] w-[9vw] text-[#3f7a58] opacity-50" />
      <Holly className="pointer-events-none absolute -right-[1vw] top-[7vh] w-[8vw] -scale-x-100 text-[#3f7a58] opacity-40" />
      <TopBar />
      <AnimatePresence mode="wait">
        <motion.div key={scene.key} initial={{ opacity: 0, scale: 1.02 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }} className="absolute inset-0 flex items-center justify-center px-[6vw] pb-[8vh] pt-[10vh]">
          {scene.node}
        </motion.div>
      </AnimatePresence>
      {(view.timer.endsAt || view.timer.pausedRemainingMs !== null) && !scene.key.startsWith('reveal') && (
        <div className="absolute bottom-[4vh] right-[4vw] text-right">
          <div className="label !text-[1.1vw]">{view.timer.label || 'Countdown'}</div>
          <Countdown t={view.timer} offset={offset} className="text-[4.2vw] font-bold leading-none" />
        </div>
      )}
      {!armed && (
        <button onClick={() => { armAudio(); setArmed(true); void document.documentElement.requestFullscreen?.().catch(() => undefined); }} className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-ink/90 backdrop-blur">
          <Logo size="lg" />
          <span className="rounded-full border border-signal/50 px-6 py-3 text-sm font-semibold tracking-[0.3em] text-signal">CLICK TO START THE SCREEN · SOUND ON</span>
        </button>
      )}
      <div className="absolute bottom-3 left-3 z-40 flex gap-1 opacity-20 transition hover:opacity-100">
        <button onClick={() => setMuted(!muted)} className="rounded p-2 text-steel hover:text-paper" title={muted ? 'Unmute' : 'Mute'}>{muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}</button>
        <button onClick={() => void document.documentElement.requestFullscreen?.()} className="rounded p-2 text-steel hover:text-paper" title="Fullscreen"><Maximize className="h-5 w-5" /></button>
      </div>
    </div>
  );
}

function TopBar() {
  const { view } = useDV();
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const stage = view.stages[view.event.stageIndex];
  return (
    <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-[3vw] py-[2.2vh] text-[1.05vw] font-semibold uppercase tracking-[0.25em] text-steel">
      <div className="flex items-center gap-[1vw]">
        <span className={cx('h-[0.7vw] w-[0.7vw] rounded-full', view.event.status === 'live' ? 'blink bg-amber' : view.event.status === 'paused' ? 'bg-crit' : 'bg-steel')} />
        <span className="font-display text-[1.4vw] normal-case tracking-normal text-paper">Case <i className="gold-text">1225</i></span> · {view.event.status === 'paused' ? 'A short pause' : 'There is a Grinch among us'}
      </div>
      <div className="hidden md:block">{stage?.title}</div>
      <div>{clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
    </div>
  );
}

function pickScene(v: DisplayView, now: number): { key: string; node: ReactNode } {
  const p = v.party;
  if (p.reveal && v.scene === 'reveal') return { key: `reveal-${v.revealStep}`, node: <RevealScene step={v.revealStep} /> };
  // Announcements hold the screen for 20 s, then the live game comes back.
  if (v.scene === 'announcement' && v.announcement && now - v.announcement.at < 20_000) return { key: `ann-${v.announcement.id}`, node: <Headline kicker={v.announcement.tone === 'critical' ? 'Attention, everyone' : 'Announcement'} title={v.announcement.headline} sub={v.announcement.sub} tone={v.announcement.tone} /> };
  if (v.scene === 'leaderboard') return { key: 'score', node: <Scoreboard /> };
  if (v.event.status === 'paused') return { key: 'paused', node: <Headline kicker="Stand by" title="A short pause." sub="Timers are frozen. Back in a moment." /> };
  if (p.vote.status !== 'closed' && !p.reveal) return { key: `vote-${p.vote.status}`, node: <VoteScene /> };
  const k = p.current;
  if (k && p.games[k].status === 'live') {
    if (k === 'silent') return { key: `silent-${p.games.silent.index}`, node: <SilentScene /> };
    if (k === 'count') return { key: 'count', node: <CountScene /> };
    if (k === 'taboo') return { key: 'taboo', node: <TabooScene /> };
    if (k === 'memory') return { key: `memory-${p.games.memory.phase}`, node: <MemoryScene /> };
    if (k === 'facedown') return { key: 'facedown', node: <FacedownScene /> };
  }
  if (v.event.status === 'standby' || v.event.stageIndex === 0) return { key: 'opening', node: <Opening /> };
  const stage = v.stages[v.event.stageIndex];
  return { key: `stage-${stage?.id}`, node: <Headline kicker={stage?.kind === 'break' ? 'Time to relax' : 'Wintergate Hall'} title={stage?.tvHeadline || stage?.title || ''} sub={stage?.kind === 'break' ? `${stage.tvSub}\n📵 Phones down — enjoy the break.` : stage?.tvSub} tone={stage?.kind === 'break' ? 'festive' : 'info'} /> };
}

// ---------------------------------------------------------------- building blocks
function Headline({ kicker, title, sub, tone = 'info' }: { kicker?: string; title: string; sub?: string; tone?: string }) {
  const color = tone === 'critical' ? 'text-crit' : tone === 'alert' ? 'text-amber' : tone === 'festive' ? 'text-[#9fd0a8]' : 'text-signal';
  return (
    <div className="w-full max-w-[85vw] text-center">
      {kicker && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2 }} className={cx('mb-[3vh] text-[1.3vw] font-semibold uppercase tracking-[0.45em]', color)}>{kicker}</motion.div>}
      <motion.h1 initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.9 }} className="font-display text-[5.6vw] font-semibold leading-[1.05]">{title}</motion.h1>
      {sub && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className="mx-auto mt-[3.5vh] max-w-[70vw] whitespace-pre-line text-[2vw] leading-snug text-steel">{sub}</motion.p>}
      <motion.div initial={{ opacity: 0, scaleX: 0 }} animate={{ opacity: 1, scaleX: 1 }} transition={{ delay: 0.5, duration: 1.2 }} className="mx-auto mt-[4vh] w-[26vw]"><Divider /></motion.div>
    </div>
  );
}
function Kicker({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('text-[1.3vw] font-semibold uppercase tracking-[0.45em] text-signal', className)}>{children}</div>;
}
function Big({ t }: { t: { endsAt: number | null; pausedRemainingMs: number | null } }) {
  const { offset } = useDV();
  if (!t.endsAt && t.pausedRemainingMs === null) return null;
  return <Countdown t={t} offset={offset} className="text-[6vw] font-semibold" />;
}
function QR({ value, size = '14vw' }: { value: string; size?: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    void QRCode.toDataURL(value, { margin: 1, width: 600, color: { dark: '#0b0b0b', light: '#ffffff' } }).then(setSrc);
  }, [value]);
  return <div className="rounded-[1vw] bg-white p-[0.8vw] shadow-2xl" style={{ width: size, height: size }}>{src && <img src={src} alt="" className="h-full w-full" />}</div>;
}

// ---------------------------------------------------------------- scenes
function Opening() {
  const { view } = useDV();
  const origin = window.location.origin;
  return (
    <div className="flex w-full items-center justify-between gap-[5vw]">
      <div>
        <div className="flex items-end gap-[2vw]">
          <Logo size="xl" sub={false} />
          <Candle className="mb-[1vh] h-[16vh] w-[3vw]" />
        </div>
        <div className="mt-[3vh] font-display text-[2.4vw] italic text-signal">There is a Grinch among us</div>
        <div className="mt-[2vh] max-w-[42vw] text-[1.6vw] text-paper/75">Eleven guests. Five games. Everyone together — but one of you is secretly the Grinch.</div>
      </div>
      <div className="flex gap-[2.5vw]">
        <div className="text-center">
          <QR value={origin} />
          <div className="mt-[1.5vh] font-display text-[1.6vw]">Scan to join</div>
          <div className="text-[1vw] text-steel">tap your name, enter your PIN</div>
        </div>
        {view.ar.enabled && (
          <div className="text-center">
            <QR value={markerUrl('PRACTICE', origin)} size="10vw" />
            <div className="mt-[1.5vh] font-display text-[1.3vw]">Practice marker</div>
          </div>
        )}
      </div>
    </div>
  );
}

function Scoreboard() {
  const { view } = useDV();
  const sc = view.party.score;
  return (
    <div className="w-full max-w-[75vw] text-center">
      <Kicker className="mb-[4vh]">The score</Kicker>
      <div className="grid grid-cols-2 gap-[4vw]">
        <motion.div initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} className="rounded-[1.5vw] border border-[#5FA77E]/60 bg-[#5FA77E]/10 py-[5vh]">
          <div className="text-[1.6vw] font-semibold uppercase tracking-[0.3em] text-[#9fd0a8]">The Group</div>
          <div className="font-display text-[10vw] font-semibold leading-none">{sc.group}</div>
        </motion.div>
        <motion.div initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 }} className="rounded-[1.5vw] border border-crit/60 bg-crit/10 py-[5vh]">
          <div className="text-[1.6vw] font-semibold uppercase tracking-[0.3em] text-crit">The Grinch</div>
          <div className="font-display text-[10vw] font-semibold leading-none">{sc.grinch}</div>
        </motion.div>
      </div>
      <div className="mt-[4vh] flex justify-center gap-[1.5vw]">
        {Object.values(view.party.games).sort((a, b) => a.number - b.number).map((g) => (
          <div key={g.key} className={cx('rounded-[0.8vw] border px-[1.4vw] py-[1vh] text-[1.3vw]', g.outcome === 'group' ? 'border-[#5FA77E]/60 text-[#9fd0a8]' : g.outcome === 'grinch' ? 'border-crit/60 text-crit' : 'border-line text-steel')}>
            {g.title}{g.outcome ? (g.outcome === 'group' ? ' ✓' : ' ✗') : ''}
          </div>
        ))}
      </div>
    </div>
  );
}

function Counter({ items }: { items: [string, number | string, string?][] }) {
  return (
    <div className="mt-[4vh] flex justify-center gap-[4vw]">
      {items.map(([label, value, color]) => (
        <div key={label}>
          <div className="label !text-[1.1vw]">{label}</div>
          <div className={cx('font-display text-[6vw] font-semibold leading-none tabular-nums', color)}>{value}</div>
        </div>
      ))}
    </div>
  );
}

function SilentScene() {
  const { view } = useDV();
  const g = view.party.games.silent;
  // The phrase itself is NEVER sent to the TV — the listener can see the screen.
  return (
    <div className="text-center">
      <Kicker>Silent Santa</Kicker>
      <h1 className="mt-[2vh] font-display text-[6vw] font-semibold leading-none">Read my lips…</h1>
      <p className="mt-[3vh] text-[2.2vw] text-paper/80">🎧 {g.listener ?? 'The listener'} is wearing the headphones · phrase {Math.min(g.index + 1, g.total)} of {g.total}</p>
      <Counter items={[['Correct', g.right, 'text-[#9fd0a8]'], ['Missed', g.wrong, 'text-crit'], ['Needed', g.target]]} />
      {(g.endsAt || g.pausedRemainingMs !== null) && <div className="mt-[3vh]"><Big t={g} /></div>}
    </div>
  );
}

function CountScene() {
  const { view } = useDV();
  const g = view.party.games.count;
  return (
    <div className="text-center">
      <Kicker>Count to {g.goal}</Kicker>
      <motion.div key={g.count} initial={{ scale: 1.3, opacity: 0.5 }} animate={{ scale: 1, opacity: 1 }} className="font-display text-[22vw] font-semibold leading-none tabular-nums">{g.count}</motion.div>
      <div className="mt-[2vh] flex justify-center gap-[1.5vw]">
        {Array.from({ length: g.maxChances }).map((_, i) => (
          <motion.span key={i} animate={i >= g.chances ? { scale: [1.4, 1] } : {}} className={cx('text-[4vw]', i < g.chances ? 'opacity-100' : 'opacity-20 grayscale')}>❤️</motion.span>
        ))}
      </div>
      <p className="mt-[2vh] text-[1.8vw] text-steel">Two voices at once = lose a chance and start again</p>
    </div>
  );
}

function TabooScene() {
  const { view } = useDV();
  const g = view.party.games.taboo;
  // The card is NEVER sent to the TV.
  return (
    <div className="text-center">
      <Kicker>Taboo</Kicker>
      <h1 className="mt-[2vh] font-display text-[5.5vw] font-semibold leading-none">{g.describer ? `${g.describer} is describing` : 'Who is describing?'}</h1>
      <p className="mt-[2vh] text-[2vw] text-paper/80">📵 Phones down — shout out your guesses!</p>
      <Counter items={[['Guessed', g.got, 'text-[#9fd0a8]'], ['Skipped', g.skipped], ['Oops', g.buzzed, 'text-crit'], ['Needed', g.target]]} />
      {(g.endsAt || g.pausedRemainingMs !== null) && <div className="mt-[3vh]"><Big t={g} /></div>}
    </div>
  );
}

function MemoryScene() {
  const { view } = useDV();
  const g = view.party.games.memory;
  if (g.image && (g.phase === 'show' || g.phase === 'compare'))
    return (
      <div className="flex h-full w-full flex-col items-center justify-center">
        <div className="mb-[1.5vh] flex w-full items-center justify-between">
          <Kicker>{g.phase === 'show' ? 'Memorise every ornament' : 'What has changed, been added or removed?'}</Kicker>
          {(g.endsAt || g.pausedRemainingMs !== null) && <Big t={g} />}
        </div>
        <AssetImage id={g.image} display className="max-h-[70vh] w-auto max-w-full rounded-[1vw] border border-line !object-contain shadow-2xl" />
      </div>
    );
  return (
    <div className="text-center">
      <Kicker>The Memory Test</Kicker>
      <h1 className="mt-[2vh] font-display text-[6vw] font-semibold leading-none">{g.phase === 'hidden' ? 'The picture has gone…' : 'Get ready to look closely'}</h1>
      {g.phase === 'hidden' && <p className="mt-[3vh] text-[2.2vw] text-paper/80">What do you remember?</p>}
      {g.found > 0 && <Counter items={[['Spotted', g.found, 'text-[#9fd0a8]'], ['Needed', g.target]]} />}
    </div>
  );
}

function FacedownScene() {
  const { view } = useDV();
  const f = view.party.games.facedown;
  const danger = f.total > f.threshold;
  return (
    <div className="w-full text-center">
      <Kicker>Face Down</Kicker>
      <div className="mt-[1vh] text-[1.6vw] text-steel">Even cards add · Odd cards subtract · J Q K are zero · Over {f.threshold}: the Grinch wins</div>
      <motion.div key={f.total} initial={{ scale: 1.2, opacity: 0.4 }} animate={{ scale: 1, opacity: 1 }} className={cx('mt-[2vh] font-display text-[14vw] font-semibold leading-none tabular-nums', danger ? 'text-crit' : 'text-paper')}>{f.total}</motion.div>
      <div className="mx-auto mt-[4vh] flex max-w-[85vw] flex-wrap justify-center gap-[0.8vw]">
        {f.cards.map((c) => (
          <motion.div key={c.id} initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} className="flex h-[12vh] w-[5.5vw] flex-col items-center justify-center rounded-[0.5vw] bg-cream text-pine shadow-xl">
            <span className="font-display text-[2.4vw] font-bold">{c.rank}</span>
            <span className={cx('text-[1vw] font-bold', c.value > 0 ? 'text-[#2f6b4a]' : c.value < 0 ? 'text-berry' : 'text-pine/50')}>{c.value > 0 ? `+${c.value}` : c.value}</span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function VoteScene() {
  const { view } = useDV();
  const v = view.party.vote;
  return (
    <div className="text-center">
      <Kicker className="!text-crit">{v.status === 'open' ? 'The final vote' : 'The votes are in'}</Kicker>
      <h1 className="mt-[2vh] font-display text-[7vw] font-semibold leading-none">Who is the Grinch?</h1>
      <div className="mt-[5vh] flex justify-center gap-[0.8vw]">
        {Array.from({ length: v.total }).map((_, i) => (
          <motion.span key={i} className={cx('h-[3vw] w-[3vw] rounded-full border-2', i < v.submitted ? 'border-signal bg-signal' : 'border-line')} animate={i < v.submitted ? { scale: [1.3, 1] } : {}} />
        ))}
      </div>
      <p className="mt-[3vh] text-[2vw] text-steel">{v.submitted} of {v.total} votes cast · 7 correct votes and the Grinch is caught</p>
    </div>
  );
}

function RevealScene({ step }: { step: number }) {
  const { view } = useDV();
  const r = view.party.reveal!;
  if (step === 0) return <Headline kicker="Case 1225" title="Case closed." sub="The Grinch has been with us all night. Let’s find out who." tone="critical" />;
  if (step === 1)
    return (
      <div className="w-full max-w-[70vw]">
        <Kicker className="mb-[4vh] text-center">The vote</Kicker>
        <div className="space-y-[1.6vh]">
          {r.counts.map((c, i) => (
            <motion.div key={c.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.2 }} className="flex items-center gap-[2vw]">
              <span className="w-[16vw] font-display text-[2.6vw] font-semibold">{c.name}</span>
              <motion.span className="h-[4vh] rounded-full bg-signal" initial={{ width: 0 }} animate={{ width: `${(c.votes / Math.max(1, r.totalVotes)) * 45}vw` }} transition={{ delay: 0.3 + i * 0.2, duration: 0.8 }} />
              <span className="font-display text-[2.6vw] font-semibold">{c.votes}</span>
            </motion.div>
          ))}
        </div>
      </div>
    );
  if (step === 2)
    return (
      <div className="text-center">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.5 }} className="text-[1.6vw] font-semibold uppercase tracking-[0.5em] text-crit">The Grinch is</motion.div>
        <motion.h1 initial={{ opacity: 0, scale: 0.7, filter: 'blur(20px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} transition={{ delay: 2.2, duration: 1.6 }} className="mt-[4vh] font-display text-[13vw] font-semibold leading-none">{r.grinchName}</motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 4 }} className="mt-[4vh] text-[2.2vw] text-steel">
          {r.correctCount} of {r.totalVotes} guessed correctly — {r.caught ? <b className="text-[#9fd0a8]">the Grinch is caught!</b> : <b className="text-crit">the Grinch got away!</b>}
        </motion.p>
      </div>
    );
  if (step === 3)
    return (
      <div className="w-full max-w-[80vw]">
        <Kicker className="mb-[3vh] text-center !text-crit">The Grinch’s secret missions</Kicker>
        <div className="grid grid-cols-1 gap-[1.6vh]">
          {r.missions.map((m, i) => (
            <motion.div key={m.name} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.5 }} className="flex items-center gap-[2vw] rounded-[0.8vw] border border-line bg-navy/70 px-[2vw] py-[1.6vh]">
              <span className="w-[22vw] font-display text-[1.9vw] font-semibold">{m.name}</span>
              <span className="flex-1 text-[1.3vw] text-paper/80">{m.description}</span>
              <span className={cx('w-[10vw] text-right text-[1.6vw] font-semibold', m.status === 'success' ? 'text-crit' : 'text-steel')}>{m.status === 'success' ? `+${m.points}` : 'Not done'}</span>
            </motion.div>
          ))}
        </div>
      </div>
    );
  if (step === 4)
    return (
      <div className="w-full max-w-[75vw] text-center">
        <Kicker className="mb-[4vh]">The final score — secret points included</Kicker>
        <div className="grid grid-cols-2 gap-[4vw]">
          <div className="rounded-[1.5vw] border border-[#5FA77E]/60 bg-[#5FA77E]/10 py-[5vh]">
            <div className="text-[1.6vw] font-semibold uppercase tracking-[0.3em] text-[#9fd0a8]">The Group</div>
            <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.5 }} className="font-display text-[10vw] font-semibold leading-none">{r.groupPoints}</motion.div>
          </div>
          <div className="rounded-[1.5vw] border border-crit/60 bg-crit/10 py-[5vh]">
            <div className="text-[1.6vw] font-semibold uppercase tracking-[0.3em] text-crit">The Grinch</div>
            <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 1.2 }} className="font-display text-[10vw] font-semibold leading-none">{r.grinchPoints}</motion.div>
          </div>
        </div>
      </div>
    );
  return (
    <div className="text-center">
      <Kicker className="!text-amber">And the winner is…</Kicker>
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1 }} className="mt-[3vh] font-display text-[7vw] font-semibold leading-none">
        {r.pointsWinner === 'group' ? 'The Group!' : r.pointsWinner === 'grinch' ? 'The Grinch!' : 'A draw!'}
      </motion.div>
      <div className="mt-[2vh] text-[2.2vw] text-steel">Group {r.groupPoints} · Grinch {r.grinchPoints}</div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }} className="mt-[5vh] text-[2.4vw]">
        {r.caught ? <>…and the Grinch, <b>{r.grinchName}</b>, was caught by {r.correct.join(', ')}.</> : <>…and the Grinch, <b>{r.grinchName}</b>, got away with it!</>}
      </motion.div>
      <div className="mt-[4vh] font-display text-[2.4vw] italic text-signal">Merry Christmas from Wintergate Hall</div>
    </div>
  );
}
