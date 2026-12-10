import type { PlayerEvidence } from '@engine/views.ts';
import { motion } from 'framer-motion';
import { ChevronRight, Lock, MapPin, ScanLine } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Divider, Ornament } from '../../components/Decor';
import { AssetImage, Button, Sheet } from '../../components/ui';
import { cx } from '../../lib/format';
import { usePV } from './ctx';

const KIND_LABEL: Record<string, string> = { practice: 'Practice', clue: 'Clue', hidden: 'Hidden ornament', present: 'Mystery present', character: 'A message', finale: 'Finale' };

export default function DiscoverPage() {
  const { view, act } = usePV();
  const nav = useNavigate();
  const [clue, setClue] = useState<PlayerEvidence | null>(null);
  const [openMarker, setOpenMarker] = useState<string | null>(null);
  const ar = view.ar;
  const hidden = ar.markers.filter((m) => m.kind === 'hidden');
  const others = ar.markers.filter((m) => m.kind !== 'hidden' && m.kind !== 'practice');
  const clues = [...view.evidence].sort((a, b) => (b.releasedAt ?? 0) - (a.releasedAt ?? 0));

  return (
    <div className="space-y-5">
      <div>
        <div className="label !text-signal">Around the room</div>
        <h1 className="font-display text-[30px] font-semibold">Discover</h1>
      </div>

      <div className="paper p-5 text-center">
        <ScanLine className="mx-auto h-9 w-9 text-berry" />
        <h2 className="mt-2 font-display text-2xl font-semibold">Find a golden card?</h2>
        <p className="mx-auto mt-1 max-w-xs text-sm text-pine/75">Scan it with your camera to see what’s hidden there.</p>
        <Button size="lg" className="mt-4 w-full" icon={<ScanLine className="h-5 w-5" />} onClick={() => nav('/app/discover/scan')} disabled={!ar.enabled && !ar.markers.some((m) => m.kind === 'practice')}>
          Scan
        </Button>
        {!ar.enabled && <p className="mt-2 text-xs text-pine/60">The hidden cards wake up later tonight. You can try the practice marker now.</p>}
      </div>

      {hidden.length > 0 && (
        <div className="card p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-display text-lg font-semibold">The Ornament Hunt</div>
              <div className="text-xs text-steel">Find all {hidden.length} for a +{ar.huntBonus} bonus</div>
            </div>
            <div className="font-display text-2xl font-semibold text-signal">
              {ar.huntFound}/{ar.huntTotal}
            </div>
          </div>
          <div className="mt-3 grid grid-cols-6 gap-2">
            {hidden.map((m) => (
              <button key={m.id} onClick={() => setOpenMarker(m.id)} className={cx('flex aspect-[4/5] items-center justify-center rounded-xl border', m.found ? 'border-signal/60 bg-signal/10 text-amber' : 'border-line text-line')}>
                <motion.div animate={m.found ? { rotate: [0, 6, -6, 0] } : {}} transition={{ repeat: Infinity, duration: 3 }}>
                  <Ornament className="h-8 w-7" />
                </motion.div>
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-steel">Tap an ornament for a hint.</p>
        </div>
      )}

      {others.length > 0 && (
        <div className="space-y-2">
          <div className="label">Other surprises</div>
          {others.map((m) => (
            <button key={m.id} onClick={() => setOpenMarker(m.id)} className="card flex w-full items-center gap-3 p-4 text-left">
              <span className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', m.found ? 'bg-signal text-pine' : 'border border-line text-steel')}>{m.active || m.found ? <MapPin className="h-4 w-4" /> : <Lock className="h-4 w-4" />}</span>
              <span className="flex-1">
                <span className="block font-medium">{m.title}</span>
                <span className="block text-xs text-steel">{m.found ? 'Found' : m.active ? m.hint : 'Not awake yet'}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-steel" />
            </button>
          ))}
        </div>
      )}

      <Divider />

      <div>
        <div className="label mb-2">Clues you’ve collected ({clues.length})</div>
        {clues.length === 0 ? (
          <p className="text-sm text-steel">Clues turn up as the evening goes on — from games, presents and hidden cards. No need to study them; just keep them in mind.</p>
        ) : (
          <div className="space-y-2">
            {clues.map((e) => (
              <button
                key={e.id}
                onClick={() => {
                  setClue(e);
                  if (!e.viewed) void act('evidence.view', { id: e.id }, { silent: true });
                }}
                className="card flex w-full items-center gap-3 p-4 text-left"
              >
                {!e.viewed && <span className="h-2 w-2 shrink-0 rounded-full bg-crit" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.title}</span>
                  <span className="block truncate text-xs text-steel">{e.description}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-steel" />
              </button>
            ))}
          </div>
        )}
      </div>

      <Sheet open={!!clue} onClose={() => setClue(null)} title={<span className="font-display">A clue</span>}>
        {clue && (
          <div className="paper -m-1 p-5">
            <div className="label">{clue.discoveredAt || 'Wintergate Hall'}</div>
            <h3 className="mt-1 font-display text-2xl font-semibold">{clue.title}</h3>
            {clue.imageAssetId && <AssetImage id={clue.imageAssetId} className="mt-3 max-h-[50vh] w-full rounded-xl !object-contain" />}
            {clue.audioUrl && <audio controls src={clue.audioUrl} className="mt-3 w-full" />}
            <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-pine/90">{clue.body}</p>
          </div>
        )}
      </Sheet>

      <Sheet open={!!openMarker} onClose={() => setOpenMarker(null)} title={<span className="font-display">{ar.markers.find((m) => m.id === openMarker)?.title}</span>}>
        {(() => {
          const m = ar.markers.find((x) => x.id === openMarker);
          if (!m) return null;
          return (
            <div className="paper -m-1 p-5">
              <div className="label">{KIND_LABEL[m.kind]}</div>
              {m.found ? (
                <>
                  {m.speaker && <div className="mt-1 text-sm text-[#8a6a2c]">{m.speaker}</div>}
                  <p className="mt-2 text-[15px] leading-relaxed">{m.message}</p>
                </>
              ) : (
                <>
                  <p className="mt-2 text-[15px]">
                    <b>Where to look:</b> {m.active ? m.hint : 'This one is still asleep. The host will wake it later.'}
                  </p>
                  {m.active && (
                    <Button className="mt-4 w-full" icon={<ScanLine className="h-4 w-4" />} onClick={() => nav('/app/discover/scan')}>
                      Scan it
                    </Button>
                  )}
                </>
              )}
            </div>
          );
        })()}
      </Sheet>
    </div>
  );
}
