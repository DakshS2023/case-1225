import { SUSPECT_STATUSES, type Story, type SuspectProfile } from '@engine/types.ts';
import { ImagePlus, Save, Skull } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AsyncButton, Avatar, Card, Field, PageHeader, SectionTitle } from '../../components/ui';
import { fileToDataUrl } from '../../lib/image';
import { cx } from '../../lib/format';
import { useAV } from './ctx';

export default function StoryAdmin() {
  const { view, act, backend } = useAV();
  const s = view.state;
  const [story, setStory] = useState<Story>(s.story);
  const [dirty, setDirty] = useState(false);
  const [sel, setSel] = useState(s.players[0].id);
  const sp = s.suspects.find((x) => x.playerId === sel)!;
  const pl = s.players.find((x) => x.id === sel)!;
  const [prof, setProf] = useState<SuspectProfile & { name: string; detectiveId: string }>({ ...sp, name: pl.name, detectiveId: pl.detectiveId });

  useEffect(() => {
    if (!dirty) setStory(s.story);
  }, [s.story, dirty]);
  useEffect(() => {
    setProf({ ...sp, name: pl.name, detectiveId: pl.detectiveId });
  }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k: keyof Story, v: unknown) => {
    setStory({ ...story, [k]: v });
    setDirty(true);
  };

  return (
    <div className="space-y-8">
      <PageHeader kicker="Private story configuration" title="Story & Suspects" sub="Everything here is fictional and editable. The solution is only ever sent to your console until the reveal." />

      <Card className="space-y-4 border-crit/30 p-5">
        <SectionTitle kicker="Top secret" title={<span className="flex items-center gap-2"><Skull className="h-5 w-5 text-crit" /> The solution</span>} right={dirty && <AsyncButton size="sm" icon={<Save className="h-4 w-4" />} onRun={async () => { await act('story.save', { story }, { success: 'Story saved' }); setDirty(false); }}>Save</AsyncButton>} />
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Case title"><input className="input" value={story.caseTitle} onChange={(e) => set('caseTitle', e.target.value)} /></Field>
          <Field label="Victim"><input className="input" value={story.victim} onChange={(e) => set('victim', e.target.value)} /></Field>
          <Field label="Murderer">
            <select className="input" value={story.murdererId} onChange={(e) => set('murdererId', e.target.value)}>
              {s.players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Player briefing (shown to everyone)"><textarea className="input min-h-[80px]" value={story.briefing} onChange={(e) => set('briefing', e.target.value)} /></Field>
        <Field label="Murderer's private brief (shown only to the murderer)"><textarea className="input min-h-[80px]" value={story.murdererBrief} onChange={(e) => set('murdererBrief', e.target.value)} /></Field>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Motive"><textarea className="input min-h-[100px]" value={story.motive} onChange={(e) => set('motive', e.target.value)} /></Field>
          <Field label="Method"><textarea className="input min-h-[100px]" value={story.method} onChange={(e) => set('method', e.target.value)} /></Field>
        </div>
        <Field label="Solution walkthrough (shown at the reveal)"><textarea className="input min-h-[100px]" value={story.solution} onChange={(e) => set('solution', e.target.value)} /></Field>
        <Field label="Key evidence (shown at the reveal)">
          <div className="flex flex-wrap gap-1.5">
            {s.evidence.map((e) => {
              const on = story.keyEvidenceIds.includes(e.id);
              return (
                <button key={e.id} onClick={() => set('keyEvidenceIds', on ? story.keyEvidenceIds.filter((x) => x !== e.id) : [...story.keyEvidenceIds, e.id])} className={cx('rounded-md border px-2 py-1 font-mono text-[11px]', on ? 'border-crit bg-crit/15' : 'border-line text-steel')}>
                  {e.code}
                </button>
              );
            })}
          </div>
        </Field>
      </Card>

      <div>
        <SectionTitle kicker="Suspect database" title="Profiles" />
        <div className="no-scrollbar mb-4 flex gap-1.5 overflow-x-auto">
          {s.players.map((p) => (
            <button key={p.id} onClick={() => setSel(p.id)} className={cx('shrink-0 rounded-lg border px-3 py-2 text-sm', sel === p.id ? 'border-signal bg-signal/10' : 'border-line text-steel')}>
              {p.name}
            </button>
          ))}
        </div>
        <Card className="space-y-4 p-5">
          <div className="flex items-center gap-4">
            <Avatar name={prof.name} assetId={prof.photoAssetId} size={72} />
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-line px-3 py-2.5 text-sm text-steel hover:border-signal">
              <ImagePlus className="h-4 w-4" /> Photo
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const id = await backend.putAsset(await fileToDataUrl(f, 600));
                  setProf((p) => ({ ...p, photoAssetId: id }));
                }}
              />
            </label>
            {prof.photoAssetId && <button className="text-xs text-steel hover:text-crit" onClick={() => setProf({ ...prof, photoAssetId: null })}>Remove photo</button>}
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Display name"><input className="input" value={prof.name} onChange={(e) => setProf({ ...prof, name: e.target.value })} /></Field>
            <Field label="Detective ID"><input className="input font-mono" value={prof.detectiveId} onChange={(e) => setProf({ ...prof, detectiveId: e.target.value })} /></Field>
            <Field label="Investigation status">
              <select className="input" value={prof.status} onChange={(e) => setProf({ ...prof, status: e.target.value as SuspectProfile['status'] })}>
                {SUSPECT_STATUSES.map((x) => <option key={x}>{x}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Relationship to the victim"><input className="input" value={prof.relationship} onChange={(e) => setProf({ ...prof, relationship: e.target.value })} /></Field>
          <Field label="Short biography"><textarea className="input min-h-[70px]" value={prof.bio} onChange={(e) => setProf({ ...prof, bio: e.target.value })} /></Field>
          <Field label="Known whereabouts"><textarea className="input min-h-[60px]" value={prof.whereabouts} onChange={(e) => setProf({ ...prof, whereabouts: e.target.value })} /></Field>
          <Field label="Timeline" hint="Separate entries with · e.g. 21:00 arrived · 22:30 lounge"><textarea className="input min-h-[60px] font-mono text-sm" value={prof.timeline} onChange={(e) => setProf({ ...prof, timeline: e.target.value })} /></Field>
          <div className="flex justify-end">
            <AsyncButton icon={<Save className="h-4 w-4" />} onRun={() => act('suspect.save', { profile: prof }, { success: 'Profile saved' })}>Save profile</AsyncButton>
          </div>
        </Card>
      </div>
    </div>
  );
}
