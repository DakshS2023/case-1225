import { AR_KINDS, type ArMarker } from '@engine/types.ts';
import { Moon, Pencil, Plus, Printer, RotateCcw, Save, Sun, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AsyncButton, Badge, Button, Card, Field, PageHeader, Sheet } from '../../components/ui';
import { cx } from '../../lib/format';
import { useAV } from './ctx';

const blank = (): ArMarker => ({ id: '', code: '', title: '', hint: '', kind: 'clue', active: false, message: '', speaker: '', points: 10, evidenceId: null });

export default function ArAdmin() {
  const { view, act } = useAV();
  const ar = view.state.ar;
  const [edit, setEdit] = useState<ArMarker | null>(null);
  const finds = (id: string) => Object.values(ar.finds).filter((l) => l.some((f) => f.markerId === id)).length;

  const saveAll = (markers: ArMarker[]) => act('ar.config', { markers }, { success: 'Markers saved' });

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Augmented reality"
        title="Discover"
        sub="Printed QR markers around the room. Guests scan them with the in-app camera; the surprise is pinned onto the marker."
        right={
          <a href="/print/markers" target="_blank" rel="noreferrer">
            <Button icon={<Printer className="h-4 w-4" />}>Print markers</Button>
          </a>
        }
      />

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <Badge tone={ar.enabled ? 'green' : 'amber'}>{ar.enabled ? 'Discover is open' : 'Discover is closed'}</Badge>
        <AsyncButton variant={ar.enabled ? 'secondary' : 'primary'} onRun={() => act('ar.config', { enabled: !ar.enabled })}>{ar.enabled ? 'Close Discover' : 'Open Discover'}</AsyncButton>
        <label className="ml-auto flex items-center gap-2 text-sm text-steel">
          Hunt bonus
          <input type="number" className="input !w-20 !py-1.5" defaultValue={ar.huntBonus} onBlur={(e) => Number(e.target.value) !== ar.huntBonus && act('ar.config', { huntBonus: Number(e.target.value) })} />
        </label>
      </Card>

      <div className="space-y-2">
        {ar.markers.map((m) => (
          <Card key={m.id} className={cx('p-4', !m.active && 'opacity-75')}>
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-md border border-line px-2 py-1 font-mono text-xs text-signal">{m.code}</span>
              <div className="min-w-0 flex-1">
                <div className="font-medium">{m.title}</div>
                <div className="text-xs text-steel">{m.kind} · {m.points} pts · found by {finds(m.id)} · {m.hint}</div>
              </div>
              <Button size="sm" variant={m.active ? 'secondary' : 'primary'} icon={m.active ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />} onClick={() => act('ar.toggle', { id: m.id, active: !m.active })}>
                {m.active ? 'Put to sleep' : 'Wake up'}
              </Button>
              <Button size="sm" variant="ghost" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setEdit({ ...m })} />
            </div>
          </Card>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setEdit(blank())}>Add marker</Button>
        <Button variant="ghost" icon={<RotateCcw className="h-4 w-4" />} onClick={() => confirm('Clear every guest’s discoveries and their points?') && act('ar.reset')}>Reset discoveries</Button>
      </div>

      <Card className="space-y-2 p-5 text-sm text-steel">
        <div className="font-display text-lg font-semibold text-paper">Setting up the markers</div>
        <ol className="list-inside list-decimal space-y-1.5">
          <li>Click <b>Print markers</b> and print on plain white paper or card (A4, 100% scale). Each card is roughly 7 cm across.</li>
          <li>Place each card where its hint says — flat, well lit, not behind glass, and at a height a phone can reach. Avoid shiny laminate (glare stops the camera).</li>
          <li>The <b>Practice</b> marker is also shown on the TV welcome screen.</li>
          <li>Keep sleeping markers (e.g. the housekeeper’s note, the finale) in place — wake them here when the moment comes.</li>
          <li>Test one card with your own phone before guests arrive.</li>
        </ol>
        <p>Guests can also scan a card with their normal camera app — it opens CASE 1225 at that card. If a phone has no camera access, the code printed under each card works as a fallback.</p>
      </Card>

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? `Edit ${edit.code}` : 'New marker'} wide>
        {edit && (
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Code (printed + in QR)"><input className="input font-mono uppercase" value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase() })} /></Field>
              <Field label="Kind">
                <select className="input" value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value as ArMarker['kind'] })}>{AR_KINDS.map((k) => <option key={k}>{k}</option>)}</select>
              </Field>
              <Field label="Points"><input type="number" className="input" value={edit.points} onChange={(e) => setEdit({ ...edit, points: Number(e.target.value) })} /></Field>
            </div>
            <Field label="Title (guests see this)"><input className="input" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
            <Field label="Where to look (hint)"><input className="input" value={edit.hint} onChange={(e) => setEdit({ ...edit, hint: e.target.value })} /></Field>
            <Field label="Message revealed when scanned (secret until then)"><textarea className="input min-h-[100px]" value={edit.message} onChange={(e) => setEdit({ ...edit, message: e.target.value })} /></Field>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Speaker (for character messages)"><input className="input" value={edit.speaker} onChange={(e) => setEdit({ ...edit, speaker: e.target.value })} /></Field>
              <Field label="Adds a clue (optional)">
                <select className="input" value={edit.evidenceId ?? ''} onChange={(e) => setEdit({ ...edit, evidenceId: e.target.value || null })}>
                  <option value="">—</option>
                  {view.state.evidence.map((ev) => <option key={ev.id} value={ev.id}>{ev.code} — {ev.title}</option>)}
                </select>
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Awake (scannable now)</label>
            <div className="flex justify-between border-t border-line pt-3">
              {edit.id ? <Button variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={async () => { if (confirm('Delete this marker?')) { await saveAll(ar.markers.filter((m) => m.id !== edit.id)); setEdit(null); } }}>Delete</Button> : <span />}
              <AsyncButton icon={<Save className="h-4 w-4" />} disabled={!edit.title} onRun={async () => { const list = edit.id ? ar.markers.map((m) => (m.id === edit.id ? edit : m)) : [...ar.markers, edit]; await saveAll(list); setEdit(null); }}>Save marker</AsyncButton>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
