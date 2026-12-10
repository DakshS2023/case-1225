import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { describe, expect, it } from 'vitest';
import { quadToMatrix3d, type Quad } from '../src/lib/ar';
import { parseArCode } from '../supabase/functions/_shared/engine/index.ts';

function apply(m: number[], x: number, y: number) {
  // CSS matrix3d is column-major: X = m0 x + m4 y + m12, Y = m1 x + m5 y + m13, W = m3 x + m7 y + m15
  const w = m[3] * x + m[7] * y + m[15];
  return { x: (m[0] * x + m[4] * y + m[12]) / w, y: (m[1] * x + m[5] * y + m[13]) / w };
}

describe('WebAR', () => {
  it('homography pins the overlay box exactly onto a tilted marker', () => {
    const q: Quad = [{ x: 103, y: 80 }, { x: 290, y: 112 }, { x: 270, y: 330 }, { x: 88, y: 290 }];
    const m = quadToMatrix3d(220, q).replace(/^matrix3d\(|\)$/g, '').split(',').map(Number);
    const corners = [apply(m, 0, 0), apply(m, 220, 0), apply(m, 220, 220), apply(m, 0, 220)];
    corners.forEach((c, i) => {
      expect(c.x).toBeCloseTo(q[i].x, 3);
      expect(c.y).toBeCloseTo(q[i].y, 3);
    });
  });

  it('a printed marker is detected and decodes to its code', () => {
    const qr = QRCode.create('https://party.example/ar/ORN3', { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    const scale = 8;
    const pad = 4 * scale;
    const size = n * scale + pad * 2;
    const rgba = new Uint8ClampedArray(size * size * 4).fill(255);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        if (qr.modules.get(x, y))
          for (let dy = 0; dy < scale; dy++)
            for (let dx = 0; dx < scale; dx++) {
              const i = ((pad + y * scale + dy) * size + pad + x * scale + dx) * 4;
              rgba[i] = rgba[i + 1] = rgba[i + 2] = 0;
            }
    const r = jsQR(rgba, size, size);
    expect(r).not.toBeNull();
    expect(parseArCode(r!.data)).toBe('ORN3');
    // Corners are found where the marker actually is, so the overlay can be pinned to it.
    expect(r!.location.topLeftCorner.x).toBeCloseTo(pad, -1);
    expect(r!.location.bottomRightCorner.x).toBeCloseTo(size - pad, -1);
  });
});
