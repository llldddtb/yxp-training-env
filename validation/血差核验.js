'use strict';
// 同一桌、轮、席严格配对。固定首次试算记分，另外换种子只作误差诊断。
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {read,replay}=require('./八席战斗复核.js');
const {bundle}=require('../src/env/自对局规则.js');
const [data,output,repeat,...paths]=process.argv.slice(2);
const n=Number(repeat);
assert(Number.isSafeInteger(n)&&n>=0&&paths.length>=2);
const result={桌:0,对照:paths,分组:{},未判:{},分歧:{},复跑:{次数:n,标记随机:0,结果变化:0,复现记录:0,未标随机:0,未标却变化:0}};
function inc(o,k,v=1){o[k]=(o[k]||0)+v;}
function tags(a,b,v){
  const keys=new Set(['全部',a.paired?'真人':'镜像',v.random?'标记随机':'未标随机',v.conditional?'条件分支':'无条件标记']);
  if(v.atLimit)keys.add('上限');
  if(v.forced)keys.add('补先手');
  for(const {start:s} of [a,b]){
    for(const i of s.xianMoStrategies||[])keys.add('百家'+i);
    for(const i of s.talents||[])keys.add('仙命'+i);
    for(const i of s.usedCards||[])if(bundle.cards[i])keys.add('牌/'+bundle.cards[i].name);
    if(s.permanentBuffTempDatas?.[20088])keys.add('剑胚永久加攻');
  }
  return keys;
}
function evaluate(a,v){
  if(!v.sides)return null;
  assert(v.actions>=1&&v.actions<=64&&Number.isFinite(v.diff)&&v.diff>=0);
  const won=v.win===a.result.won;
  assert.equal(v.exact,won&&v.diff===a.result.diff);
  return {won,err:won?Math.abs(v.diff-a.result.diff):v.diff+a.result.diff};
}
function add(z,x,v,old){
  inc(z,'场');
  if(!x){inc(z,'未判');return;}
  inc(z,'可比');inc(z,'胜负',+x.won);inc(z,'精确',+v.exact);
  inc(z,'带方向绝对误差和',x.err);
  inc(z,'同胜负差一以内',+(x.won&&x.err<=1));
  inc(z,'同胜负差五以内',+(x.won&&x.err<=5));
  inc(z,'补先手',Number(!!v.forced));
  if(old.sides){
    inc(z,'修好',+(!old.exact&&v.exact));inc(z,'退化',+(old.exact&&!v.exact));
  }
}
async function main(){
  const streams=paths.map(p=>read(p)),diag=result.复跑;
  for await(const [gid,rounds] of read(data)){
    const maps=[];
    for(const it of streams){
      const {value:[id,rows]}=await it.next();
      assert.equal(id,gid);
      const m=new Map(rows.map(([r,i,v])=>[8*r+i,v]));
      assert.equal(m.size,rows.length);maps.push(m);
    }
    result.桌++;
    let previous=new Map();
    for(const {r,players} of rounds){
      const lookup=new Map(players.map(p=>[p.i,p]));
      for(const a of players){
        if(a.paired&&a.i>a.j)continue;
        const b=lookup.get(a.j),key=8*r+a.i;
        assert(b);
        const values=maps.map(m=>{const v=m.get(key);assert(m.delete(key));return v;});
        const v=values.at(-1),xs=values.map(t=>evaluate(a,t));
        for(const tag of tags(a,b,v)){
          const rows=result.分组[tag]??=paths.map(()=>({}));
          rows.forEach((z,i)=>add(z,xs[i],values[i],values[0]));
        }
        if(!v.sides){inc(result.未判,v.reason||v.skip);continue;}
        if(v.exact)continue;
        inc(result.分歧,v.random?'含随机':v.conditional?'其他条件':'无条件标记');
        if(!n)continue;
        const seed=parseInt(gid.slice(0,7),16)+key;
        // 未标随机也额外试一次，以发现标记遗漏。战斗先后按同一条实录。
        let changed=false,hit=false;
        for(let k=1;k<=(v.random?n:1);k++){
          const x=await replay(r,a,b,(seed+Math.imul(k,0x9e3779b1))>>>0,true,false,previous);
          if(!x.sides){inc(diag,'复跑未决');continue;}
          changed||=v.win!==x.win||v.diff!==x.diff;
          hit||=x.exact;
        }
        if(v.random){diag.标记随机++;diag.结果变化+=+changed;diag.复现记录+=+hit;}
        else{diag.未标随机++;diag.未标却变化+=+changed;}
      }
      previous=lookup;
    }
    assert(maps.every(m=>m.size===0));
  }
  for(const it of streams)assert((await it.next()).done);
  fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
  console.log(result.桌,result.分组.全部.at(-1),result.分歧,result.复跑);
}
main().catch(e=>{console.error(e);process.exitCode=1;});
