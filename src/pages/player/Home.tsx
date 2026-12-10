import { motion } from 'framer-motion';
import { ArrowRight, Clock, Compass, Gamepad2, Radio, Wallet } from 'lucide-react';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Candle, Divider, Holly } from '../../components/Decor';
import { Button, Collapsible, Countdown } from '../../components/ui';
import { ago, cx } from '../../lib/format';
import { usePV } from './ctx';

export default function Home() {
  const { view, offset, act } = usePV();
  const nav = useNavigate();
  const party = view.party;
  const stage = view.stages[view.event.stageIndex];
  const next = view.stages[view.event.stageIndex + 1];
  const current = party.current ? party.games[party.current] : null;
  const timerOn = view.timer.endsAt || view.timer.pausedRemainingMs !== null;
  const myTeam = party.teams.find((t) => t.id === party.myTeamId);
  const updates = [...view.messages].sort((a, b) => b.at - a.at).slice(0, 5);
  const unread = view.messages.filter((m) => !view.readIds.includes(m.id)).map((m) => m.id);
  const lead = party.standings[0];

  useEffect(() => {
    if (unread.length) void act('msg.read', { ids: unread }, { silent: true });
  }, [unread.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <div className="label !text-signal">Christmas Eve · Wintergate Hall</div>
          <h1 className="mt-1 font-display text-[32px] font-semibold leading-tight">
            Good evening, <span className="gold-text italic">{view.me.name}</span>
          </h1>
        </div>
        <Candle className="h-16 w-7 shrink-0" />
      </div>

      {party.reveal && (
        <motion.button initial={{ scale: 0.97 }} animate={{ scale: 1 }} onClick={() => nav('/app/vote')} className="w-full rounded-2xl bg-gradient-to-br from-berry to-[#4d1019] p-5 text-left shadow-xl">
          <div className="label !text-amber">The Grand Reveal</div>
          <div className="mt-1 font-display text-2xl font-semibold">The Grinch has been unmasked.</div>
          <div className="mt-1 flex items-center gap-1 text-sm text-cream/80">See the result <ArrowRight className="h-4 w-4" /></div>
        </motion.button>
      )}

      <div className="paper relative overflow-hidden p-5">
        <Holly className="absolute -right-3 -top-2 h-12 w-20 text-[#2f6b4a] opacity-70" />
        <div className="label">Happening now</div>
        <h2 className="mt-1 pr-14 font-display text-[26px] font-semibold leading-tight">{stage?.title}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-pine/80">{stage?.mission}</p>
        {timerOn && (
          <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-pine px-3.5 py-1.5 text-cream">
            <Clock className="h-4 w-4 text-amber" />
            <span className="text-xs uppercase tracking-wider text-cream/70">{view.timer.label || 'Time'}</span>
            <Countdown t={view.timer} offset={offset} className="!text-cream font-semibold" />
          </div>
        )}
        {current && current.status === 'live' && (
          <Button size="lg" className="mt-4 w-full" icon={current.key === 'auction' ? <Wallet className="h-5 w-5" /> : <Gamepad2 className="h-5 w-5" />} onClick={() => nav(current.key === 'auction' ? '/app/auction' : '/app/game')}>
            {current.title}
          </Button>
        )}
        {party.vote.status === 'open' && !party.vote.mine && (
          <Button size="lg" variant="danger" className="mt-4 w-full" onClick={() => nav('/app/vote')}>Cast your vote</Button>
        )}
        {next && <div className="mt-4 border-t border-[#e2d2ac] pt-3 text-sm text-pine/60">Up next: <b className="text-pine/80">{next.title}</b></div>}
      </div>

      {myTeam ? (
        <div className="card p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full" style={{ background: myTeam.color }} />
              <span className="font-display text-lg font-semibold">{myTeam.name}</span>
            </div>
            <span className="text-xs text-steel">your team for team games</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {myTeam.members.map((m) => (
              <span key={m.id} className={cx('rounded-full border px-3 py-1 text-sm', m.id === view.me.id ? 'border-signal text-signal' : 'border-line')}>{m.name}</span>
            ))}
          </div>
        </div>
      ) : (
        <div className="card p-4 text-sm text-steel">You’re not in a team yet — the host will assign one.</div>
      )}

      {lead && lead.points > 0 && (
        <button onClick={() => nav('/app/points')} className="card flex w-full items-center gap-3 p-4 text-left">
          <span className="text-sm text-steel">Leading:</span>
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: lead.color }} />
          <span className="flex-1 font-display text-lg font-semibold">{lead.name}</span>
          <span className="font-semibold tabular-nums text-signal">{lead.points} pts</span>
        </button>
      )}

      {view.ar.enabled && (
        <button onClick={() => nav('/app/discover')} className="card flex w-full items-center gap-3 p-4 text-left">
          <Compass className="h-5 w-5 text-signal" />
          <span className="flex-1">Hidden surprises around the room</span>
          <ArrowRight className="h-4 w-4 text-steel" />
        </button>
      )}

      <Divider />

      <div>
        <div className="mb-2 flex items-center gap-2"><Radio className="h-4 w-4 text-signal" /><span className="label">Updates</span></div>
        {updates.length === 0 ? (
          <p className="text-sm text-steel">Nothing yet. Enjoy the party — news from the host appears here.</p>
        ) : (
          <div className="space-y-2">
            {updates.map((m) => (
              <div key={m.id} className={cx('card p-4', m.kind === 'private' && 'border-signal/50')}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[15px] font-semibold">{m.subject}</span>
                  <span className="shrink-0 text-[11px] text-steel">{ago(m.at, view.serverNow)}</span>
                </div>
                {m.body && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-steel">{m.body}</p>}
                {m.kind === 'private' && <div className="mt-1.5 text-[11px] font-semibold uppercase tracking-wider text-signal">Just for you</div>}
              </div>
            ))}
          </div>
        )}
      </div>

      <Collapsible title={<span className="font-display text-base">The story so far</span>}>
        <p className="leading-relaxed">{view.briefing}</p>
      </Collapsible>
    </div>
  );
}
