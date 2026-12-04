import type { FantasyAthlete } from './fantasy-nfr';
export type QualifierIdentity = { event: string; id: number; standingId?: number; name: string };
export function refreshQualifierNames(roster: FantasyAthlete[], identities: QualifierIdentity[]) {
  const canonical = new Map<string, QualifierIdentity>();
  const legacy = new Map<string, QualifierIdentity>();
  for (const identity of identities) {
    if (!Number.isSafeInteger(identity.id) || identity.id <= 0 || !identity.name || identity.name === 'Unknown Athlete') continue;
    canonical.set(`${identity.event}:${identity.id}`, identity);
    if (Number.isSafeInteger(identity.standingId) && identity.standingId! > 0) legacy.set(`${identity.event}:${identity.standingId}`, identity);
  }
  let changed = 0, matched = 0;
  const updated = roster.map(athlete => {
    const identity = canonical.get(`${athlete.event}:${athlete.contestantId ?? athlete.id}`) ?? legacy.get(`${athlete.event}:${athlete.id}`);
    if (!identity) return athlete;
    matched++;
    if (athlete.name !== identity.name) changed++;
    // Keep the saved pick identity, price and rank intact. Results use the canonical contestant ID.
    return { ...athlete, name: identity.name, contestantId: identity.id };
  });
  return { roster: updated, changed, matched, unmatched: roster.length - matched };
}
