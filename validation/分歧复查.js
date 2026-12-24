'use strict';
// 不随新标记挑样本。同一份输入的第一次复算计分，多种子仅用于判断未标随机是否稳定。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {read,replay}=require('./八席战斗复核.js');
const {bundle}=require('../src/env/自对局规则.js');
const [dir,times='8',inputs=dir]=process.argv.slice(2),n=Number(times);
assert(Number.isSafeInteger(n)&&n>0);
const key=(g,r,i)=>g+'/'+r+'/'+i;
async function check(part){
  const file=s=>path.join(dir,part+'-'+s);
  const delta=new Map();
  for await(const [g,r,i,...t] of read(file('差额.jsonl.gz')))delta.set(key(g,r,i),t);
  const report={额外种子:n,原分歧:0,原分歧修好:0,退化:0,复跑场数:0,额外试算:0,血差或胜负变化:0,行动数变化:0,换种子才吻合:0,
    仍错胜负:0,仍错含条件:0,仍错差一至二点:0,仍错打满:0,全部共现:{}};
  for await(const [gid,r,a,b,prev,old]of read(path.join(inputs,part+'-复跑输入.jsonl.gz'))){
    const k=key(gid,r,a.i),d=delta.get(k);
    assert(d||old.exact);
    if(d){assert.equal(d[2],old.exact);delta.delete(k);}
    const exact=d?d[3]:true;
    const tags=new Set();
    for(const p of [a,b]){
      for(const i of p.start.usedCards||[])if(i)tags.add(bundle.cards[i]?.name||'牌号'+i);
      for(const i of p.start.talents||[])tags.add('仙命'+i);
      for(const i of p.start.xianMoStrategies||[])tags.add('百家'+i);
    }
    function add(dst,name){
      const z=dst[name]??={场:0,原精确:0,现精确:0,修好:0,退化:0,仍错:0};
      z.场++;z.原精确+=+old.exact;z.现精确+=+exact;
      z.修好+=+(!old.exact&&exact);z.退化+=+(old.exact&&!exact);z.仍错+=+!exact;
    }
    for(const t of tags)add(report.全部共现,t);
    if(!d)continue;
    report.原分歧+=+!old.exact;report.原分歧修好+=+(!old.exact&&exact);report.退化+=+old.exact;
    const initial=parseInt(gid.slice(0,7),16)+8*r+a.i,previous=new Map(prev.map(p=>[p.i,p]));
    const run=async seed=>replay(r,a,b,seed,true,false,previous);
    const v=await run(initial);
    assert(v.sides);assert.equal(v.exact,exact);
    assert.equal(v.diff*(v.win?1:-1)-a.result.diff*(a.result.won?1:-1),d[1]);
    if(!exact){
      report.仍错胜负+=+(v.win!==a.result.won);
      report.仍错含条件+=+!!v.conditional;
      report.仍错差一至二点+=+(v.win===a.result.won&&Math.abs(d[1])<=2);
      report.仍错打满+=+!!v.atLimit;
    }
    let diff=false,action=false,hit=false;
    for(let i=1;i<=n;i++){
      const u=await run((initial+Math.imul(i,0x9e3779b1))>>>0);
      assert(u.sides);diff||=u.win!==v.win||u.diff!==v.diff;
      action||=u.actions!==v.actions;hit||=u.exact;
    }
    report.复跑场数++;report.额外试算+=n;report.血差或胜负变化+=+diff;
    report.行动数变化+=+action;report.换种子才吻合+=+(!exact&&hit);
  }
  assert.equal(delta.size,0);
  fs.writeFileSync(file('未标随机复查.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  const {全部共现,...brief}=report;console.log(part,brief);
}
(async()=>{for(const part of ['主样本','互战'])await check(part);})().catch(e=>{console.error(e);process.exitCode=1;});
