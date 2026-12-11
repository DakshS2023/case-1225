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
import { Countdown, Logo, Spinner, useNow } from '../../components/ui';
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
  const intr = p.games.final.interruption;
  if (intr && intr.endsAt > now) return { key: 'interrupt', node: <Interruption text={intr.text} endsAt={intr.endsAt} /> };
  // Announcements hold the screen for 20 s, then the live game (total, race board, auction…) comes back.
  if (v.scene === 'announcement' && v.announcement && now - v.announcement.at < 20_000) return { key: `ann-${v.announcement.id}`, node: <Headline kicker={v.announcement.tone === 'critical' ? 'Attention, everyone' : 'Announcement'} title={v.announcement.headline} sub={v.announcement.sub} tone={v.announcement.tone} /> };
  if (v.scene === 'leaderboard') return { key: 'lb', node: <Rankings /> };
  if (v.event.status === 'paused') return { key: 'paused', node: <Headline kicker="Stand by" title="A short pause." sub="Timers are frozen. Back in a moment." /> };
  if (p.vote.status !== 'closed' && !p.reveal) return { key: `vote-${p.vote.status}`, node: <VoteScene /> };
  const k = p.current;
  if (k && p.games[k].status === 'live') {
    if (k === 'chaos') return { key: `chaos-${p.games.chaos.current}`, node: <ChaosScene /> };
    if (k === 'facedown') return { key: 'facedown', node: <FacedownScene /> };
    if (k === 'heist') return { key: 'heist', node: <HeistScene /> };
    if (k === 'auction') return { key: `auction-${p.games.auction.envelopes.find((e) => e.status === 'open')?.id ?? 'wait'}`, node: <AuctionScene /> };
    if (k === 'final') return { key: 'final', node: <FinalScene /> };
  }
  if (k === 'facedown' && p.games.facedown.outcome) return { key: 'facedown-done', node: <FacedownScene /> };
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
const ordinal = (n: number | null | undefined) => (n ? ['1st', '2nd', '3rd'][n - 1] : '—');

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
        <div className="mt-[2vh] max-w-[42vw] text-[1.6vw] text-paper/75">Twelve guests. Three teams. Five games. One of you is secretly working against everyone.</div>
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

function Rankings() {
  const { view } = useDV();
  const st = view.party.standings;
  return (
    <div className="w-full max-w-[70vw]">
      <Kicker className="mb-[4vh] text-center">Team rankings</Kicker>
      <div className="space-y-[2vh]">
        {st.map((r, i) => (
          <motion.div key={r.teamId} initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.25 }} className={cx('flex items-center gap-[2vw] rounded-[1vw] border px-[2.5vw] py-[2.5vh]', r.rank === 1 ? 'border-amber/70 bg-amber/10' : 'border-line bg-navy/70')}>
            <span className={cx('w-[4vw] font-display text-[3.5vw] font-semibold', r.rank === 1 ? 'text-amber' : 'text-steel')}>{r.rank}</span>
            <span className="h-[2vw] w-[2vw] rounded-full" style={{ background: r.color }} />
            <span className="flex-1 font-display text-[3.2vw] font-semibold">{r.name}</span>
            <span className="font-display text-[3.5vw] font-semibold tabular-nums">{r.points}</span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function ChaosScene() {
  const { view } = useDV();
  const g = view.party.games.chaos;
  const ch = g.challenges.find((c) => c.id === g.current);
  return (
    <div className="w-full text-center">
      <Kicker>Operation: Christmas Chaos</Kicker>
      <h1 className="mt-[2vh] font-display text-[6vw] font-semibold leading-none">{ch?.name ?? 'Get ready'}</h1>
      <p className="mx-auto mt-[3vh] max-w-[65vw] whitespace-pre-line text-[1.9vw] text-paper/80">{ch?.instructions ?? g.instructions}</p>
      {ch && ch.status === 'live' && <div className="mt-[4vh]"><Big t={ch} /></div>}
      <div className="mt-[4vh] flex justify-center gap-[2vw]">
        {view.party.teams.map((t) => (
          <div key={t.id} className="rounded-[0.8vw] border border-line bg-navy/70 px-[2vw] py-[1.5vh] text-[1.6vw]">
            <span className="mr-[0.6vw] inline-block h-[1vw] w-[1vw] rounded-full" style={{ background: t.color }} />
            {t.name}
            {ch?.status === 'done' && <span className="ml-[1vw] text-signal">{ordinal(ch.results[t.id]?.place)}</span>}
          </div>
        ))}
      </div>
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
          <motion.div key={c.id} initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} className="relative flex h-[12vh] w-[5.5vw] flex-col items-center justify-center rounded-[0.5vw] bg-cream text-pine shadow-xl">
            <span className="font-display text-[2.4vw] font-bold">{c.rank}</span>
            <span className={cx('text-[1vw] font-bold', c.value > 0 ? 'text-[#2f6b4a]' : c.value < 0 ? 'text-berry' : 'text-pine/50')}>{c.value > 0 ? `+${c.value}` : c.value}</span>
            {c.doubled && <span className="absolute -right-[0.6vw] -top-[0.6vw] rounded-full bg-berry px-[0.5vw] text-[0.9vw] font-bold text-cream">×2</span>}
          </motion.div>
        ))}
      </div>
      {f.outcome && <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className={cx('mt-[4vh] font-display text-[4vw] font-semibold', f.outcome === 'mole' ? 'text-crit' : 'text-[#9fd0a8]')}>{f.outcome === 'mole' ? 'THE GRINCH WINS.' : 'THE INVESTIGATORS WIN.'}</motion.div>}
    </div>
  );
}

