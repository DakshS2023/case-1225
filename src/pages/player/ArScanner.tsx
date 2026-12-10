import { AnimatePresence, motion } from 'framer-motion';
import { Camera, CameraOff, Keyboard, ScanLine, Sparkles, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Candle, Ornament, Present, Snowflake, Star } from '../../components/Decor';
import { Button } from '../../components/ui';
import { cameraSupported, detectMarker, lerpQuad, quadToMatrix3d, videoToScreen, type Quad } from '../../lib/ar';
import { cx } from '../../lib/format';
import { speak } from '../../lib/sound';
import { usePV } from './ctx';

export interface ScanResult {
  id: string;
  title: string;
  kind: string;
  message: string;
  speaker: string;
  first: boolean;
  points: number;
  clue: string | null;
  huntFound: number;
  huntTotal: number;
  huntComplete: boolean;
  huntBonus: number;
}

const BOX = 220; // overlay coordinate system, mapped onto the marker

/**
 * Camera scanner. States: intro → camera (live AR) → found (overlay pinned to marker + card)
 * Fallback: typed code → the same surprise without the camera (clearly labelled).
 */
export default function ArScanner() {
  const { act } = usePV();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<'intro' | 'camera' | 'fallback'>('intro');
  const [camError, setCamError] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [err, setErr] = useState('');
  const [tracking, setTracking] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const quadRef = useRef<Quad | null>(null);
  const lastSeen = useRef(0);
  const busy = useRef(false);
  const resolved = useRef<Map<string, ScanResult>>(new Map());
  const currentCode = useRef<string | null>(null);

  const resolve = useCallback(
    async (code: string) => {
      if (resolved.current.has(code)) {
        setResult(resolved.current.get(code)!);
        return;
      }
      if (busy.current) return;
      busy.current = true;
      setErr('');
      try {
        const r = await act<ScanResult>('ar.scan', { code }, { silent: true });
        if (r) {
          resolved.current.set(code, r);
          setResult(r);
          navigator.vibrate?.(40);
          if (r.kind === 'character' && r.message) speak(r.message, 0.95);
        } else setErr('That marker isn’t ready yet — or it isn’t a CASE 1225 marker.');
      } finally {
        busy.current = false;
      }
    },
    [act],
  );

  // Deep link (?code=XYZ) from scanning a printed marker with the phone's own camera app.
  useEffect(() => {
    const c = params.get('code');
    if (c) {
      setMode('fallback');
      void resolve(c);
    }
  }, [params, resolve]);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  // Camera permission is requested only here, when the player taps "Open camera".
  const start = async () => {
    setCamError('');
    if (!cameraSupported()) {
      setCamError('This browser can’t open the camera here.');
      setMode('fallback');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      streamRef.current = stream;
      setMode('camera');
      requestAnimationFrame(() => {
        const v = videoRef.current!;
        v.srcObject = stream;
        void v.play();
      });
    } catch (e) {
      setCamError((e as Error).name === 'NotAllowedError' ? 'Camera access was declined. You can allow it in your browser settings, or use the code instead.' : 'The camera could not be started.');
      setMode('fallback');
    }
  };

  // Tracking loop: detect → smooth → pin overlay with a perspective transform.
  useEffect(() => {
    if (mode !== 'camera') return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const v = videoRef.current;
      const c = canvasRef.current;
      const stage = stageRef.current;
      if (!v || !c || !stage || v.readyState < 2) return;
      const hit = detectMarker(v, c);
      const now = performance.now();
      if (hit) {
        lastSeen.current = now;
        const q = videoToScreen(hit.quad, v, stage.getBoundingClientRect());
        quadRef.current = lerpQuad(quadRef.current, q, 0.55);
        if (overlayRef.current) overlayRef.current.style.transform = quadToMatrix3d(BOX, quadRef.current);
        if (currentCode.current !== hit.data) {
          currentCode.current = hit.data;
          void resolve(hit.data);
        }
        setTracking(true);
      } else if (now - lastSeen.current > 600) {
        setTracking(false);
        quadRef.current = null;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, resolve]);

  const close = () => {
    stop();
    nav('/app/discover');
  };

  // ---------------------------------------------------------------- camera view
  if (mode === 'camera')
    return (
      <div className="fixed inset-0 z-[60] bg-black">
        <div ref={stageRef} className="absolute inset-0 overflow-hidden">
          <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 h-full w-full object-cover" />
          <canvas ref={canvasRef} className="hidden" />
          {/* The AR layer — pinned to the physical marker */}
          <div ref={overlayRef} className={cx('absolute left-0 top-0 transition-opacity duration-200', tracking && result ? 'opacity-100' : 'opacity-0')} style={{ width: BOX, height: BOX, transformOrigin: '0 0' }}>
            {result && <ArOverlay key={result.id} r={result} />}
          </div>
          {!tracking && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative h-60 w-60 rounded-3xl border-2 border-cream/70 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
                <motion.div className="absolute inset-x-4 h-0.5 bg-signal/90" animate={{ top: ['10%', '90%', '10%'] }} transition={{ repeat: Infinity, duration: 2.4 }} />
              </div>
            </div>
          )}
        </div>
        <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4 safe-top">
          <div className="rounded-full bg-black/50 px-3.5 py-2 text-[13px] text-cream backdrop-blur">{tracking ? 'Marker found — hold steady' : 'Point at a CASE 1225 marker'}</div>
          <button onClick={close} className="rounded-full bg-black/50 p-2.5 text-cream backdrop-blur" aria-label="Close camera">
            <X className="h-5 w-5" />
          </button>
        </div>
        <AnimatePresence>
          {(result || err) && (
            <motion.div initial={{ y: 200 }} animate={{ y: 0 }} exit={{ y: 200 }} className="absolute inset-x-3 bottom-3 safe-bottom">
              {result ? <RevealCard r={result} onDone={() => { setResult(null); currentCode.current = null; }} compact /> : <div className="rounded-2xl bg-berry/95 p-4 text-sm text-cream">{err}</div>}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );

  // ---------------------------------------------------------------- intro / fallback
  return (
    <div className="space-y-5">
      <button onClick={() => nav('/app/discover')} className="label hover:text-paper">← Discover</button>
      {mode === 'intro' && (
        <div className="paper p-6 text-center">
          <ScanLine className="mx-auto h-10 w-10 text-[#8a6a2c]" />
          <h1 className="mt-3 font-display text-[28px] font-semibold">Scan a marker</h1>
          <p className="mx-auto mt-2 max-w-xs text-[15px] text-pine/80">Point your camera at one of the golden CASE 1225 cards around the room. The surprise appears right on top of it.</p>
          <Button size="lg" className="mt-5 w-full" icon={<Camera className="h-5 w-5" />} onClick={start}>
            Open camera
          </Button>
          <button onClick={() => setMode('fallback')} className="mt-4 inline-flex items-center gap-1.5 text-sm text-pine/70 underline-offset-2 hover:underline">
            <Keyboard className="h-4 w-4" /> No camera? Type the code instead
          </button>
          <p className="mt-4 text-xs text-pine/60">Your browser will ask for camera permission. Nothing is recorded or uploaded — the camera is only used on your phone to find the marker.</p>
        </div>
      )}
      {mode === 'fallback' && <Fallback error={camError} onCode={resolve} onCamera={start} />}
      {err && mode !== 'intro' && <p className="rounded-xl bg-berry/60 px-4 py-3 text-sm text-cream">{err}</p>}
      {result && mode === 'fallback' && (
        <>
          <div className="relative mx-auto h-56 w-56">
            <ArOverlay r={result} />
          </div>
          <RevealCard r={result} onDone={() => nav('/app/discover')} />
        </>
      )}
    </div>
  );
}

function Fallback({ error, onCode, onCamera }: { error: string; onCode: (c: string) => void; onCamera: () => void }) {
  const [code, setCode] = useState('');
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 text-steel">
        <CameraOff className="h-4 w-4" /> <span className="label">Camera-free version</span>
      </div>
      {error && <p className="mt-2 text-sm text-amber">{error}</p>}
      <p className="mt-2 text-sm text-steel">Type the short code printed under the marker.</p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) onCode(code);
        }}
      >
        <input className="input font-mono uppercase tracking-widest" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. ORN1" autoCapitalize="characters" />
        <Button type="submit" disabled={!code.trim()}>Reveal</Button>
      </form>
      {cameraSupported() && (
        <button onClick={onCamera} className="mt-3 inline-flex items-center gap-1.5 text-sm text-signal">
          <Camera className="h-4 w-4" /> Try the camera instead
        </button>
      )}
    </div>
  );
}

