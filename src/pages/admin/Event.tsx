import { PARTY_KEYS, type Stage } from '@engine/types.ts';
import { TITLES } from './kit';
import { ArrowDown, ArrowUp, Check, FolderOpen, Pause, Play, Plus, Power, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AsyncButton, Badge, Button, Card, PageHeader, SectionTitle } from '../../components/ui';
import { cx, time } from '../../lib/format';
import { useAV } from './ctx';

export function TimerControls() {
  const { act } = useAV();
  const [label, setLabel] = useState('COUNTDOWN');
  const [custom, setCustom] = useState(3);
  return (
    <div className="space-y-2">
      <input className="input !py-2 text-sm" value={label} onChange={(e) => setLabel(e.target.value.toUpperCase())} placeholder="Timer label (shown on TV)" />
      <div className="flex flex-wrap gap-1.5">
        {[1, 2, 5, 10, 15, 30].map((m) => (
          <Button key={m} size="sm" variant="secondary" onClick={() => act('timer.set', { seconds: m * 60, label })}>
            {m}m
          </Button>
        ))}
        <div className="flex items-center gap-1">
          <input type="number" className="input !w-16 !py-1.5 text-sm" value={custom} onChange={(e) => setCustom(Number(e.target.value))} />
          <Button size="sm" variant="secondary" onClick={() => act('timer.set', { seconds: custom * 60, label })}>Set</Button>
        </div>
      </div>
      <div className="flex gap-1.5">
        <Button size="sm" variant="ghost" onClick={() => act('timer.add', { seconds: 60 })}>+1 min</Button>
        <Button size="sm" variant="ghost" onClick={() => act('timer.add', { seconds: 300 })}>+5 min</Button>
        <Button size="sm" variant="ghost" onClick={() => act('timer.add', { seconds: -60 })}>−1 min</Button>
        <Button size="sm" variant="ghost" onClick={() => act('timer.clear')}>Clear</Button>
      </div>
    </div>
  );
}

