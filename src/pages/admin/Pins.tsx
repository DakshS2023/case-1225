import { ADMIN_ID } from '@engine/types.ts';
import { Eye, EyeOff, KeyRound, Printer, RefreshCw, Unlock } from 'lucide-react';
import { useState } from 'react';
import { AsyncButton, Button, Card, PageHeader } from '../../components/ui';
import { useAV } from './ctx';

/** Host-only: every guest's 4-digit PIN, editable. Changing a PIN signs that person out. */
function SharedPin() {
  const { act } = useAV();
  const [pin, setPin] = useState('');
  const [host, setHost] = useState(false);
  return (
    <Card className="flex flex-wrap items-center gap-3 p-4">
      <div className="flex-1">
        <div className="font-medium">Give everyone the same PIN</div>
        <div className="text-xs text-steel">Everyone starts on 1225. Set a new shared PIN here, then change individual PINs below if you like.</div>
      </div>
      <input inputMode="numeric" maxLength={4} className="input !w-24 !py-2 text-center font-mono tracking-[0.3em]" placeholder="0000" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} aria-label="Shared PIN" />
      <label className="flex items-center gap-1.5 text-sm text-steel"><input type="checkbox" checked={host} onChange={(e) => setHost(e.target.checked)} /> include me</label>
      <AsyncButton disabled={pin.length !== 4} onRun={async () => { if (!confirm(`Set ${host ? 'everyone (including you)' : 'every guest'} to ${pin}? Everyone affected is signed out.`)) return; await act('auth.setAll', { pin, includeHost: host }, { success: 'Shared PIN set' }); setPin(''); }}>Apply</AsyncButton>
    </Card>
  );
}

export default function PinsAdmin() {
  const { view, act } = useAV();
  const s = view.state;
  const pins = s.auth?.pins ?? {};
  const [show, setShow] = useState(false);
  const [edit, setEdit] = useState<Record<string, string>>({});
  const locked = Object.entries(s.auth?.fails ?? {}).filter(([, f]) => f.until > view.serverNow);
  const people = [{ id: ADMIN_ID, name: 'Host (you)' }, ...s.players.map((p) => ({ id: p.id, name: p.name }))];

  return (
    <div className="space-y-4">
      <PageHeader
        kicker="Logins"
        title="Guest PINs"
        sub="Everyone logs in with their name and a 4-digit PIN. Changing someone’s PIN signs them out on their phone."
        right={
          <div className="flex gap-2">
            <Button variant="secondary" icon={show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show PINs'}</Button>
            <a href="/print/pins" target="_blank" rel="noreferrer"><Button icon={<Printer className="h-4 w-4" />}>Print place cards</Button></a>
          </div>
        }
      />
      <SharedPin />
      {pins[ADMIN_ID] === '1225' && <Card className="border-amber/50 p-3.5 text-sm">Your host PIN is still the shared starting PIN. Give yourself your own before guests arrive, so nobody else can open the host panel.</Card>}
      {locked.length > 0 && (
        <Card className="flex items-center gap-3 p-3.5 text-sm">
          <span className="flex-1">Locked out for a minute after wrong PINs: {locked.map(([id]) => people.find((p) => p.id === id)?.name ?? id).join(', ')}</span>
          <Button size="sm" variant="secondary" icon={<Unlock className="h-4 w-4" />} onClick={() => act('auth.unlock')}>Unlock now</Button>
        </Card>
      )}
      <Card className="divide-y divide-line/60">
        {people.map((p) => {
          const v = edit[p.id];
          const dirty = v !== undefined && v !== pins[p.id];
          return (
            <div key={p.id} className="flex items-center gap-3 px-4 py-3">
              <span className="flex-1 font-medium">{p.name}</span>
              <input
                inputMode="numeric"
                maxLength={4}
                className="input !w-24 !py-2 text-center font-mono tracking-[0.3em]"
                // Starts EMPTY when tapped, so a new 4-digit PIN can be typed straight in.
                value={v ?? ''}
                placeholder={show ? pins[p.id] ?? '' : '••••'}
                onFocus={() => v === undefined && setEdit({ ...edit, [p.id]: '' })}
                onBlur={() => {
                  if (v === '') {
                    const n = { ...edit };
                    delete n[p.id];
                    setEdit(n);
                  }
                }}
                onChange={(e) => setEdit({ ...edit, [p.id]: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                aria-label={`PIN for ${p.name}`}
              />
              <AsyncButton
                size="sm"
                icon={<KeyRound className="h-3.5 w-3.5" />}
                disabled={!dirty || !/^\d{4}$/.test(v ?? '')}
                onRun={async () => {
                  await act('auth.setPin', { id: p.id, pin: v }, { success: `${p.name}'s PIN is now ${v}` });
                  const n = { ...edit };
                  delete n[p.id];
                  setEdit(n);
                }}
              >
                Save
              </AsyncButton>
            </div>
          );
        })}
      </Card>
      <AsyncButton variant="ghost" icon={<RefreshCw className="h-4 w-4" />} onRun={() => confirm('Give every guest a new random PIN? Anyone logged in will need to log in again.') && act('auth.randomizePlayers', {}, { success: 'New guest PINs generated' })}>
        New random PINs for all guests
      </AsyncButton>
    </div>
  );
}