function HeistScene() {
  const { view } = useDV();
  const g = view.party.games.heist;
  return (
    <div className="w-full max-w-[75vw] text-center">
      <Kicker>The Christmas Heist</Kicker>
      <div className="mt-[2vh]"><Big t={g} /></div>
      <div className="mt-[4vh] space-y-[2.5vh] text-left">
        {g.teams.map((t) => (
          <div key={t.teamId} className="flex items-center gap-[2vw]">
            <span className="h-[1.6vw] w-[1.6vw] rounded-full" style={{ background: t.color }} />
            <span className="w-[18vw] font-display text-[2.4vw] font-semibold">{t.name}</span>
            <div className="flex flex-1 gap-[0.6vw]">
              {Array.from({ length: g.stageCount }).map((_, i) => (
                <motion.span key={i} className={cx('h-[3vh] flex-1 rounded-full', i < t.stage ? 'bg-signal' : 'bg-line')} animate={i < t.stage ? { opacity: [0.6, 1] } : {}} />
              ))}
            </div>
            <span className="w-[8vw] text-right text-[1.8vw] font-semibold text-amber">{t.finished ? ordinal(g.placings[t.teamId]) : `${t.stage}/${g.stageCount}`}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AuctionScene() {
  const { view } = useDV();
  const g = view.party.games.auction;
  const e = g.envelopes.find((x) => x.status === 'open');
  const lastSold = [...g.envelopes].filter((x) => x.status === 'sold').pop();
  if (!e)
    return (
      <div className="text-center">
        <Kicker>The Christmas Auction</Kicker>
        <h1 className="mt-[2vh] font-display text-[5vw] font-semibold">The next envelope is coming…</h1>
        {lastSold && <p className="mt-[3vh] text-[2vw] text-steel">Last sold: {lastSold.label} to {lastSold.winner} for {lastSold.price} credits</p>}
      </div>
    );
  return (
    <div className="max-w-[75vw] text-center">
      <Kicker className="!text-amber">Now bidding</Kicker>
      <h1 className="mt-[2vh] font-display text-[6vw] font-semibold leading-none">{e.label}</h1>
      <p className="mx-auto mt-[3vh] max-w-[60vw] whitespace-pre-line text-[2.1vw] italic text-paper/85">{e.description}</p>
      <div className="mt-[5vh] flex items-end justify-center gap-[6vw]">
        <div><div className="label !text-[1.1vw]">Minimum bid</div><div className="font-display text-[5vw] font-semibold">{e.minBid}</div></div>
        <div><div className="label !text-[1.1vw]">Secret bids</div><div className="font-display text-[5vw] font-semibold">{e.bidCount}</div></div>
        {(e.endsAt || e.pausedRemainingMs !== null) && <div><div className="label !text-[1.1vw]">Closing in</div><Big t={e} /></div>}
      </div>
      <p className="mt-[3vh] text-[1.4vw] text-steel">Bid on your phone → Auction. Bids are secret.</p>
    </div>
  );
}

function FinalScene() {
  const { view } = useDV();
  const g = view.party.games.final;
  return (
    <div className="w-full text-center">
      <Kicker>The Final Mission</Kicker>
      <div className="mt-[2vh]"><Big t={g} /></div>
      <div className="mt-[5vh] flex justify-center gap-[3vw]">
        {(['memory', 'logic', 'code'] as const).map((k, i) => (
          <div key={k} className={cx('w-[18vw] rounded-[1vw] border px-[2vw] py-[3vh]', g.stages[k].done ? 'border-signal bg-signal/15' : 'border-line bg-navy/70')}>
            <div className="text-[1.2vw] uppercase tracking-[0.3em] text-steel">Stage {i + 1}</div>
            <div className="mt-[1vh] font-display text-[2.6vw] font-semibold">{k === 'code' ? 'Final Code' : k[0].toUpperCase() + k.slice(1)}</div>
            <div className={cx('mt-[1vh] text-[1.5vw]', g.stages[k].done ? 'text-signal' : 'text-steel')}>{g.stages[k].done ? 'Done ✓' : 'In progress'}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Interruption({ text, endsAt }: { text: string; endsAt: number }) {
  return (
    <div className="text-center">
      <Kicker className="!text-crit">Interruption</Kicker>
      <h1 className="mt-[3vh] max-w-[80vw] font-display text-[5vw] font-semibold leading-tight">{text}</h1>
      <div className="mt-[5vh]"><Big t={{ endsAt, pausedRemainingMs: null }} /></div>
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
      <p className="mt-[3vh] text-[2vw] text-steel">{v.submitted} of {v.total} votes cast · 7 correct votes and the investigators win</p>
    </div>
  );
}

function RevealScene({ step }: { step: number }) {
  const { view } = useDV();
  const r = view.party.reveal!;
  if (step === 0) return <Headline kicker="Case 1225" title="Case closed." sub="The Grinch has been watching you all night. Let’s find out who." tone="critical" />;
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
        <motion.h1 initial={{ opacity: 0, scale: 0.7, filter: 'blur(20px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} transition={{ delay: 2.2, duration: 1.6 }} className="mt-[4vh] font-display text-[13vw] font-semibold leading-none">{r.moleName}</motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 4 }} className="mt-[4vh] text-[2.2vw] text-steel">
          {r.correctCount} of {r.totalVotes} guessed correctly — {r.outcome === 'investigators' ? <b className="text-[#9fd0a8]">the investigators win!</b> : <b className="text-crit">the Grinch wins!</b>}
        </motion.p>
      </div>
    );
  if (step === 3)
    return (
      <div className="w-full max-w-[80vw]">
        <Kicker className="mb-[3vh] text-center !text-crit">The Grinch’s secret missions · {r.moleScore} Grinch points</Kicker>
        <div className="grid grid-cols-1 gap-[1.6vh]">
          {r.missions.map((m, i) => (
            <motion.div key={m.game} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.35 }} className="flex items-center gap-[2vw] rounded-[0.8vw] border border-line bg-navy/70 px-[2vw] py-[1.6vh]">
              <span className="w-[20vw] font-display text-[1.8vw] font-semibold">{m.game}</span>
              <span className="flex-1 text-[1.4vw] text-paper/80">{m.text}</span>
              <span className={cx('text-[1.5vw] font-semibold', m.status === 'success' ? 'text-crit' : 'text-steel')}>{m.status === 'success' ? 'Succeeded' : m.status === 'fail' ? 'Failed' : '—'}</span>
            </motion.div>
          ))}
        </div>
      </div>
    );
  if (step === 4) return <Rankings />;
  return (
    <div className="text-center">
      <Kicker className="!text-amber">The winners</Kicker>
      {r.winningTeam && (
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1 }} className="mt-[3vh]">
          <div className="font-display text-[7vw] font-semibold leading-none" style={{ color: r.winningTeam.color }}>{r.winningTeam.name}</div>
          <div className="mt-[1vh] text-[2vw] text-steel">win the team competition with {r.winningTeam.points} points</div>
        </motion.div>
      )}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }} className="mt-[6vh] text-[2.4vw]">
        {r.outcome === 'investigators' ? <>The investigators caught the Grinch — prizes to <b>{r.correct.join(', ')}</b></> : <>The Grinch, <b>{r.moleName}</b>, got away with it!</>}
      </motion.div>
      <div className="mt-[4vh] font-display text-[2.4vw] italic text-signal">Merry Christmas from Wintergate Hall</div>
    </div>
  );
}
