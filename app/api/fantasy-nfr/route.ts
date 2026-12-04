import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { supabasePublicUrl } from '../../lib/supabase-config';
import { emptyLeague, fantasyDeadline, fantasyEvents, validateTeam, type FantasyAthlete, type FantasyEvent, type FantasyLeague, type FantasyTeam } from '../../lib/fantasy-nfr';
import type { ApiPosition } from '../../lib/types';
import { mapPosition } from '../../lib/rodeo-data';
import { refreshQualifierNames, type QualifierIdentity } from '../../lib/fantasy-qualifiers';
import { assertAdminUser } from '../../lib/supabase-news';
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
async function authorize(request: Request) {
  const header = request.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return reply({ error: 'Admin login required.' }, 401);
  try {
    await assertAdminUser(token);
    return null;
  } catch {
    return reply({ error: 'Admin session expired or access denied. Sign in with an existing admin account.' }, 403);
  }
}
function playerToken(request: Request) {
  return request.headers.get('cookie')?.split(';').map(c => c.trim()).find(c => c.startsWith('nfr_player='))?.slice(11) ?? '';
}
const ownerHash = (token: string) => createHash('sha256').update(token).digest('hex');
type PrivateLeague = FantasyLeague & { owners?: Record<string, string> };
function publicRow(row: { state: PrivateLeague; revision: number }, admin: boolean, token: string) {
  const { owners = {}, ...state } = row.state;
  return { state, revision: row.revision, deadline: fantasyDeadline, isAdmin: admin, editableTeamIds: state.teams.filter(t => admin || (token && owners[t.id] === ownerHash(token))).map(t => t.id) };
}
async function isAdmin(request: Request) {
  if (!request.headers.get('authorization')) return false;
  return (await authorize(request)) === null;
}
async function loadPositions(event: string) {
  const url = event === 'GB'
    ? new URL('https://rodeo-data-api.psides83.workers.dev/v1/wpra/standings')
    : new URL('https://d1kfpvgfupbmyo.cloudfront.net/services/pro_rodeo.ashx/standings');
  url.searchParams.set(event === 'GB' ? 'season_year' : 'year', '2026');
  url.searchParams.set('event', event); url.searchParams.set('type', 'world');
  if (event === 'GB') url.searchParams.set('refresh', String(Date.now()));
  else url.searchParams.set('id', '');
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Cannot load ${event} standings. No names were changed.`);
  const payload = await response.json();
  const positions: ApiPosition[] = Array.isArray(payload) ? payload : payload.data;
  if (!Array.isArray(positions)) throw new Error(`Invalid ${event} standings.`);
  return positions.map(position => ({ ...mapPosition(position), id: Number(position.ContestantId ?? position.contestant_id ?? position.id), standingId: Number(position.StandingId ?? position.standing_id ?? position.id) }));
}
export async function GET(request: Request) {
  try {
    const rows = await database('?id=eq.nfr-2026&select=*');
    if (!rows.length) throw new Error('Initialize the league with supabase/fantasy-nfr-schema.sql.');
    return reply(publicRow(rows[0], await isAdmin(request), playerToken(request)));
  } catch (e) { return reply({ error: (e as Error).message }, 503); }
}
export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) return reply({ error: 'Invalid request origin.' }, 403);
  try {
    if (Number(request.headers.get('content-length')) > 20000) return reply({ error: 'Request too large.' }, 413);
    const body = await request.json();
    const admin = await isAdmin(request);
    if (body.action !== 'save' && !admin) return reply({ error: 'Admin login required for league management.' }, 403);
    const existingToken = playerToken(request);
    const token = existingToken || randomBytes(32).toString('hex');
    const rows = await database('?id=eq.nfr-2026&select=*');
    const row = rows[0];
    if (!row) throw new Error('Initialize the fantasy database schema first.');
    if (body.revision !== row.revision) return reply({ error: 'The league changed on another device. Refresh before saving.' }, 409);
    let nameRefresh: { changed: number; matched: number; unmatched: number } | undefined;
    const state: PrivateLeague = row.state ?? emptyLeague;
    if (body.action !== 'refresh-names' && (state.locked || Date.now() >= Date.parse(fantasyDeadline))) return reply({ error: 'Teams are locked for the 2026 NFR.' }, 423);
    if (body.action === 'roster') {
      if (state.roster.length) throw new Error('Contestant prices have already been frozen.');
      state.roster = (await Promise.all(Object.keys(fantasyEvents).map(async event => {
        const positions = await loadPositions(event);
        const athletes = positions.filter(a => a.place >= 1 && a.place <= 15).map(a => ({ id: a.id, event: event as FantasyEvent, name: a.name, rank: a.place, cost: (16 - a.place) * 10000 }));
        if (athletes.length !== 15 || new Set(athletes.map(a => a.id)).size !== 15 || new Set(athletes.map(a => a.rank)).size !== 15 || athletes.some(a => !Number.isSafeInteger(a.id) || a.id <= 0)) throw new Error(`Expected 15 ranked qualifiers for ${event}. No prices were saved.`);
        return athletes;
      }))).flat() as FantasyAthlete[];
    } else if (body.action === 'refresh-names') {
      if (!state.roster.length) throw new Error('Load qualifiers first.');
      const identities: QualifierIdentity[] = (await Promise.all(Object.keys(fantasyEvents).map(async event => (await loadPositions(event)).map(athlete => ({ ...athlete, event }))))).flat();
      const refreshed = refreshQualifierNames(state.roster, identities);
      if (!refreshed.matched) throw new Error('No saved qualifier IDs matched the feed. No names or picks were changed.');
      state.roster = refreshed.roster;
      nameRefresh = { changed: refreshed.changed, matched: refreshed.matched, unmatched: refreshed.unmatched };
    } else if (body.action === 'save') {
      const current = state.teams.find(t => t.id === body.team?.id);
      if (body.team?.id && !current) throw new Error('Team not found.');
      if (current && !admin && (!existingToken || state.owners?.[current.id] !== ownerHash(existingToken))) return reply({ error: 'You can only edit teams created in this browser.' }, 403);
      const team: FantasyTeam = { id: body.team?.id || randomUUID(), name: String(body.team?.name ?? '').trim(), picks: Object.fromEntries(Object.keys(fantasyEvents).map(event => [event, body.team?.picks?.[event]])) as FantasyTeam['picks'] };
      validateTeam(team, state.roster);
      if (state.teams.some(t => t.id !== team.id && t.name.toLowerCase() === team.name.toLowerCase())) throw new Error('A team already uses that player name.');
      state.teams = [...state.teams.filter(t => t.id !== team.id), team];
      if (!current) state.owners = { ...state.owners, [team.id]: ownerHash(token) };
    } else if (body.action === 'lock') {
      if (!state.teams.length) throw new Error('Add at least one team before locking.');
      state.teams.forEach(t => validateTeam(t, state.roster));
      state.locked = true;
    } else throw new Error('Unknown action.');
    const updated = await database(`?id=eq.nfr-2026&revision=eq.${row.revision}`, { method: 'PATCH', body: JSON.stringify({ state, revision: row.revision + 1, updated_at: new Date().toISOString() }) });
    if (!updated.length) return reply({ error: 'Another device saved first. Refresh and try again.' }, 409);
    const response = reply({ ...publicRow(updated[0], admin, token), nameRefresh });
    if (!existingToken && body.action === 'save') response.cookies.set('nfr_player', token, { httpOnly: true, secure: new URL(request.url).protocol === 'https:', sameSite: 'lax', path: '/api/fantasy-nfr', maxAge: 31536000 });
    return response;
  } catch (e) { return reply({ error: (e as Error).message }, 400); }
}
