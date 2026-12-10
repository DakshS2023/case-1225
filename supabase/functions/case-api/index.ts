/**
 * CASE 1225 — the only server entry point.
 *
 * POST { action, payload }   Authorization: Bearer <user access token | anon key>
 *
 * Identity: name + 4-digit PIN (stored in the case document, managed by the host).
 * A successful login returns a session token signed with HMAC-SHA256 (x-case-token header).
 * The token carries the login id and the PIN version, so changing a PIN signs that person out.
 * The client cannot choose its role; it is derived from the verified token here.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.46.1';
import { ADMIN_ID, adminView, applyAction, attemptLogin, canAccessAsset, displayView, EngineError, ensureAuth, playerView, sessionValid, type Actor, type CaseState } from '../_shared/engine/index.ts';
import { applyFixedPins, createSeedState, upgradeDoc } from '../_shared/seed.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SESSION_SECRET = Deno.env.get('SESSION_SECRET') ?? SERVICE_KEY;
const ALLOWED_ORIGIN = Deno.env.get('ALLOWED_ORIGIN') ?? '*';

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const cors = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-case-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function load(): Promise<{ doc: CaseState; version: number }> {
  const { data, error } = await db.from('case_state').select('doc, version').eq('id', 1).maybeSingle();
  if (error) throw error;
  if (data) {
    const doc = data.doc as CaseState;
    if (!doc.ar) doc.ar = createSeedState().ar; // upgrade a v1 document in place (saved on next write)
    ensureAuth(doc);
    applyFixedPins(doc); // the PINs are fixed — always the host's list
    upgradeDoc(doc); // v3: add the Grinch party system if missing (saved on next write)
    return { doc, version: Number(data.version) };
  }
  // First run: initialise from the server-side seed.
  await db.from('case_state').upsert({ id: 1, doc: createSeedState(), version: 1 }, { onConflict: 'id', ignoreDuplicates: true });
  return load();
}

async function save(doc: CaseState, expected: number): Promise<boolean> {
  const { data, error } = await db
    .from('case_state')
    .update({ doc, version: expected + 1, updated_at: new Date().toISOString() })
    .eq('id', 1)
    .eq('version', expected)
    .select('version');
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

async function broadcast() {
  // Data-free ping; every client re-fetches its own filtered view.
  await fetch(`${SUPABASE_URL}/realtime/v1/api/broadcast`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ topic: 'case1225', event: 'changed', payload: { at: Date.now() } }] }),
  }).catch(() => undefined);
}

// ---- PIN session tokens: base64url(payload).base64url(hmac) ----
const enc = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
let hmacKey: CryptoKey | null = null;
async function key() {
  hmacKey ??= await crypto.subtle.importKey('raw', enc.encode(SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  return hmacKey;
}
async function signToken(id: string, v: number) {
  const body = b64(enc.encode(JSON.stringify({ id, v, iat: Date.now() })));
  return `${body}.${b64(await crypto.subtle.sign('HMAC', await key(), enc.encode(body)))}`;
}
async function readToken(token: string | null): Promise<{ id: string; v: number } | null> {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  try {
    if (!(await crypto.subtle.verify('HMAC', await key(), unb64(sig), enc.encode(body)))) return null;
    const p = JSON.parse(new TextDecoder().decode(unb64(body)));
    return typeof p.id === 'string' && typeof p.v === 'number' ? p : null;
  } catch {
    return null;
  }
}

async function resolveActor(req: Request, state: CaseState): Promise<Actor | null> {
  const t = await readToken(req.headers.get('x-case-token'));
  if (!t || !sessionValid(state, t.id, t.v)) return null;
  return t.id === ADMIN_ID ? { role: 'admin' } : { role: 'player', playerId: t.id };
}

async function presenceMap(): Promise<Record<string, number>> {
  const { data } = await db.from('player_presence').select('player_id, last_seen');
  return Object.fromEntries((data ?? []).map((r) => [r.player_id, new Date(r.last_seen).getTime()]));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const { action, payload = {} } = await req.json();
    const now = Date.now();
    const { doc } = await load();

    // ---- Unauthenticated, public endpoints ----
    if (action === 'roster') return json({ players: doc.players.map((p) => ({ id: p.id, name: p.name })) });
    if (action === 'login') {
      for (let attempt = 0; attempt < 8; attempt++) {
        const cur = await load();
        const r = attemptLogin(cur.doc, String(payload.id ?? ''), String(payload.pin ?? ''), Date.now());
        if (r.state !== cur.doc && !(await save(r.state, cur.version))) continue; // record failures / clear lockout
        if (!r.ok) return json({ error: r.error }, 401);
        return json({ token: await signToken(r.id!, r.version!), role: r.role, playerId: r.role === 'player' ? r.id : null, name: r.name });
      }
      return json({ error: 'The server is busy — please try again.' }, 409);
    }
    if (action === 'view' && payload.as === 'display') return json(displayView(doc, now));
    if (action === 'asset.get' && payload.as === 'display') {
      if (!canAccessAsset(doc, 'display', undefined, String(payload.id))) return json({ error: 'Access denied' }, 403);
      const { data } = await db.from('case_assets').select('data').eq('id', payload.id).maybeSingle();
      return json({ data: data?.data ?? null });
    }

    const actor = await resolveActor(req, doc);
    if (!actor) return json({ error: 'Authentication required' }, 401);

    switch (action) {
      case 'whoami':
        return json({ role: actor.role, playerId: actor.playerId ?? null, name: actor.role === 'admin' ? 'Chief Investigator' : doc.players.find((p) => p.id === actor.playerId)?.name });
      case 'view':
        if (actor.role === 'admin') return json(adminView(doc, now, await presenceMap()));
        return json(playerView(doc, actor.playerId!, now));
      case 'heartbeat':
        if (actor.role === 'player') await db.from('player_presence').upsert({ player_id: actor.playerId, last_seen: new Date().toISOString() });
        return json({ ok: true });
      case 'asset.get': {
        if (!canAccessAsset(doc, actor.role, actor.playerId, String(payload.id))) return json({ error: 'Access denied' }, 403);
        const { data } = await db.from('case_assets').select('data').eq('id', payload.id).maybeSingle();
        return json({ data: data?.data ?? null });
      }
      case 'asset.put': {
        if (actor.role !== 'admin') return json({ error: 'Forbidden' }, 403);
        const dataUrl = String(payload.dataUrl ?? '');
        if (!/^data:image\/(png|jpe?g|webp|gif);base64,/.test(dataUrl) || dataUrl.length > 3_000_000) return json({ error: 'Image must be PNG/JPEG/WebP under ~2MB.' }, 400);
        const { data, error } = await db.from('case_assets').insert({ data: dataUrl }).select('id').single();
        if (error) throw error;
        return json({ id: data.id });
      }
      case 'case.export':
        if (actor.role !== 'admin') return json({ error: 'Forbidden' }, 403);
        return json({ doc });
      case 'case.reset':
      case 'case.import': {
        if (actor.role !== 'admin') return json({ error: 'Forbidden' }, 403);
        const next = action === 'case.reset' ? createSeedState() : (payload.doc as CaseState);
        if (!next || next.schema !== 1 || !Array.isArray(next.players)) return json({ error: 'Invalid case document' }, 400);
        const cur = await load();
        await db.from('case_state').update({ doc: next, version: cur.version + 1 }).eq('id', 1);
        await db.from('admin_audit_logs').insert({ actor: 'Chief Investigator', action: action === 'case.reset' ? 'Case reset to seed' : 'Case imported' });
        await broadcast();
        return json({ ok: true });
      }
    }

    // ---- State-changing actions: optimistic concurrency with retry ----
    for (let attempt = 0; attempt < 8; attempt++) {
      const cur = await load();
      const out = applyAction(cur.doc, actor, String(action), payload, Date.now());
      if (await save(out.state, cur.version)) {
        if (actor.role === 'admin') {
          const before = new Set(cur.doc.audit.map((a) => a.id));
          const fresh = out.state.audit.filter((a) => !before.has(a.id)).map((a) => ({ actor: a.actor, action: a.action, detail: a.detail, at: new Date(a.at).toISOString() }));
          if (fresh.length) await db.from('admin_audit_logs').insert(fresh);
        }
        // Quiet actions (read receipts, notes) do not need to wake every screen.
        if (!['msg.read', 'notes.save', 'evidence.view'].includes(String(action))) await broadcast();
        return json({ result: out.result });
      }
      await new Promise((r) => setTimeout(r, 20 + Math.random() * 60 * (attempt + 1)));
    }
    return json({ error: 'The server is busy — please try again.' }, 409);
  } catch (e) {
    if (e instanceof EngineError) return json({ error: e.message }, e.code === 'forbidden' ? 403 : 400);
    console.error(e);
    return json({ error: 'Internal error' }, 500);
  }
});
