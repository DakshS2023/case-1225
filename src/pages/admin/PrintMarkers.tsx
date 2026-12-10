import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { Spinner } from '../../components/ui';
import { markerUrl } from '../../lib/ar';
import { useSession } from '../../state/session';
import { ViewProvider } from '../../state/view';
import { useAV } from './ctx';

/** Printable sheet of AR markers (opens in its own tab, prints on white). */
export default function PrintMarkers() {
  const { backend } = useSession();
  if (!backend) return <Spinner />;
  return (
    <ViewProvider backend={backend} as="self" fallback={<Spinner />}>
      <Sheet />
    </ViewProvider>
  );
}

function Sheet() {
  const { view } = useAV();
  const markers = view.state.ar.markers;
  const [qr, setQr] = useState<Record<string, string>>({});
  useEffect(() => {
    Promise.all(markers.map(async (m) => [m.code, await QRCode.toDataURL(markerUrl(m.code), { errorCorrectionLevel: 'M', margin: 2, width: 520, color: { dark: '#0b0b0b', light: '#ffffff' } })] as const)).then((e) => setQr(Object.fromEntries(e)));
  }, [markers]);
  const label = (k: string) => ({ hidden: 'Hidden ornament', practice: 'Practice marker', present: 'Mystery present', character: 'A message', finale: 'The final surprise', clue: 'A clue' })[k] ?? 'Marker';
  return (
    <div className="min-h-screen bg-white p-6 text-black print:p-0">
      <style>{`@page { size: A4; margin: 12mm; } @media print { .noprint { display:none } body { background:#fff } }`}</style>
      <div className="noprint mb-6 flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold">CASE 1225 — AR markers ({markers.length})</h1>
          <p className="text-sm text-neutral-600">Print at 100% on plain white paper. Matte is best — gloss and laminate cause glare.</p>
          {/localhost|127\.0\.0\.1|^http:\/\/192\./.test(window.location.origin) && (
            <p className="mt-1 text-sm font-semibold text-[#7C1D2B]">You are printing from {window.location.origin}. Print from the live party website instead, so guests’ normal camera apps can open these cards. (The in-app scanner works either way.)</p>
          )}
        </div>
        <button onClick={() => window.print()} className="rounded-full bg-[#1B3326] px-5 py-2.5 text-sm font-semibold text-white">Print</button>
      </div>
      <div className="grid grid-cols-2 gap-6">
        {markers.map((m) => (
          <div key={m.id} className="flex break-inside-avoid flex-col items-center rounded-2xl border-[3px] border-[#c9a55a] p-5 text-center" style={{ pageBreakInside: 'avoid' }}>
            <div className="font-display text-lg font-semibold tracking-wide text-[#7C1D2B]">Case <i>1225</i></div>
            <div className="text-[11px] uppercase tracking-[0.2em] text-neutral-500">{label(m.kind)}</div>
            {qr[m.code] ? <img src={qr[m.code]} alt={m.code} className="my-3 w-[64mm] max-w-full" /> : <div className="my-3 h-[64mm] w-[64mm] bg-neutral-100" />}
            <div className="text-[12px] text-neutral-700">Open CASE 1225 → Discover → Scan</div>
            <div className="mt-1 font-mono text-xl font-bold tracking-[0.25em]">{m.code}</div>
            <div className="noprint mt-2 text-[11px] text-neutral-400">{m.title} · place: {m.hint}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
