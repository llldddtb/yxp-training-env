'use strict';
// 同局同牌逐轮累计，仅核对下一轮本人实际上报的余量。轮末余量值从不回填。
// 前五个账本逐步加入有操作证据的影响，最后一本仅作旧版等量丹药对照。
const fs=require('node:fs'),assert=require('node:assert/strict');
const {create,bundle,pathGifts}=require('../src/env/自对局规则.js');
const {special}=require('../src/env/ji_pool.js');
const {batch,actions,activeDraws,jobChanges,uniformPool}=require('../src/env/抽换事件.js');
const {pool,normal}=create(1,0,{},true),cards=bundle.cards;
const base=i=>cards[i]?.base??i;
const names=['仅普通抽换','加道韵','加突破抽牌','加主动抽牌','加牌池操作','旧版等量丹药对照'];
function confirmed(a,plan){
  const effects=plan.filter(e=>e.kind&&!e.active).concat(activeDraws(a));
  const incoming=(a.received||[]).flatMap(([k,ids])=>ids.filter(i=>pool.has(i)).map(i=>({k,i})));
  // 同轮选定的道韵牌到达境界后直接获得，不消耗普通牌堆。
  const dao=a.dao4,unlock=cards[dao]?.realm;
  if(dao&&dao!==27&&(a.r===4&&unlock<=a.level||a.tier<unlock&&unlock<=a.level)){
    const j=incoming.findIndex(x=>x.i===dao);
    if(j>=0)incoming.splice(j,1);
  }
  // 道途授予指定牌。比如锻骨和炼体传承可以在同一个快照里到手。
  if(a.level>a.tier){
    for(const id of a.prevSchools)for(const card of pathGifts(id,a.level)){
      const j=incoming.findIndex(x=>x.i===card);
      if(j>=0)incoming.splice(j,1);
    }
  }
  const result=[];
  for(const e of effects.sort((x,y)=>Number(!!y.forced)-Number(!!x.forced))){
    let matches=incoming.filter(({i,k})=>(e.k==null||e.k===k)&&
      (e.kind==='any'||normal.has(i)===(e.kind==='sect'))&&(e.active||!e.forced||e.forced(cards[i])));
    // 同轮还有其他来源时，仅在优先抽取的牌可唯一识别时用于对账，不用于模拟选牌或推断时点。
    if(matches.length>e.n&&e.active&&e.forced)
      matches=matches.filter(({i})=>cards[i].realm>=4&&e.forced(cards[i]));
    if(matches.length!==e.n)continue;
    for(const x of matches){
      incoming.splice(incoming.indexOf(x),1);
      result.push({...x,name:e.name,from:e.active?3:e.name==='自在随心'?1:2});
    }
  }
  return result;
}
function audit(games,extended=false){
  const checks=Object.fromEntries(names.map(name=>[name,{n:0,hit:0,修好:0,退化:0}]));
  const events={},unresolved=[],guides={},seen=new Set();
  const inc=(obj,k,n=1)=>obj[k]=(obj[k]||0)+n;
  for(const g of games){
    const books=names.map((_,j)=>new Map(j===5?uniformPool:pool));
    let last=0;
    for(const a of g.rows){
      const deal=batch(a,extended);
      if(++last!==a.r||!deal.standard)break;
      const take=(i,n,from=0)=>{
        if(!pool.has(i))return;
        for(const b of books.slice(from))b.set(i,Math.max(0,b.get(i)-n));
      };
      for(const i of deal.auto)take(i,1);
      for(const [key,n] of Object.entries(a.pool)){
        const i=+key;
        if(!pool.has(i))continue;
        let prev=null;
        for(const [j,b] of books.entries()){
          const ok=b.get(i)===n,z=checks[names[j]];
          z.n++;z.hit+=+ok;
          if(j){z.修好+=+(!prev&&ok);z.退化+=+(prev&&!ok);}
          if(j===4&&!ok){
            const k=g.key+'/'+i+'/'+(b.get(i)-n);
            if(!seen.has(k)){
              seen.add(k);
              unresolved.push({桌:g.key,轮:a.r,牌:cards[i].name,推算:b.get(i),实报:n});
            }
          }
          if(j===5&&pool.get(i)!==uniformPool.get(i)){
            const u=guides[cards[i].name]??={初始:pool.get(i),旧版初始:uniformPool.get(i),n:0,当前相符:0,旧版相符:0};
            u.n++;u.当前相符+=+prev;u.旧版相符+=+ok;
          }
          prev=ok;
        }
      }
      const rolls=extended?a.rolls.map((pair,k)=>pair||a.recovered?.[k]||null):a.rolls;
      if(!rolls.every(Boolean))break;
      const plan=actions(a),received=confirmed(a,plan);
      for(let k=0;k<=rolls.length;k++){
        for(const e of plan)if(e.k===k&&!e.kind){
          if(e.jobFrom){
            for(let j=4;j<books.length;j++)for(const [i,n] of jobChanges(e,j===5))
              books[j].set(i,(e.replaceJob?0:books[j].get(i))+n);
            inc(events,e.name);
          }
          if(e.seal)take(e.seal,Infinity,4);
          if(e.add&&pool.has(e.add))take(e.add,-e.n,4);
          if(e.seal||pool.has(e.add))inc(events,e.name);
        }
        for(const e of received)if(e.k===k){take(e.i,1,e.from);inc(events,e.name);}
        if(k===rolls.length)break;
        const [id,j]=rolls[k],i=base(id);
        if(special.has(i))continue;
        take(i,normal.has(i)?3:2);take(j,1);
      }
    }
  }
  return {核对:checks,额外事件:events,丹药明细:guides,未解释差额:unresolved};
}
module.exports={audit,confirmed};
if(require.main===module){
  const [input,comparison,output]=process.argv.slice(2);
  const {scope,cross}=JSON.parse(fs.readFileSync(comparison));
  assert(['strict','extended'].includes(scope));
  const result=audit(JSON.parse(fs.readFileSync(input)).games,scope==='extended');
  const prior=cross.连续余量;
  for(const k of ['n','hit'])assert.equal(result.核对.仅普通抽换[k],prior[k]);
  fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({scope,核对:result.核对,未解释类型:result.未解释差额.length}));
}
