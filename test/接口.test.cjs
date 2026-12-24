'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {runTable,card}=require('..');
const {parse}=require('../cli.js');

function complete(table){
  assert.deepEqual(table.players.map(p=>p.rank).sort((a,b)=>a-b),[1,2,3,4,5,6,7,8]);
  assert.equal(table.matches.length,table.round);
  const all=table.matches.flat();
  assert.equal(all.length,table.record.fights);
  assert.equal(all.filter(x=>x.ghost).length,table.record.ghost||0);
  for(const b of all){
    assert(['win','lose'].includes(b.outcome));
    assert(b.actions>=1&&b.actions<=64);
  }
  for(const [r,pairs] of table.matches.entries()){
    const living=table.players.filter(p=>p.turns.length>r).map(p=>p.seat);
    const seats=pairs.flatMap(p=>p.ghost?[p.i]:[p.i,p.j]);
    assert.deepEqual(seats.sort(),living.sort());
  }
}
test('默认示例无需训练权重，同种子得到相同的整桌轨迹',async()=>{
  const a=await runTable({seed:51001});
  const b=await runTable({seed:51001,mode:'normal'});
  complete(a);
  assert.deepEqual(a,b);
  assert(!a.events);
});
test('天梯估计单独启用，名次、镜像和行动数合法',async()=>{
  const t=await runTable({mode:'ladder',seed:51001});
  assert.equal(t.drawMode,'ladder');
  complete(t);
});
test('每席只有自己的完整状态，改动策略入参不会改写对局',async()=>{
  const seen=new Set();
  const t=await runTable({seed:51001,trace:true,makePolicy(seat){
    seen.add(seat);
    return {choose(q){
      assert.equal(q.seat,seat);
      const [id]=q.options;
      q.options.length=0;
      return id;
    },act(q){
      assert.equal(q.seat,seat);
      assert(Array.isArray(q.me.hand));
      for(const p of [q.prev,...q.me.field].filter(Boolean)){
        for(const field of ['hand','rolls','pool','deck','seed'])assert(!Object.hasOwn(p,field));
        if(q.round===1)assert.equal(p.exp,undefined);
      }
      assert(!q.deck&&!q.pool&&!q.seed);
      q.me.hand.length=0;
      q.me.life=0;
    }};
  }});
  assert.equal(seen.size,8);
  const {events,...result}=t;
  assert(events.some(e=>e.view.kind==='prepare'&&e.move.action==='line'));
  assert(events.some(e=>e.view.kind==='fate'));
  assert.deepEqual(result,await runTable({seed:51001}));
});
test('拒绝越过候选、篡改库存和非法动作，异常后恢复随机源',async()=>{
  const previous=Math.random;
  await assert.rejects(runTable({makePolicy:()=>({choose:()=>-1})}),/候选/);
  await assert.rejects(runTable({makePolicy:()=>({act:()=>({action:'roll',id:-1})})}),/不可/);
  await assert.rejects(runTable({makePolicy:()=>({act(q){
    if(q.phase===4)return {action:'line',board:q.me.board.map(()=>10000001),hand:[10000001,10000001,10000001]};
  }})}),/不守恒/);
  assert.equal(Math.random,previous);
});
test('种子、模式与命令行输入有边界检查',async()=>{
  for(const seed of [-1,0.5,2**32])await assert.rejects(runTable({seed}),/种子/);
  await assert.rejects(runTable({mode:'unknown'}),/模式/);
  assert.throws(()=>parse(['--count','0']),/桌数/);
  assert.throws(()=>parse(['--mode','other']),/模式/);
  assert.throws(()=>parse(['--seed','4294967295','--count','2']),/种子/);
  assert.throws(()=>parse(['--out']),/缺少/);
  assert.equal(parse(['--seed','0','--mode','ladder']).seed,0);
});
test('同进程拒绝重入，读卡表返回独立副本',async()=>{
  const first=runTable({seed:51001});
  await assert.rejects(runTable(),/依次等待/);
  complete(await first);
  const c=card(10000001);
  const label=c.name;
  c.name='';
  assert.equal(card(10000001).name,label);
  assert.equal(card(-1).name,'走火入魔');
  assert.equal(card(-1).playable,false);
  assert.equal(card(Number.MAX_SAFE_INTEGER),null);
  assert.equal(card('constructor'),null);
});
