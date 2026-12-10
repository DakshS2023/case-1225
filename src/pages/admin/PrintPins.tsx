import { ADMIN_ID } from '@engine/types.ts';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { Spinner } from '../../components/ui';
import { useSession } from '../../state/session';
import { ViewProvider } from '../../state/view';
import { useAV } from './ctx';

/** Printable place cards: name, PIN and a QR to open the site. */
export default function PrintPins() {
  const { backend } = useSession();
  if (!backend) return <Spinner />;
  return (
    <ViewProvider backend={backend} as="self" fallback={<Spinner />}>
      <Cards />
    </ViewProvider>
  );
}

function Cards() {
  const { view } = useAV();
  const [qr, setQr] = useState('');
  useEffect(() => {
    void QRCode.toDataURL(window.location.origin, { margin: 1, width: 300 }).then(setQr);
  }, []);
  const pins = view.state.auth?.pins ?? {};
  return (
    <div className="min-h-screen bg-white p-6 text-black">
      <style>{`@page { size: A4; margin: 12mm; } @media print { .noprint { display:none } }`}</style>
      <div className="noprint mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl font-semibold">CASE 1225 — place cards</h1>
        <button onClick={() => window.print()} className="rounded-full bg-[#1B3326] px-5 py-2.5 text-sm font-semibold text-white">Print</button>
      </div>
      <div className="grid grid-cols-2 gap-5">
        {view.state.players.map((p) => (
          <div key={p.id} className="flex items-center gap-4 rounded-2xl border-[3px] border-[#c9a55a] p-5" style={{ pageBreakInside: 'avoid' }}>
            {qr && <img src={qr} alt="" className="h-24 w-24" />}
            <div>
              <div className="font-display text-sm text-[#7C1D2B]">Case <i>1225</i> · A Christmas Mystery</div>
              <div className="font-display text-3xl font-semibold">{p.name}</div>
              <div className="mt-1 text-sm text-neutral-600">Your PIN</div>
              <div className="font-mono text-3xl font-bold tracking-[0.3em]">{pins[p.id]}</div>
            </div>
          </div>
        ))}
      </div>
      <p className="noprint mt-6 text-sm text-neutral-500">Host PIN is not printed ({pins[ADMIN_ID] ? 'set' : 'missing'}).</p>
    </div>
  );
}
