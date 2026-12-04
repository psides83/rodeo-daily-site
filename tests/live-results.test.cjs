const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
function load(file, dependencies = {}) {
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  new Function('require', 'module', 'exports', ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText)(name => dependencies[name], module, module.exports);
  return module.exports;
}
const nfr = load('app/lib/nfr.ts');
const payouts = load('app/lib/nfr-payouts.ts', { './nfr': nfr });
const { fetchRodeoResults } = load('app/lib/rodeo-results.ts', { './nfr': nfr, './nfr-payouts': payouts });
const data = load('app/lib/rodeo-data.ts');
const detail = { RodeoId: nfr.currentNfrRodeoId, Events: { SW: { 1: [{ GoRound: 1, GoRoundLabel: '1', Place: 1, Time: 3.9, Payoff: 30695.76, Contestant: [{ ContestantId: 102086, FirstName: 'Seth', LastName: 'Peterson' }] }] } } };
test('NFR results use the dedicated feed and preserve round payouts', async () => {
  const original = global.fetch;
  global.fetch = async (url, options) => {
    assert.match(String(url), /nfr\.ashx\/results\?id=18296/);
    assert.equal(options.cache, 'no-store');
    return { ok: true, json: async () => ({ error: null, data: { data: detail } }) };
  };
  try {
    const result = await fetchRodeoResults(nfr.currentNfrRodeoId);
    assert.equal(data.mapResultRounds(result, 'SW')[0].rows[0].payoff, '$30,696');
    assert.equal(data.mapTopMoneyEarners(result, 'SW')[0].totalPayoffValue, 30695.76);
  } finally { global.fetch = original; }
});
test('other rodeos retain their general results feed and reject upstream failures', async () => {
  const original = global.fetch;
  global.fetch = async url => {
    assert.match(String(url), /pro_rodeo\.ashx\/results\?rodeoid=123/);
    return { ok: true, json: async () => ({ data: [detail] }) };
  };
  try {
    assert.deepEqual(await fetchRodeoResults(123), { data: [detail] });
    global.fetch = async () => ({ ok: false, status: 503 });
    await assert.rejects(fetchRodeoResults(123), /503/);
  } finally { global.fetch = original; }
});
test('results API disables browser and CDN caching', async () => {
  const { GET } = load('app/api/rodeo/route.ts', {
    'next/server': { NextResponse: { json: (body, options) => ({ body, ...options }) } },
    '../../lib/nfr': nfr,
    '../../lib/rodeo-results': { fetchRodeoResults: async () => ({ data: [detail] }) }
  });
  const response = await GET(new Request('https://example.test/api/rodeo?resource=rodeo-results&rodeoId=18296&live=1'));
  assert.match(response.headers['Cache-Control'], /no-store/);
  assert.equal(response.headers['Vercel-CDN-Cache-Control'], 'no-store');
  assert.equal(response.headers['CDN-Cache-Control'], 'no-store');
  assert.equal(response.body.data[0], detail);
});
test('results poll, recover on focus, avoid overlaps, and stop on unmount', async () => {
  const oldWindow = global.window, oldDocument = global.document;
  const listeners = new Map(); let tick, cleanup, calls = 0, resolve;
  const pending = () => new Promise(r => { resolve = r; });
  const effects = [];
  const states = [];
  const browser = {
    setInterval: (fn, delay) => { assert.equal(delay, 10000); tick = fn; return 1; },
    clearInterval: id => { assert.equal(id, 1); tick = null; },
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: name => listeners.delete(name)
  };
  global.window = browser;
  global.document = { ...browser, visibilityState: 'visible' };
  const { ResultsRodeoClient } = load('app/results/[rodeoId]/results-rodeo-client.tsx', {
    'react/jsx-runtime': { jsx: () => null },
    react: { useEffect: fn => effects.push(fn), useState: initial => [typeof initial === 'function' ? initial() : initial, value => states.push(value)] },
    '../../components/internal-navigation': { useHasInternalBack: () => false },
    'next/navigation': { useRouter: () => ({}), useSearchParams: () => new URLSearchParams() },
    '../../components/rodeo-views': {},
    '../../lib/rodeo-data': { ...data, fetchJson: async (url, options) => { calls++; assert.equal(options.cache, 'no-store'); assert.match(url, /live=1/); return pending(); } }
  });
  try {
    ResultsRodeoClient({ rodeoId: 18296, initialRodeo: {}, initialEvent: 'Steer Wrestling', initialResultsLoaded: false, initialTopMoneyEarners: [] });
    cleanup = effects[0]();
    assert.equal(calls, 1);
    await tick(); assert.equal(calls, 1);
    resolve({ data: [detail] }); await new Promise(setImmediate);
    const refresh = tick(); assert.equal(calls, 2);
    resolve({ data: [detail] }); await refresh;
    global.document.visibilityState = 'hidden'; await tick(); assert.equal(calls, 2);
    global.document.visibilityState = 'visible'; const focused = listeners.get('focus')(); assert.equal(calls, 3);
    resolve({ data: [detail] }); await focused;
    assert.equal(states.filter(v => v === 'loading').length, 1);
    cleanup(); assert.equal(tick, null); assert.equal(listeners.size, 0);
  } finally { global.window = oldWindow; global.document = oldDocument; }
});
