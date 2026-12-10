import type { Team } from '@engine/types.ts';
import { Save, Shuffle, Skull } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AsyncButton, Card, PageHeader } from '../../components/ui';
import { useAV } from './ctx';

export default function Teams() {
  const { view, act } = useAV();
  const s = view.state;
  const [teams, setTeams] = useState<Team[]>(s.party.teams);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) setTeams(s.party.teams);
  }, [s.party.teams, dirty]);
  const teamOf = (pid: string) => teams.find((t) => t.members.includes(pid))?.id ?? '';
  const move = (pid: string, to: string) => {
    setTeams(teams.map((t) => ({ ...t, members: t.id === to ? [...t.members.filter((m) => m !== pid), pid] : t.members.filter((m) => m !== pid) })));
    setDirty(true);
  };
  const unassigned = s.players.filter((p) => !teamOf(p.id));
  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Teams"
        title="Team assignments"
        sub="Three teams of four for team games. Points earned stay with the players who earned them, so you can rotate teams between games."
        right={
          <div className="flex gap-2">
            <AsyncButton variant="secondary" icon={<Shuffle className="h-4 w-4" />} onRun={() => confirm('Shuffle everyone into new random teams?') && act('p.teams.shuffle', {}, { success: 'Teams shuffled' })}>Shuffle</AsyncButton>
            <AsyncButton icon={<Save className="h-4 w-4" />} disabled={!dirty} onRun={async () => { await act('p.teams.save', { teams }, { success: 'Teams saved' }); setDirty(false); }}>Save</AsyncButton>
          </div>
        }
      />
      <div className="grid gap-3 md:grid-cols-3">
        {teams.map((t, i) => (
          <Card key={t.id} className="p-4">
            <div className="flex items-center gap-2">
              <input type="color" value={t.color} onChange={(e) => { setTeams(teams.map((x, j) => (j === i ? { ...x, color: e.target.value } : x))); setDirty(true); }} className="h-7 w-7 rounded" aria-label="Team colour" />
              <input className="input !py-1.5 font-display font-semibold" value={t.name} onChange={(e) => { setTeams(teams.map((x, j) => (j === i ? { ...x, name: e.target.value } : x))); setDirty(true); }} />
            </div>
            <div className="mt-3 space-y-1">
              {t.members.map((m) => (
                <div key={m} className="flex items-center gap-2 text-sm">
                  <span className="flex-1">{s.players.find((p) => p.id === m)?.name} {m === s.story.murdererId && <Skull className="ml-1 inline h-3.5 w-3.5 text-crit" />}</span>
                  <select className="input !w-28 !py-1 text-xs" value={t.id} onChange={(e) => move(m, e.target.value)}>
                    {teams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    <option value="">No team</option>
                  </select>
                </div>
              ))}
              {t.members.length !== 4 && <p className="text-xs text-amber">{t.members.length} players</p>}
            </div>
          </Card>
        ))}
      </div>
      {unassigned.length > 0 && (
        <Card className="p-4">
          <div className="label mb-2">Not in a team</div>
          {unassigned.map((p) => (
            <div key={p.id} className="flex items-center gap-2 py-1 text-sm">
              <span className="flex-1">{p.name}</span>
              <select className="input !w-32 !py-1 text-xs" value="" onChange={(e) => move(p.id, e.target.value)}>
                <option value="">Choose…</option>
                {teams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
