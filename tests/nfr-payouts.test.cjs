const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
function load(file, imports = {}) {
  const m = { exports: {} };
  new Function('require','module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(name=>imports[name],m,m.exports);
  return m.exports;
}
const nfr = load('app/lib/nfr.ts');
const payouts = load('app/lib/nfr-payouts.ts', { './nfr': nfr });
const { fantasyEarnings } = load('app/lib/fantasy-nfr.ts');
const identities = [[100747,88.5],[113900,88.25],[113876,87.75],[110689,87.25],[108538,85.25],[96898,84.25],[109350,81]];
const fixture = () => ({ RodeoId:nfr.currentNfrRodeoId, Events:{BR:{1:[...identities.map(([id,score],i)=>({Contestant:[{ContestantId:id}],Place:i+1,Score:score,Payoff:i===5?8770.22:i===6?6212.23:0})),{Contestant:[{ContestantId:93475}],Place:8,Score:0,Payoff:0}],Avg:[{Contestant:[{ContestantId:100747}],Place:1,Score:88.5,Payoff:0}]}} });
test('Round 1 bull-riding missing payouts are corrected consistently for display and scoring',()=>{
  const original=fixture(), snapshot=JSON.stringify(original), result=payouts.correctNfrPayouts(original);
  assert.deepEqual(result.Events.BR[1].slice(0,7).map(a=>a.Payoff),[34350.03,27955.08,22199.62,16444.16,11967.69,8770.22,6212.23]);
  assert.equal(result.Events.BR[1][0].PayoffSourceUrl,payouts.bullRoundOneSource);
  assert.equal(fantasyEarnings(result.Events,'1')['BR:113900'],2795508);
  assert.equal(result.Events.BR[1][7].Payoff,0); assert.equal(result.Events.BR.Avg[0].Payoff,0);
  assert.equal(JSON.stringify(original),snapshot);
});
test('positive API payouts win; other rounds and different rodeos are never inferred',()=>{
  const original=fixture();original.Events.BR[1][0].Payoff=35000.99;original.Events.BR[2]=structuredClone(original.Events.BR[1]);
  const result=payouts.correctNfrPayouts(original);
  assert.equal(result.Events.BR[1][0].Payoff,35000.99);assert.equal(result.Events.BR[1][0].PayoffSource,undefined);
  assert.equal(result.Events.BR[2][1].Payoff,0);
  original.RodeoId=999;assert.equal(payouts.correctNfrPayouts(original),original);
});
test('unexpected identities, scores, duplicates and incomplete fields disable correction',()=>{
  for(const mutate of [r=>r.splice(0,1),r=>r[0].Score=90,r=>r[0].Contestant[0].ContestantId=999,r=>r.push(r[0])]){
    const original=fixture();mutate(original.Events.BR[1]);assert.equal(payouts.correctNfrPayouts(original),original);
  }
});
test('NFR API and general results detail share the same payout correction',async()=>{
  const originalFetch=global.fetch;
  try {
    global.fetch=async()=>({ok:true,json:async()=>({error:null,data:{data:fixture()}})});
    const {GET}=load('app/api/rodeo/route.ts',{'next/server':{NextResponse:{json:(body,options)=>({body,...options})}},'../../lib/nfr':nfr,'../../lib/nfr-payouts':payouts});
    const api=await GET(new Request('https://example.test/api/rodeo?resource=nfr-results'));
    assert.equal(api.body.data.data.Events.BR[1][1].Payoff,27955.08);
    const {fetchRodeoResults}=load('app/lib/rodeo-results.ts',{'./nfr':nfr,'./nfr-payouts':payouts});
    assert.equal((await fetchRodeoResults(nfr.currentNfrRodeoId)).data[0].Events.BR[1][1].Payoff,27955.08);
  } finally {global.fetch=originalFetch;}
});