export function RevealCard({ r, onDone, compact }: { r: ScanResult; onDone: () => void; compact?: boolean }) {
  return (
    <div className={cx('paper p-5', compact && 'max-h-[45vh] overflow-y-auto')}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="label">{r.kind === 'hidden' ? `Ornament ${r.huntFound} of ${r.huntTotal}` : r.kind === 'character' ? r.speaker : 'You discovered'}</div>
          <div className="font-display text-[22px] font-semibold leading-tight">{r.title}</div>
        </div>
        {r.points > 0 && <span className="shrink-0 rounded-full bg-berry px-3 py-1 text-sm font-semibold text-cream">+{r.points}</span>}
      </div>
      <p className={cx('mt-2 text-[15px] leading-relaxed text-pine/90', r.kind === 'character' && 'font-display italic')}>{r.kind === 'character' ? `“${r.message}”` : r.message}</p>
      {r.clue && <p className="mt-2 text-sm text-[#8a6a2c]">Added to your clues: {r.clue}</p>}
      {r.huntComplete && <p className="mt-2 font-semibold text-berry">You found every ornament! +{r.huntBonus} bonus</p>}
      {!r.first && <p className="mt-2 text-xs text-pine/60">You found this one earlier.</p>}
      <Button className="mt-4 w-full" variant="secondary" onClick={onDone}>
        {compact ? 'Keep exploring' : 'Done'}
      </Button>
    </div>
  );
}

