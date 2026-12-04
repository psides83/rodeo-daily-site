const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
function load(file, dependencies = {}) {
  const module = { exports: {} };
  new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(name => dependencies[name], module, module.exports);
  return module.exports;
}
const nfr = load('app/lib/nfr.ts');
test('NFR requests change upstream cache keys and preserve feed parameters', () => {
  const oldNow = Date.now;
  try {
    Date.now = () => 100; const first = nfr.nfrFeedUrl('results');
    Date.now = () => 200; const next = nfr.nfrFeedUrl('results');
    assert.notEqual(first.href, next.href); assert.equal(next.searchParams.get('_fresh'), '200');
    assert.equal(next.searchParams.get('id'), String(nfr.currentNfrRodeoId));
    assert.equal(nfr.nfrFeedUrl('standings', 'TRHD').searchParams.get('event'), 'TR');
  } finally { Date.now = oldNow; }
});
test('all NFR API feeds prevent browser and CDN caching on success and failure', async () => {
  const original = global.fetch;
  const api = load('app/api/rodeo/route.ts', { 'next/server': { NextResponse: { json: (body, options) => ({ body, ...options }) } }, '../../lib/nfr': nfr });
  try {
    for (const resource of ['nfr-results', 'nfr-standings', 'nfr-projections']) {
      for (const ok of [true, false]) {
        global.fetch = async (url, options) => { assert.equal(options.cache, 'no-store'); assert(new URL(url).searchParams.has('_fresh')); return { ok, status: 503, json: async () => ({ data: {} }) }; };
        const response = await api.GET(new Request(`https://example.test/api/rodeo?resource=${resource}`));
        assert.match(response.headers['Cache-Control'], /no-store/);
        assert.equal(response.headers['CDN-Cache-Control'], 'no-store');
        assert.equal(response.headers['Vercel-CDN-Cache-Control'], 'no-store');
      }
    }
    global.fetch = async () => { throw new Error('Offline'); };
    assert.equal((await api.GET(new Request('https://example.test/api/rodeo?resource=nfr-results'))).headers['CDN-Cache-Control'], 'no-store');
  } finally { global.fetch = original; }
});
test('live refresh polls every 10s, resumes immediately, avoids overlaps and cancels on timeout/unmount', async () => {
  const saved = Object.fromEntries(['window','document','navigator','setInterval','clearInterval','setTimeout','clearTimeout'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis,key)]));
  const listeners = new Map(); let tick, timeout, effect, cleanup, calls = 0, resolve, signal;
  const flush = () => new Promise(setImmediate);
  const browser = { addEventListener: (key,fn) => listeners.set(key,fn), removeEventListener:key=>listeners.delete(key) };
  try {
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}});
    global.document = { ...browser, visibilityState:'visible' }; global.window = browser;
    global.setInterval = (fn,delay) => { assert.equal(delay,10000); tick=fn; return 1; };
    global.clearInterval = () => {tick=null;};
    global.setTimeout = (fn,delay) => {assert.equal(delay,12000); timeout=fn; return 2;};
    global.clearTimeout = () => {timeout=null;};
    const {useLiveRefresh} = load('app/lib/use-live-refresh.ts',{react:{useRef:value=>({current:value}),useCallback:fn=>fn,useEffect:fn=>{effect=fn;}}});
    const refresh=useLiveRefresh(s=>{calls++;signal=s;return new Promise(r=>{resolve=r;s.addEventListener('abort',r);});});
    cleanup=effect(); assert.equal(calls,1); tick(); await refresh(); assert.equal(calls,1);
    resolve();await flush();tick();assert.equal(calls,2);timeout();assert.equal(signal.reason,'timeout');await flush();
    document.visibilityState='hidden';tick();assert.equal(calls,2);
    document.visibilityState='visible';navigator.onLine=false;tick();assert.equal(calls,2);
    navigator.onLine=true;listeners.get('online')();assert.equal(calls,3);resolve();await flush();
    listeners.get('focus')();assert.equal(calls,4);resolve();await flush();
    listeners.get('visibilitychange')();assert.equal(calls,5);cleanup();assert(signal.aborted);await flush();assert.equal(tick,null);assert.equal(listeners.size,0);
  } finally { for (const [key,descriptor] of Object.entries(saved)) {if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];} }
});
