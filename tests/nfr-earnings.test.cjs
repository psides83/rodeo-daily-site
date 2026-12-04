const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const mod = { exports: {} };
new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname, '../app/lib/nfr-earnings.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(() => {}, mod, mod.exports);
const { nfrMoneyLeaders } = mod.exports;
const athlete = (id, FirstName = `Athlete ${id}`) => ({ ContestantId: id, FirstName, LastName: 'Rider' });
const row = (payoff, ids, extra = {}) => ({ Payoff: payoff, Contestant: ids.map(id => athlete(id)), ...extra });
test('totals round and average prize money in cents, excludes season/bonus summaries, shares tied ranks', () => {
  const result = nfrMoneyLeaders({ BB: {
    1: [row(100.11, [1]), row(125.25, [2]), row(100, [3])],
    2: [row(25.14, [1])],
    555: [row(10, [3], { GoRoundLabel: 'Avg' })],
    season: [row(999999, [3])], bonus: [row(10000, [3])]
  } });
  assert.deepEqual(result.map(a => [a.id, a.cents, a.place]), [[1,12525,1],[2,12525,1],[3,11000,3]]);
});
test('all-event totals combine contestants across events while event rankings stay scoped', () => {
  const events = { BB: { 1: [row(10, [1])] }, BR: { 1: [row(20, [1]), row(25, [2])] } };
  assert.deepEqual(nfrMoneyLeaders(events).map(a => [a.id,a.cents,a.events]), [[1,3000,['BB','BR']],[2,2500,['BR']]]);
  assert.deepEqual(nfrMoneyLeaders(events, 'BR').map(a => [a.id,a.cents]), [[2,2500],[1,2000]]);
});
test('team payouts count once for each partner, avoiding duplicate team event feeds and repeated identities', () => {
  const team = row(1234.56, [1,2,1]);
  const events = { TR: { 1: [team] }, TRHD: { 1: [row(1234.56,[1])] }, TRHL: { 1: [row(1234.56,[2])] } };
  assert.deepEqual(nfrMoneyLeaders(events, 'TR').map(a => [a.id,a.cents]), [[1,123456],[2,123456]]);
  delete events.TR;
  assert.deepEqual(nfrMoneyLeaders(events, 'TR').map(a => [a.id,a.cents]), [[1,123456],[2,123456]]);
});
test('unposted and invalid payouts do not produce money leaders', () => {
  assert.deepEqual(nfrMoneyLeaders(null), []);
  assert.deepEqual(nfrMoneyLeaders({ GB: { 1: [row(0,[1]),row(-1,[2]),row(NaN,[3]),row(Infinity,[4])] } }), []);
});
