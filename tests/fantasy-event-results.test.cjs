const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const moduleUnderTest = { exports: {} };
new Function('exports','module',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../app/lib/fantasy-event-results.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(moduleUnderTest.exports,moduleUnderTest);
const {fantasyEventResults} = moduleUnderTest.exports;
const row=(id,Place,Payoff=0)=>({Contestant:[{ContestantId:id}],Place,Payoff,Score:80});
test('sorts unpaid places numerically and preserves tied places, independent of payouts',()=>{
 const data={BB:{8:[row(11,11),row(2,2,100),row(9,9),row(3,3,50),row(4,3,50),row(10,10),row(1,1,0),row(99,0)]}};
 const snapshot=JSON.stringify(data);
 assert.deepEqual(fantasyEventResults(data,'BB','8',[]).map(r=>r.Place),[1,2,3,3,9,10,11,0]);
 assert.equal(JSON.stringify(data),snapshot);
});
test('average view includes all fifteen with authoritative ranks and totals, preserving payouts and legacy IDs',()=>{
 const roster=Array.from({length:15},(_,i)=>({event:'BB',id:100+i,contestantId:i+1,name:'Athlete '+i,rank:i+1,cost:10000}));
 const averages=roster.map((a,i)=>({ContestantId:a.contestantId,AveragePlace:15-i,AverageScore:`${500+i}/7`,EventType:'BB'}));
 const data={BB:{Avg:roster.slice(0,10).map((a,i)=>row(a.contestantId,15-i,i===0?123.45:0))}};
 const snapshot=JSON.stringify(data);
 const rows=fantasyEventResults(data,'BB','0',roster,averages);
 assert.equal(rows.length,15);assert.deepEqual(rows.map(r=>r.Place),Array.from({length:15},(_,i)=>i+1));
 assert.equal(rows[0].averageDisplay,'514 pts / 7 rides');assert.equal(rows[0].Payoff,undefined);
 assert.equal(rows.at(-1).Payoff,123.45);assert.equal(JSON.stringify(data),snapshot);
});
test('missing standings retain all saved qualifiers as unranked pending rows without invented payouts',()=>{
 const roster=[{event:'GB',id:1120261,contestantId:93941},{event:'GB',id:1120262,contestantId:74769}];
 const result=fantasyEventResults({GB:{Avg:[row(93941,1)]}},'GB','0',roster);
 assert.equal(result.length,2);assert.equal(result[1].Contestant[0].ContestantId,74769);
 assert.equal(result[1].missingResult,true);assert.equal(result[1].Place,undefined);assert.equal(result[1].Payoff,undefined);
});
test('team roping displays fifteen actual pairs rather than thirty duplicated contestants',()=>{
 const roster=Array.from({length:30},(_,i)=>({id:i+1,event:i%2?'TRHL':'TRHD'}));
 const pairs=Array.from({length:15},(_,i)=>({Contestant:[{ContestantId:i*2+1},{ContestantId:i*2+2}],Place:i+1,Time:5,Payoff:0}));
 const averages=roster.map((a,i)=>({ContestantId:a.id,EventType:a.event,AveragePlace:Math.floor(i/2)+1,AverageScore:'40.5/8'}));
 const result=fantasyEventResults({TR:{8:pairs,Avg:pairs.slice(0,5)}},'TR','0',roster,averages);
 assert.equal(result.length,15);assert(result.every(r=>r.Contestant.length===2));assert.equal(result[0].averageDisplay,'40.5 s / 8 runs');
});
test('overall ranks one row per contestant by posted round plus average earnings in exact cents',()=>{
 const roster=[{event:'BB',id:111,contestantId:1},{event:'BB',id:2},{event:'BB',id:3},{event:'BB',id:4}];
 const data={BB:{1:[row(1,1,100.11),row(2,2,50)],2:[row(1,2,75.22),row(2,1,150)],Avg:[row(1,1,100),row(3,2,200)],Total:[row(1,1,9999)]}};
 const snapshot=JSON.stringify(data);
 const results=fantasyEventResults(data,'BB','all',roster);
 assert.equal(results.length,4);
 assert.deepEqual(results.map(r=>[r.Contestant[0].ContestantId,r.Place,r.Payoff]),[[1,1,275.33],[2,2,200],[3,2,200],[4,4,0]]);
 assert.equal(results[0].roundEarnings,175.33);assert.equal(results[0].averageEarnings,100);
 assert.equal(JSON.stringify(data),snapshot);
});
test('overall credits each team roper once per round and does not duplicate average aliases',()=>{
 const pair={Contestant:[{ContestantId:1},{ContestantId:2}],Payoff:100.25,Place:1};
 const results=fantasyEventResults({TR:{1:[pair],Avg:[pair],average:[pair]}},'TR','all',[{event:'TRHD',id:1},{event:'TRHL',id:2}]);
 assert.equal(results.length,2);assert(results.every(r=>r.Contestant.length===1 && r.Payoff===200.5 && r.Place===1));
});
