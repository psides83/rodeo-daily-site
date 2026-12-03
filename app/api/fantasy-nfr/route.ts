import { timingSafeEqual, randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { supabasePublicUrl } from '../../lib/supabase-config';
import { emptyLeague, fantasyDeadline, fantasyEvents, validateTeam, type FantasyAthlete, type FantasyEvent, type FantasyLeague, type FantasyTeam } from '../../lib/fantasy-nfr';
import type { ApiPosition } from '../../lib/types';
import { mapPosition } from '../../lib/rodeo-data';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
function reply(data: unknown, status = 200) { return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' } }); }
async function database(path: string, init: RequestInit = {}) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('Supabase service role key is not configured.');
  const response = await fetch(`${supabasePublicUrl}/rest/v1/fantasy_nfr_leagues${path}`, { ...init, cache: 'no-store', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...init.headers } });
  if (!response.ok) throw new Error('Supabase storage unavailable. Check the fantasy schema and server configuration.');
  return response.json();
}
function authorized(request: Request) {
  const expected = process.env.FANTASY_ADMIN_KEY ?? '';
  const received = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  const expectedBytes = Buffer.from(expected);
  const receivedBytes = Buffer.from(received);
  return expected.length >= 24 && receivedBytes.length === expectedBytes.length && timingSafeEqual(expectedBytes, receivedBytes);
}
export async function GET(request: Request) {
  if (!authorized(request)) return reply({ error: 'Enter the shared fantasy access key. The server key must contain at least 24 characters.' }, 401);
  try {
    const rows = await database('?id=eq.nfr-2026&select=*');
    if (!rows.length) throw new Error('Initialize the league with supabase/fantasy-nfr-schema.sql.');
    return reply({ ...rows[0], deadline: fantasyDeadline });
  } catch (e) { return reply({ error: (e as Error).message }, 503); }
}
export async function POST(request: Request) {
  if (!authorized(request)) return reply({ error: 'Access key required.' }, 401);
  if (request.headers.get('origin') !== new URL(request.url).origin) return reply({ error: 'Invalid request origin.' }, 403);
  try {
    if (Number(request.headers.get('content-length')) > 20000) return reply({ error: 'Request too large.' }, 413);
    const body = await request.json();
    const rows = await database('?id=eq.nfr-2026&select=*');
    const row = rows[0];
    if (!row) throw new Error('Initialize the fantasy database schema first.');
    if (body.revision !== row.revision) return reply({ error: 'The league changed on another device. Refresh before saving.' }, 409);
    const state: FantasyLeague = row.state ?? emptyLeague;
    if (state.locked || Date.now() >= Date.parse(fantasyDeadline)) return reply({ error: 'Teams are locked for the 2026 NFR.' }, 423);
    if (body.action === 'roster') {
      if (state.roster.length) throw new Error('Contestant prices have already been frozen.');
      const origin = new URL(request.url).origin;
      state.roster = (await Promise.all(Object.keys(fantasyEvents).map(async event => {
        const response = await fetch(`${origin}/api/rodeo?${new URLSearchParams({ resource: 'standings', year: '2026', type: 'world', event })}`, { cache: 'no-store' });
        if (!response.ok) throw new Error(`Cannot load ${event} standings.`);
        const payload = await response.json();
        const positions: ApiPosition[] = Array.isArray(payload) ? payload : payload.data;
        if (!Array.isArray(positions)) throw new Error(`Invalid ${event} standings.`);
        const athletes = positions.map(position => ({ ...mapPosition(position), id: Number(position.ContestantId ?? position.contestant_id ?? position.id) })).filter(a => a.place >= 1 && a.place <= 15).map(a => ({ id: a.id, event: event as FantasyEvent, name: a.name, rank: a.place, cost: (16 - a.place) * 10000 }));
        if (athletes.length !== 15 || new Set(athletes.map(a => a.id)).size !== 15 || new Set(athletes.map(a => a.rank)).size !== 15 || athletes.some(a => !Number.isSafeInteger(a.id) || a.id <= 0)) throw new Error(`Expected 15 ranked qualifiers for ${event}. No prices were saved.`);
        return athletes;
      }))).flat() as FantasyAthlete[];
    } else if (body.action === 'save') {
      const team: FantasyTeam = { id: body.team?.id || randomUUID(), name: String(body.team?.name ?? '').trim(), picks: body.team?.picks };
      validateTeam(team, state.roster);
      if (state.teams.some(t => t.id !== team.id && t.name.toLowerCase() === team.name.toLowerCase())) throw new Error('A team already uses that player name.');
      state.teams = [...state.teams.filter(t => t.id !== team.id), team];
    } else if (body.action === 'lock') {
      if (!state.teams.length) throw new Error('Add at least one team before locking.');
      state.teams.forEach(t => validateTeam(t, state.roster));
      state.locked = true;
    } else throw new Error('Unknown action.');
    const updated = await database(`?id=eq.nfr-2026&revision=eq.${row.revision}`, { method: 'PATCH', body: JSON.stringify({ state, revision: row.revision + 1, updated_at: new Date().toISOString() }) });
    if (!updated.length) return reply({ error: 'Another device saved first. Refresh and try again.' }, 409);
    return reply(updated[0]);
  } catch (e) { return reply({ error: (e as Error).message }, 400); }
}
