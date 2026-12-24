'use strict';
// 用实际已发生的操作还原每次抽取前的牌量。不使用当前换入、当前批次牌名或下一轮余量来选牌。
// 假设本次抽取前剩余顺序可交换。上一换从前删除造成的后续位置偏差仍是近似。
const fs=require('node:fs'),assert=require('node:assert/strict');
const {create,bundle,rand}=require('../src/env/自对局规则.js');
const {batch,actions,jobChanges}=require('../src/env/抽换事件.js');
const {confirmed}=require('./抽换余量复核.js');
const {distribution,special}=require('../src/env/ji_pool.js');
const deck=require('../src/env/演练牌堆.js');
const {pool,normal}=create(1,0,{},true),cards=bundle.cards;
const base=i=>cards[i]?.base??i;
function check(games,prior){
  const {scope,repeats,groups}=prior,extended=scope==='extended';
  assert(['current','ladder'].includes(prior.trial));
  const stats={},stages={},extra=new Set(),ladderEstimate=prior.trial==='ladder';
  function score(kind,tier,version,real,expected){
    for(const k of [kind+'/境界'+tier,kind+'/版本'+version+'/境界'+tier]){
      const x=stages[k]??={张数:0,实测:0,按前序余量:0};
      x.张数+=real.length;x.实测+=real.filter(i=>cards[i].realm===tier).length;
      x.按前序余量+=expected;
    }
    if(tier===5)stats[kind]=stages[kind+'/境界5'];
  }
  let missing=0;
  for(const game of games){
    const version=Number(game.version.slice(-2));
    const added=new Map(pool),stock=new Map(pool);
    const take=(i,n,draw=false)=>{
      if(draw&&!(stock.get(i)>0))missing++;
      if(stock.has(i))stock.set(i,Math.max(0,stock.get(i)-n));
    };
    extra.clear();
    let last=0;
    for(const a of game.rows){
      const {auto,kinds,standard}=batch(a,extended);
      if(a.r!==++last||!standard)break;
      if(auto.length){
        // 预测整批后才把已发的牌扣掉，保留同批内真实的无放回顺序与重抽。
        let n=0,hit=0;
        for(let j=0;j<repeats;j++){
          const random=rand(parseInt(game.key.slice(0,7),16),j,a.r,89);
          const p={round:a.r,me:{tier:a.tier},ladderEstimate,pool:new Map(stock),deck:deck.init(added),normal,extraPool:[...extra]};
          const ids=kinds.map(kind=>deck.deal(p,kind,random,cards));
          assert(ids.every(Boolean));
          if(ids.every(i=>pool.has(i))){n++;hit+=ids.filter(i=>cards[i].realm===a.tier).length;}
        }
        assert(n>0);score('发牌',a.tier,version,auto,hit/n);
      }
      for(const i of auto)take(i,1,true);
      const rolls=extended?a.rolls.map((pair,k)=>pair||a.recovered?.[k]||null):a.rolls;
      if(!rolls.every(Boolean))break;
      const plan=actions(a),received=confirmed(a,plan);
      const ordinary=!a.schools.some(i=>[25012,16002,2016].includes(i))&&!rolls.some(([i])=>special.has(base(i)));
      for(let k=0;k<=rolls.length;k++){
        for(const e of plan)if(e.k===k&&!e.kind){
          if(e.jobFrom)for(const [i,n] of jobChanges(e,false)){
            for(const b of [stock,added])b.set(i,(e.replaceJob?0:b.get(i))+n);
          }
          if(e.seal)take(e.seal,Infinity);
          if(e.add){
            if(!normal.has(e.add)&&e.sect)extra.add(e.add);
            for(const b of [stock,added])b.set(e.add,(b.get(e.add)||0)+e.n);
          }
        }
        for(const e of received)if(e.k===k)take(e.i,1,true);
        if(k===rolls.length)break;
        const [id,j]=rolls[k],i=base(id);
        if(special.has(i))continue;
        const tier=k<(a.beforePromotion??0)?a.tier:a.level;
        const sect=u=>normal.has(u)||extra.has(u);
        if(ordinary&&pool.has(i)&&pool.has(j)){
          const book={tier,season:true,ladderEstimate,cards:new Map()};
          // 首轮副职尚未加入，不得提前选到副职堆。
          for(const [u,n] of stock)if(a.r>1||sect(u))
            book.cards.set(u,{id:u,n,added:added.get(u),g:sect(u)?0:1,tier:cards[u].realm,removed:0});
          // 使用现有选堆及删牌分布，先剔除比较口径外的牌，再对普通牌概率归一化。
          let mass=0,hit=0;
          for(const [u,p] of distribution(book,i,k?'later':'first'))if(pool.has(u)){
            mass+=p;if(cards[u].realm===tier)hit+=p;
          }
          assert(mass>0);
          score((a.tier===a.level?'同境':'突破轮')+(k?'续换':'首换'),tier,version,[j],hit/mass);
        }
        take(i,sect(i)?3:2);take(j,1,true);
      }
    }
  }
  assert.equal(Object.keys(stats).length,5);
  let error=0,n=0;
  for(const [key,x] of Object.entries(stages)){
    const row=groups[key].本境界;
    assert.equal(x.张数,row.n);assert.equal(x.实测,row.actual);
    x.跨轮模拟=row.expected;
  }
  for(const x of Object.values(stats)){
    error+=Math.abs(x.实测-x.按前序余量);n+=x.张数;
  }
  return {scope,方案:prior.trial,发牌重洗次数:repeats,无库存入手:missing,化神分项:stats,加权绝对误差:error/n,各境界:stages};
}
module.exports={check};
if(require.main===module){
  const [sample,prior,out]=process.argv.slice(2);
  const result=check(JSON.parse(fs.readFileSync(sample)).games,JSON.parse(fs.readFileSync(prior)));
  fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
  console.log(result.scope,result.无库存入手,result.加权绝对误差);
}
