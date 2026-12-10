import { motion } from 'framer-motion';
import { Coins, Gavel, Mail, Share2 } from 'lucide-react';
import { useState } from 'react';
import { Button, Countdown, Sheet } from '../../components/ui';
import { cx } from '../../lib/format';
import { usePV } from './ctx';

export default function AuctionTab() {
  const { view, act, offset } = usePV();
  const a = view.party.games.auction;
  const credits = view.party.credits.balance;
  const open = a.envelopes.find((e) => e.status === 'open');
  const [amount, setAmount] = useState<number | ''>('');
  const [share, setShare] = useState<string | null>(null);
  const won = a.envelopes.filter((e) => e.mine);
  const steps = open ? [0, 1, 2, 4].map((k) => open.minBid + k * open.minIncrement).filter((v) => v <= credits) : [];

  return (
    <div className="space-y-5">
      <div>
        <div className="label !text-signal">Game 4 · Individual</div>
        <h1 className="font-display text-[30px] font-semibold">The Christmas Auction</h1>
        <p className="mt-1 text-sm text-steel">{a.instructions}</p>
      </div>

      <div className="paper flex items-center justify-between p-4">
        <div className="flex items-center gap-2.5">
          <Coins className="h-6 w-6 text-[#b08a43]" />
          <div>
            <div className="label">Your credits</div>
            <div className="font-display text-3xl font-semibold tabular-nums">{credits}</div>
          </div>
        </div>
        <div className="text-right text-xs text-pine/60">Credits ≠ team points</div>
      </div>

      {a.status !== 'live' && <div className="card p-5 text-center text-sm text-steel">{a.status === 'done' ? 'The auction has finished.' : 'The auction hasn’t started yet.'}</div>}

      {a.status === 'live' && !open && <div className="card p-5 text-center text-sm text-steel">Waiting for the host to reveal the next envelope…</div>}

      {open && (
        <motion.div key={open.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="card border-amber/60 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="label !text-amber">Now bidding</div>
              <div className="font-display text-2xl font-semibold">{open.label}</div>
            </div>
            {(open.endsAt || open.pausedRemainingMs !== null) && <Countdown t={open} offset={offset} className="text-2xl font-semibold" warnAt={15_000} />}
          </div>
          <p className="mt-2 whitespace-pre-line text-[15px] text-paper/90">{open.description}</p>
          <div className="mt-3 text-sm text-steel">
            Minimum bid <b className="text-paper">{open.minBid}</b> · steps of {open.minIncrement} · {open.bidCount} secret bid{open.bidCount === 1 ? '' : 's'} so far
          </div>
          {open.myBid !== null && <div className="mt-3 rounded-xl bg-signal/15 px-3 py-2 text-sm">Your secret bid: <b>{open.myBid}</b> — you can change it until the hammer falls.</div>}
          <div className="mt-4 grid grid-cols-4 gap-2">
            {steps.map((v) => (
              <button key={v} onClick={() => setAmount(v)} className={cx('rounded-xl border py-2.5 text-sm font-semibold', amount === v ? 'border-amber bg-amber/15 text-amber' : 'border-line')}>{v}</button>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input type="number" inputMode="numeric" className="input" placeholder={`Your bid (min ${open.minBid})`} value={amount} onChange={(e) => setAmount(e.target.value === '' ? '' : Number(e.target.value))} />
            <Button
              variant="amber"
              icon={<Gavel className="h-4 w-4" />}
              disabled={amount === '' || amount > credits}
              onClick={async () => {
                const r = await act('p.bid', { envelopeId: open.id, amount }, { success: `Secret bid placed: ${amount}` });
                if (r !== undefined) setAmount('');
              }}
            >
              Bid
            </Button>
          </div>
          {credits < open.minBid && <p className="mt-2 text-xs text-crit">You don’t have enough credits for this one.</p>}
          <p className="mt-2 text-xs text-steel">Bids are secret. Highest bid wins; ties go to the {a.tieBreak === 'earliest' ? 'earliest bid' : 'luck of the draw'}.</p>
        </motion.div>
      )}

      {won.length > 0 && (
        <div>
          <div className="label mb-2">Your envelopes</div>
          <div className="space-y-2">
            {won.map((e) => (
              <div key={e.id} className="paper p-4">
                <div className="flex items-center justify-between">
                  <div className="font-display text-lg font-semibold">{e.label}</div>
                  <span className="text-xs text-pine/60">paid {e.price} credits</span>
                </div>
                <p className="mt-2 whitespace-pre-line text-[15px]">{e.contents}</p>
                {e.shared ? (
                  <p className="mt-2 text-xs text-pine/60">You shared this with everyone.</p>
                ) : (
                  <Button size="sm" variant="secondary" className="mt-3 !border-[#d8c49a] !bg-white/60 !text-pine" icon={<Share2 className="h-4 w-4" />} onClick={() => setShare(e.id)}>Share with everyone</Button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="label mb-2">All envelopes</div>
        <div className="grid grid-cols-2 gap-2">
          {a.envelopes.map((e) => (
            <div key={e.id} className={cx('rounded-xl border p-3', e.status === 'open' ? 'border-amber/60' : e.mine ? 'border-signal/60' : 'border-line', (e.status === 'sold' || e.status === 'unsold') && !e.mine && 'opacity-60')}>
              <div className="flex items-center gap-1.5 font-medium"><Mail className="h-3.5 w-3.5 text-steel" /> {e.label}</div>
              <div className="mt-1 text-xs text-steel">{e.status === 'sold' ? `${e.mine ? 'You' : e.winner} · ${e.price} cr${e.shared ? ' · shared' : ''}` : e.status === 'open' ? 'Bidding now' : e.status === 'unsold' ? 'No sale' : 'Sealed'}</div>
              {e.shared && !e.mine && e.contents && <p className="mt-1.5 text-xs text-paper/80">{e.contents}</p>}
            </div>
          ))}
        </div>
      </div>

      <Sheet open={!!share} onClose={() => setShare(null)} title={<span className="font-display">Share it?</span>}>
        <p className="text-steel">Everyone will see what’s inside this envelope. You can’t take it back.</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => setShare(null)}>Keep it secret</Button>
          <Button onClick={async () => { await act('p.env.share', { envelopeId: share }, { success: 'Shared with everyone' }); setShare(null); }}>Share</Button>
        </div>
      </Sheet>
    </div>
  );
}
