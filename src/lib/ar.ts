/**
 * Lightweight marker-based WebAR.
 *
 * Every CASE 1225 marker is a printed QR code. Each camera frame we locate the QR code
 * (jsQR — works on iOS Safari and Android Chrome, no native app, no 3D engine), take its
 * four corners, and compute a perspective homography so that an HTML overlay is pinned
 * onto the physical marker: it moves, scales and tilts with the paper as the phone moves.
 */
import jsQR from 'jsqr';

export type Pt = { x: number; y: number };
export type Quad = [Pt, Pt, Pt, Pt]; // TL, TR, BR, BL

/** Detect a QR code in the current video frame. Corners are returned in video pixel space. */
export function detectMarker(video: HTMLVideoElement, canvas: HTMLCanvasElement): { data: string; quad: Quad } | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;
  const w = Math.min(560, vw); // downscale for speed; ~15–30 fps on recent phones
  const k = w / vw;
  const h = Math.round(vh * k);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const r = jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
  if (!r) return null;
  const s = (p: Pt) => ({ x: p.x / k, y: p.y / k });
  const l = r.location;
  return { data: r.data, quad: [s(l.topLeftCorner), s(l.topRightCorner), s(l.bottomRightCorner), s(l.bottomLeftCorner)] };
}

/** Map video pixels to on-screen pixels for a <video> using object-fit: cover. */
export function videoToScreen(q: Quad, video: HTMLVideoElement, box: DOMRect): Quad {
  const k = Math.max(box.width / video.videoWidth, box.height / video.videoHeight);
  const ox = (box.width - video.videoWidth * k) / 2;
  const oy = (box.height - video.videoHeight * k) / 2;
  return q.map((p) => ({ x: p.x * k + ox, y: p.y * k + oy })) as Quad;
}

export function lerpQuad(a: Quad | null, b: Quad, t: number): Quad {
  if (!a) return b;
  return a.map((p, i) => ({ x: p.x + (b[i].x - p.x) * t, y: p.y + (b[i].y - p.y) * t })) as Quad;
}

/** Solve A·x = b (8×8) by Gaussian elimination with partial pivoting. */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / d;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / (row[i] || 1e-12));
}

/**
 * CSS matrix3d that maps an element of size `size`×`size` (transform-origin 0 0)
 * onto the quadrilateral `q` — a planar perspective homography.
 */
export function quadToMatrix3d(size: number, q: Quad): string {
  const src: Pt[] = [{ x: 0, y: 0 }, { x: size, y: 0 }, { x: size, y: size }, { x: 0, y: size }];
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i];
    const { x: X, y: Y } = q[i];
    A.push([x, y, 1, 0, 0, 0, -x * X, -y * X]);
    b.push(X);
    A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]);
    b.push(Y);
  }
  const h = solve(A, b);
  const m = [h[0], h[3], 0, h[6], h[1], h[4], 0, h[7], 0, 0, 1, 0, h[2], h[5], 0, 1];
  return `matrix3d(${m.map((v) => v.toFixed(8)).join(',')})`;
}

export function cameraSupported() {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;
}

/** The URL a marker's QR encodes. Scanning it with the phone's normal camera also works (deep link). */
export function markerUrl(code: string, origin = window.location.origin) {
  return `${origin}/ar/${code}`;
}