export default function EventAdmin() {
  const { view, act } = useAV();
  const s = view.state;
  const [draft, setDraft] = useState<Stage[]>(s.stages);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) setDraft(s.stages);
  }, [s.stages, dirty]);

  const upd = (i: number, patch: Partial<Stage>) => {
    setDraft(draft.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    setDirty(true);
  };
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= draft.length) return;
    const n = [...draft];
    [n[i], n[j]] = [n[j], n[i]];
    setDraft(n);
    setDirty(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader kicker="Event control" title="Roadmap & Timing" sub={`Started ${time(s.event.startedAt)} · Stage started ${time(s.event.stageStartedAt)}`} />

      <Card className="flex flex-wrap items-center gap-2 p-4">
        <Badge tone={s.event.status === 'live' ? 'crit' : s.event.status === 'paused' ? 'amber' : 'steel'} dot={s.event.status === 'live'}>{s.event.status}</Badge>
        <div className="ml-auto flex flex-wrap gap-2">
          {s.event.status === 'standby' && <AsyncButton icon={<Play className="h-4 w-4" />} onRun={() => act('event.start')}>Start event</AsyncButton>}
          {s.event.status === 'live' && <AsyncButton variant="amber" icon={<Pause className="h-4 w-4" />} onRun={() => act('event.pause')}>Pause</AsyncButton>}
          {s.event.status === 'paused' && <AsyncButton icon={<Play className="h-4 w-4" />} onRun={() => act('event.resume')}>Resume</AsyncButton>}
          {s.event.status !== 'closed' ? (
            <AsyncButton variant="ghost" icon={<Power className="h-4 w-4" />} onRun={() => confirm('Close the event?') && act('event.close')}>Close event</AsyncButton>
          ) : (
            <AsyncButton variant="secondary" onRun={() => act('event.reopen')}>Reopen</AsyncButton>
          )}
        </div>
      </Card>

      <Card className="p-4">
        <SectionTitle kicker="Countdown" title="Event timer" />
        <TimerControls />
      </Card>

      <div>
        <SectionTitle
          kicker={`${draft.length} stages`}
          title="Roadmap"
          right={
            dirty && (
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => { setDraft(s.stages); setDirty(false); }}>Discard</Button>
                <AsyncButton size="sm" icon={<Save className="h-4 w-4" />} onRun={async () => { await act('stages.save', { stages: draft }, { success: 'Roadmap saved' }); setDirty(false); }}>Save roadmap</AsyncButton>
              </div>
            )
          }
        />
        <div className="space-y-2">
          {draft.map((st, i) => {
            const current = i === s.event.stageIndex && !dirty;
            const stageEvidence = s.evidence.filter((e) => e.stageId === st.id && e.access === 'all' && e.status === 'locked').length;
            return (
              <Card key={st.id} className={cx('p-3', current && 'border-signal/60')}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cx('w-7 font-mono text-sm', current ? 'text-signal' : 'text-steel')}>{String(i + 1).padStart(2, '0')}</span>
                  <input className="input !w-auto min-w-[180px] flex-1 !py-1.5 text-sm font-medium" value={st.title} onChange={(e) => upd(i, { title: e.target.value })} />
                  <input className="input !w-20 !py-1.5 font-mono text-xs" value={st.plannedStart} onChange={(e) => upd(i, { plannedStart: e.target.value })} placeholder="19:00" />
                  <input type="number" className="input !w-16 !py-1.5 font-mono text-xs" value={st.durationMin} onChange={(e) => upd(i, { durationMin: Number(e.target.value) })} title="Duration (min)" />
                  <select className="input !w-auto !py-1.5 text-xs" value={st.kind} onChange={(e) => upd(i, { kind: e.target.value as Stage['kind'] })}>
                    {['social', 'briefing', 'game', 'break', 'finale'].map((k) => <option key={k}>{k}</option>)}
                  </select>
                  <select className="input !w-auto !py-1.5 text-xs" value={st.party ?? ''} onChange={(e) => upd(i, { party: (e.target.value || null) as Stage['party'] })}>
                    <option value="">— no game —</option>
                    {PARTY_KEYS.map((k) => <option key={k} value={k}>{TITLES[k]}</option>)}
                  </select>
                  <div className="ml-auto flex items-center gap-1">
                    <button className="p-1.5 text-steel hover:text-paper" onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></button>
                    <button className="p-1.5 text-steel hover:text-paper" onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></button>
                    <button className="p-1.5 text-steel hover:text-crit" onClick={() => { setDraft(draft.filter((_, j) => j !== i)); setDirty(true); }}><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
                <div className="mt-2 grid gap-2 md:grid-cols-3">
                  <input className="input !py-1.5 text-xs" value={st.tvHeadline} onChange={(e) => upd(i, { tvHeadline: e.target.value })} placeholder="TV headline" />
                  <input className="input !py-1.5 text-xs" value={st.tvSub} onChange={(e) => upd(i, { tvSub: e.target.value })} placeholder="TV subline" />
                  <input className="input !py-1.5 text-xs" value={st.mission} onChange={(e) => upd(i, { mission: e.target.value })} placeholder="Player objective" />
                </div>
                {!dirty && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {current ? (
                      <Badge tone="signal"><Check className="h-3 w-3" /> Current stage</Badge>
                    ) : (
                      <Button size="sm" variant="secondary" onClick={() => act('event.goto', { index: i })}>Go to this stage</Button>
                    )}
                    {stageEvidence > 0 && (
                      <Button size="sm" variant="ghost" icon={<FolderOpen className="h-4 w-4" />} onClick={() => act('evidence.releaseStage', { stageId: st.id }, { success: 'Stage evidence released' })}>
                        Release {stageEvidence} linked evidence
                      </Button>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
        <Button
          variant="ghost"
          className="mt-3"
          icon={<Plus className="h-4 w-4" />}
          onClick={() => {
            setDraft([...draft, { id: `stg-${Date.now().toString(36)}`, title: 'New stage', kind: 'social', gameKey: null, party: null, plannedStart: '', durationMin: 10, tvHeadline: '', tvSub: '', mission: '' }]);
            setDirty(true);
          }}
        >
          Add stage
        </Button>
      </div>
    </div>
  );
}