/** The animated surprise drawn ON the marker (coordinate box = the QR square). */
export function ArOverlay({ r }: { r: ScanResult }) {
  const glow = 'drop-shadow-[0_0_18px_rgba(232,198,110,0.9)]';
  const sparks = Array.from({ length: 10 }, (_, i) => i);
  return (
    <div className="absolute inset-0">
      <motion.div className="absolute inset-0 rounded-[18%] border-[3px] border-amber/90 bg-amber/10" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5 }} />
      {sparks.map((i) => (
        <motion.span
          key={i}
          className="absolute left-1/2 top-1/2 h-2 w-2 rounded-full bg-amber"
          initial={{ x: 0, y: 0, opacity: 1 }}
          animate={{ x: Math.cos((i / 10) * Math.PI * 2) * 150, y: Math.sin((i / 10) * Math.PI * 2) * 150, opacity: 0 }}
          transition={{ duration: 1.2, delay: 0.2, repeat: Infinity, repeatDelay: 1.5 }}
        />
      ))}
      {r.kind === 'present' && (
        <>
          <motion.div className={cx('absolute inset-[12%] text-amber', glow)} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', damping: 9 }}>
            <Present className="h-full w-full" />
          </motion.div>
          <motion.div className="absolute left-[30%] top-[-70%] w-[40%] text-amber" initial={{ y: 80, opacity: 0, rotate: -20 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ delay: 0.7, duration: 0.8 }}>
            <Star className={cx('w-full', glow)} />
          </motion.div>
        </>
      )}
      {(r.kind === 'hidden' || r.kind === 'clue') && (
        <motion.div className={cx('absolute left-[18%] top-[-62%] w-[64%] text-amber', glow)} initial={{ y: 60, opacity: 0 }} animate={{ y: [0, -8, 0], opacity: 1, rotate: [0, 8, -8, 0] }} transition={{ y: { repeat: Infinity, duration: 2.4 }, rotate: { repeat: Infinity, duration: 3 }, opacity: { duration: 0.6 } }}>
          <Ornament className="w-full" />
        </motion.div>
      )}
      {r.kind === 'character' && (
        <motion.div className="absolute left-[-15%] top-[-75%] w-[130%] rounded-2xl bg-cream/95 p-3 text-center font-display text-[15px] italic text-pine shadow-2xl" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 14 }}>
          “{r.message.slice(0, 90)}{r.message.length > 90 ? '…' : ''}”
          <div className="mt-1 font-sans text-[10px] not-italic uppercase tracking-widest text-[#8a6a2c]">{r.speaker}</div>
        </motion.div>
      )}
      {r.kind === 'practice' && (
        <motion.div className={cx('absolute inset-[15%] text-snow', glow)} initial={{ rotate: -90, scale: 0 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', damping: 10 }}>
          <Snowflake className="h-full w-full" />
        </motion.div>
      )}
      {r.kind === 'finale' && (
        <>
          <motion.div className={cx('absolute left-[25%] top-[-40%] w-[50%] text-amber', glow)} initial={{ scale: 0 }} animate={{ scale: [0, 1.2, 1] }} transition={{ duration: 1 }}>
            <Star className="w-full" />
          </motion.div>
          <div className="absolute inset-x-[-20%] bottom-[-35%] flex justify-between">
            {[0, 1, 2].map((i) => (
              <Candle key={i} className="h-16 w-6" />
            ))}
          </div>
          <motion.div className="absolute inset-x-[-30%] top-[-75%] text-center font-display text-2xl font-semibold text-cream drop-shadow-lg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }}>
            Merry Christmas
          </motion.div>
        </>
      )}
      <motion.div className="absolute bottom-[-18%] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/60 px-3 py-1 text-[12px] font-semibold text-amber" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>
        <Sparkles className="mr-1 inline h-3 w-3" />
        {r.title}
      </motion.div>
    </div>
  );
}
