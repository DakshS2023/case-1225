import type { Tone } from '@engine/types.ts';
import { CalendarClock, ChevronLeft, ChevronRight, Megaphone, Pause, Play, Skull, Trophy, Users } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AsyncButton, Badge, Button, Card, Countdown, PageHeader } from '../../components/ui';
import { cx } from '../../lib/format';
import { useAV } from './ctx';
import { TimerControls } from './Event';
import { StatusBadge, TITLES } from './kit';

const PRESETS: { headline: string; sub: string; tone: Tone }[] = [
  { headline: 'Gather round, everyone!', sub: 'Something has happened at Wintergate Hall.', tone: 'alert' },
  { headline: 'A new game is starting', sub: 'Open CASE 1225 on your phone.', tone: 'info' },
  { headline: 'Dinner is served', sub: 'The mystery will wait. Enjoy the banquet.', tone: 'festive' },
  { headline: 'Teams, assemble!', sub: 'Check Home on your phone to see your team.', tone: 'alert' },
  { headline: 'Who is the Grinch?', sub: 'Cast your secret vote on your phone.', tone: 'critical' },
];

/** The one page the host needs during the party. */
export default function Tonight() {
  const { view, act, offset } = useAV();
  const nav = useNavigate();
  const s = view.state;
  const i = s.event.stageIndex;
  const stage = s.stages[i];
  const pk = stage?.party ?? null;
  const g = pk ? s.party.games[pk] : null;
  const online = s.players.filter((p) => view.serverNow - (view.presence[p.id] ?? 0) < 75_000).length;
  const pendingSab = Object.values(s.party.mole.powers).filter((p) => p.state === 'requested').length;
  const [msg, setMsg] = useState({ headline: '', sub: '', tone: 'info' as Tone });

  return (
    <div className="space-y-5">
      <PageHeader kicker={`${online}/12 guests online`} title="Tonight" right={s.event.status === 'standby' ? <AsyncButton icon={<Play className="h-4 w-4" />} onRun={() => act('event.start', {}, { success: 'Here we go!' })}>Start the evening</AsyncButton> : <Badge tone={s.event.status === 'paused' ? 'amber' : 'crit'} dot={s.event.status === 'live'}>{s.event.status === 'paused' ? 'Paused' : 'Live'}</Badge>} />

      {pendingSab > 0 && (
        <Card onClick={() => nav('/admin/mole')} className="flex items-center gap-3 border-crit/50 p-3.5">
          <Skull className="h-5 w-5 text-crit" />
          <span className="text-sm">The Grinch is asking to use {pendingSab} power{pendingSab > 1 ? 's' : ''} — tap to approve or decline.</span>
        </Card>
      )}

      <div className="paper p-5">
        <div className="flex items-center justify-between">
          <div className="label">Now · {i + 1} of {s.stages.length}</div>
          <div className="flex gap-1">
            <button className="rounded-full p-2 text-pine/70 hover:bg-white/60 disabled:opacity-30" disabled={i === 0} onClick={() => act('event.prev')} aria-label="Previous stage"><ChevronLeft className="h-5 w-5" /></button>
            <button className="rounded-full p-2 text-pine/70 hover:bg-white/60 disabled:opacity-30" disabled={i >= s.stages.length - 1} onClick={() => act('event.next')} aria-label="Next stage"><ChevronRight className="h-5 w-5" /></button>
          </div>
        </div>
        <h2 className="font-display text-[28px] font-semibold leading-tight">{stage?.title}</h2>
        <p className="mt-1 text-sm text-pine/70">{stage?.mission}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {g && pk && (
            <>
              <StatusBadge s={g.status} />
              {g.status !== 'live' ? (
                <AsyncButton size="sm" icon={<Play className="h-4 w-4" />} onRun={() => act('p.game.start', { key: pk }, { success: `${TITLES[pk]} started` })}>
                  {g.status === 'done' ? 'Restart game' : `Start ${TITLES[pk].replace('Operation: ', '')}`}
                </AsyncButton>
              ) : (
                <AsyncButton size="sm" variant="danger" onRun={() => act('p.game.end', { key: pk })}>End game</AsyncButton>
              )}
              <Button size="sm" variant="secondary" className="!border-[#d8c49a] !bg-white/60 !text-pine" onClick={() => nav(pk === 'auction' ? '/admin/auction' : `/admin/games/${pk}`)}>Game controls</Button>
              {g.status === 'live' && (g.endsAt || g.pausedRemainingMs !== null) && <Countdown t={g} offset={offset} className="!text-pine ml-auto font-semibold" />}
            </>
          )}
          {stage?.title === 'The Final Vote' && <Button size="sm" onClick={() => nav('/admin/finale')}>Voting controls</Button>}
          {stage?.kind === 'discover' && <Button size="sm" onClick={() => nav('/admin/ar')}>Discover controls</Button>}
          {s.evidence.some((e) => e.stageId === stage?.id && e.status === 'locked' && e.access === 'all') && (
            <AsyncButton size="sm" variant="secondary" className="!border-[#d8c49a] !bg-white/60 !text-pine" onRun={() => act('evidence.releaseStage', { stageId: stage!.id }, { success: 'Clues released' })}>Release this stage’s clues</AsyncButton>
          )}
        </div>
        <div className="mt-4 flex gap-2 border-t border-[#e2d2ac] pt-3">
          {s.event.status === 'live' && <AsyncButton size="sm" variant="amber" icon={<Pause className="h-4 w-4" />} onRun={() => act('event.pause')}>Pause everything</AsyncButton>}
          {s.event.status === 'paused' && <AsyncButton size="sm" icon={<Play className="h-4 w-4" />} onRun={() => act('event.resume')}>Resume</AsyncButton>}
          <Button size="sm" variant="ghost" className="!text-pine/70" icon={<CalendarClock className="h-4 w-4" />} onClick={() => nav('/admin/schedule')}>Edit schedule</Button>
        </div>
      </div>

      <Card className="p-4">
        <div className="label mb-2 flex items-center gap-2"><Megaphone className="h-3.5 w-3.5" /> Announce (TV + phones)</div>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button key={p.headline} onClick={() => setMsg(p)} className="rounded-full border border-line px-3 py-1 text-xs text-steel hover:border-signal hover:text-paper">{p.headline}</button>
          ))}
        </div>
        <input className="input mb-2" placeholder="Headline" value={msg.headline} onChange={(e) => setMsg({ ...msg, headline: e.target.value })} />
        <input className="input mb-3" placeholder="Short line underneath (optional)" value={msg.sub} onChange={(e) => setMsg({ ...msg, sub: e.target.value })} />
        <div className="flex flex-wrap gap-2">
          <AsyncButton disabled={!msg.headline} icon={<Megaphone className="h-4 w-4" />} onRun={async () => { await act('display.announce', { ...msg, sound: true, alsoMessage: true }, { success: 'Announced' }); setMsg({ headline: '', sub: '', tone: 'info' }); }}>Announce</AsyncButton>
          <Button variant="secondary" onClick={() => act('display.scene', { scene: 'auto' })}>TV: back to schedule</Button>
          <Button variant="secondary" icon={<Trophy className="h-4 w-4" />} onClick={() => act('display.scene', { scene: 'leaderboard' })}>TV: leaderboard</Button>
        </div>
      </Card>

      <Card className="p-4">
        <div className="label mb-2">Countdown on the TV</div>
        <TimerControls />
      </Card>

      <Card className="p-4">
        <div className="label mb-2 flex items-center gap-2"><Users className="h-3.5 w-3.5" /> Schedule</div>
        <div className="space-y-1">
          {s.stages.map((st, j) => (
            <button key={st.id} onClick={() => j !== i && act('event.goto', { index: j })} className={cx('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm', j === i ? 'bg-signal/15 text-paper' : j < i ? 'text-steel/60' : 'text-steel hover:bg-navy2')}>
              <span className="w-12 font-mono text-[11px]">{st.plannedStart}</span>
              <span className="flex-1">{st.title}</span>
              {st.party && <StatusBadge s={s.party.games[st.party].status} />}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-steel">Tap any stage to jump to it. Nothing moves on by itself.</p>
      </Card>
    </div>
  );
}
