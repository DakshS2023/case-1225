import { ADMIN_ID } from '@engine/types.ts';
import { Eye, EyeOff, Lock, Printer, Unlock } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, PageHeader } from '../../components/ui';
import { useAV } from './ctx';

/** Host-only, read-only: the PINs are fixed and cannot be changed from the app. */
export default function PinsAdmin() {
  const { view, act } = useAV();
  const s = view.state;
  const pins = s.auth?.pins ?? {};
  const [show, setShow] = useState(false);
  const locked = Object.entries(s.auth?.fails ?? {}).filter(([, f]) => f.until > view.serverNow);
  const people = [{ id: ADMIN_ID, name: 'Host (you)' }, ...s.players.map((p) => ({ id: p.id, name: p.name }))];
  return (
    <div className="space-y-4">
      <PageHeader
        kicker="Logins"
        title="PINs"
        sub="Everyone logs in with their name and their own 4-digit PIN. These PINs are fixed and can’t be changed from the app."
        right={
          <div className="flex gap-2">
            <Button variant="secondary" icon={show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show PINs'}</Button>
            <a href="/print/pins" target="_blank" rel="noreferrer"><Button icon={<Printer className="h-4 w-4" />}>Print place cards</Button></a>
          </div>
        }
      />
      {locked.length > 0 && (
        <Card className="flex items-center gap-3 p-3.5 text-sm">
          <span className="flex-1">Locked out for a minute after wrong PINs: {locked.map(([id]) => people.find((p) => p.id === id)?.name ?? id).join(', ')}</span>
          <Button size="sm" variant="secondary" icon={<Unlock className="h-4 w-4" />} onClick={() => act('auth.unlock')}>Unlock now</Button>
        </Card>
      )}
      <Card className="divide-y divide-line/60">
        {people.map((p) => (
          <div key={p.id} className="flex items-center gap-3 px-4 py-3">
            <span className="flex-1 font-medium">{p.name}</span>
            <span className="font-mono text-lg tracking-[0.3em]">{show ? pins[p.id] ?? '—' : '••••'}</span>
            <Lock className="h-3.5 w-3.5 text-steel" aria-label="Fixed" />
          </div>
        ))}
      </Card>
    </div>
  );
}
