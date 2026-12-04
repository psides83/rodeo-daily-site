const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
function load(file, dependencies = {}) {
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  new Function('require', 'module', 'exports', ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(name => dependencies[name], module, module.exports);
  return module.exports;
}
const fantasy = load('app/lib/fantasy-nfr.ts');
const { refreshQualifierNames } = load('app/lib/fantasy-qualifiers.ts');
const { scoreTeam, buildLeaderboard } = load('app/lib/fantasy-leaderboard.ts', { './fantasy-nfr': fantasy });
const original = { id: 1120261, event: 'GB', name: 'Hayle CA', cost: 150000, rank: 1 };
const identities = [{ id: 93941, standingId: 1120261, event: 'GB', name: 'Hayle Gibson-Stillwell' }];
test('refresh matches legacy standings IDs and preserves original pick identity, rank and price', () => {
  const result = refreshQualifierNames([original], identities);
  assert.deepEqual(result.roster, [{ ...original, name: 'Hayle Gibson-Stillwell', contestantId: 93941 }]);
  assert.equal(result.changed, 1); assert.equal(result.unmatched, 0);
  assert.equal(original.name, 'Hayle CA');
});
test('canonical IDs match, but rank and different-event IDs cannot replace a contestant', () => {
  const unmatched = { ...original, id: 999, rank: 1 };
  const wrongEvent = { ...original, event: 'BB' };
  const result = refreshQualifierNames([{ ...original, id: 93941 }, unmatched, wrongEvent], identities);
  assert.equal(result.matched, 1); assert.equal(result.unmatched, 2);
  assert.deepEqual(result.roster.slice(1), [unmatched, wrongEvent]);
});
test('a repeated refresh is idempotent and invalid names leave saved contestants intact', () => {
  const first = refreshQualifierNames([original], identities);
  const next = refreshQualifierNames(first.roster, identities);
  assert.equal(next.changed, 0); assert.deepEqual(next.roster, first.roster);
  assert.deepEqual(refreshQualifierNames([original], [{ ...identities[0], name: 'Unknown Athlete' }]).roster, [original]);
});
test('legacy saved picks earn canonical NFR payouts without changing a team', () => {
  const roster = refreshQualifierNames([original], identities).roster;
  const team = { id: 'existing', name: 'Existing player', picks: { GB: 1120261 } };
  const snapshot = JSON.stringify(team);
  const events = { GB: { 1: [{ Payoff: 35000.25, Contestant: [{ ContestantId: 93941 }] }] } };
  assert.equal(scoreTeam(team, fantasy.fantasyEarnings(events, 'all'), roster), 3500025);
  assert.equal(buildLeaderboard([team], events, 'all', roster)[0].cents, 3500025);
  assert.equal(JSON.stringify(team), snapshot);
});
