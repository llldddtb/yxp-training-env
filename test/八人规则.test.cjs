'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {pairing,sampleBranch}=require('../src/env/自对弈.js');
const {matrix}=require('../src/battle/ji_duel.js');
const {rng}=require('../src/env/core.js');
const {damage,settle,historyOf,actions,exitExp,eliminate}=require('../src/env/八人规则.js');
const ids=[0,1,2,3,4,5,6,7];
const raw=(destiny,kindness=0)=>({destiny,kindness});
const player=(...talents)=>({talents,schools:[],exp:77,board:[]});
const friend={...player(),schools:[{id:2011}]};

test('开局七轮覆盖二十八对；每名玩家都不会重复碰到同一人',()=>{
  for(let seed=1;seed<=256;seed++){
    const opponents=ids.map(()=>new Set());
    for(let r=1;r<=7;r++){
      for(const {i,j,ghost} of pairing(ids,seed,r)){
        assert(!ghost&&i!==j);
        opponents[i].add(j);opponents[j].add(i);
      }
    }
    assert(opponents.every(o=>o.size===7));
  }
});
test('减员后每人仅结算一场，镜像源必须另有对局，三人以上不连续真人重赛',()=>{
  for(let seed=1;seed<=35;seed++){
    let recent=[];
    for(let r=6;r<=25;r++){
      const alive=ids.slice(Math.min(6,Math.floor((r-6)/3)));
      const pairs=pairing(alive,seed,r,recent);
      assert.deepEqual(pairs,pairing(alive,seed,r,recent));
      const real=pairs.filter(x=>!x.ghost).flatMap(x=>[x.i,x.j]);
      const ghosts=pairs.filter(x=>x.ghost);
      assert.equal(ghosts.length,alive.length%2);
      assert(ghosts.every(x=>real.includes(x.j)&&!real.includes(x.i)));
      assert.deepEqual([...real,...ghosts.map(x=>x.i)].sort(),alive);
      if(alive.length>=3)for(const {i,j,ghost} of pairs)
        if(!ghost)assert.notEqual(historyOf(recent).real[i*8+j],1);
      recent=[...recent.slice(-1),pairs];
    }
  }
});
test('镜像挑战不写入源玩家的真人交手记录',()=>{
  const h=historyOf([[{i:1,j:2,ghost:false},{i:3,j:2,ghost:true}]]);
  assert.equal(h.real[19],0);assert.equal(h.real[26],0);
  assert.equal(h.real[17],1);assert.equal(h.copy[26],1);assert.equal(h.copy[19],0);
});
test('仅有上一轮对手列表的旧调用仍能使用，四强避开上一轮互战',()=>{
  const pairs=pairing([0,1,2,3],38,14,[1,0,3,2,-1,-1,-1,-1]);
  assert.equal(pairs.length,2);assert(pairs.every(x=>Math.abs(x.i-x.j)>0&&x.i<2&&x.j>=2));
});
test('命元基础分段的端点、第九至十轮切换和大血差上限',()=>{
  assert.deepEqual([0,1,5,6,20,21,30,31,800].map(d=>damage(9,d)),[9,10,10,11,13,14,14,15,19]);
  assert.equal(damage(10,20),15);assert.equal(damage(10,701),22);
  assert.throws(()=>damage(1,-2));assert.throws(()=>damage(0,1));
});
test('战中命元与败方伤害分开，慈念和广结先减，再判猫魂奇偶与龙鳞',()=>{
  assert.equal(settle(player(45),friend,10,false,20,raw(12,4)).loss,5);
  assert.equal(settle(player(45),player(),10,false,20,raw(12,4)).loss,11);
  assert.equal(settle(player(27),player(),18,false,200,raw(9)).loss,20);
  assert.equal(settle(player(),friend,1,false,0,raw(4,8)).loss,1);
  const z=settle(friend,player(),15,true,120,raw(16));
  assert.equal(z.life,16);assert.equal(z.rolls,1);assert.equal(z.loss,0);
});
test('四种保命只触发一次；剩一命元时可免扣；致命时不能重复减免',()=>{
  for(const id of [7,65,83,154]){
    const me=player(id),used=new Set();
    const a=settle(me,player(),10,false,20,raw(15),used);
    assert.deepEqual([a.life,a.trigger,a.loss],[1,id,14]);
    assert.equal(used.size,0);
    assert.equal(settle(me,player(),10,false,20,raw(1),used).loss,0);
    used.add(a.trigger);
    assert.equal(settle(me,player(),10,false,20,raw(1),used).life,-14);
  }
});
test('绛纱守护只在实际伤害达到十五时消耗',()=>{
  const p=player(105);
  assert.equal(settle(p,friend,10,false,20,raw(18)).trigger,0);
  assert.equal(settle(p,player(),10,false,20,raw(18)).loss,0);
  assert.equal(settle(p,player(),10,false,20,raw(18),new Set([105])).loss,15);
});
test('同轮先看战斗行动数、再看结算修为。零命元出局，不能按负值深浅排名',()=>{
  const f=eliminate([{i:1,life:0,actions:actions(6,true),exp:110},
    {i:0,life:-31,actions:actions(6,false),exp:70},
    {i:3,life:-1,actions:12,exp:69},{i:2,life:1}],rng(12));
  assert.deepEqual(f.alive,[2]);
  assert.deepEqual(f.ranks.map(x=>[x.i,x.rank]),[[1,4],[3,3],[0,2],[2,1]]);
  assert.equal(exitExp({...player(30072),board:[9020015,350]},false,{exp:78,animalCost:1}),76);
});
test('同动同修保留名次区间，随机决胜可复现，不读取名次标签',()=>{
  const x=ids.slice(0,4).map(i=>({i,life:i<2?-1:10,actions:11,exp:70}));
  const a=eliminate(x,rng(31));assert.deepEqual(a,eliminate(x,rng(31)));
  assert.deepEqual(a.ranks.map(r=>[r.low,r.high]),[[3,4],[3,4]]);
  assert.deepEqual(a.alive,[2,3]);
  assert.throws(()=>eliminate([{i:0,life:0}],rng(10)));
  assert.throws(()=>eliminate([...x,x[0]],rng(10)));
});
test('随机裁判按分支权重抽取，不能把零权重分支当作等概率',()=>{
  const cell={branches:[[],[],[]],branchWeights:[0,.25,.75]};
  assert.equal(sampleBranch(cell,()=>0),1);assert.equal(sampleBranch(cell,()=>.25),2);
  assert.throws(()=>sampleBranch({...cell,branchWeights:[0]}));
});
test('真实引擎能区分两侧战中命元、实际发动的减伤，常规请求无附加字段',async()=>{
  const p={hero:4000004,job:1,tier:3,exp:36,hp:52,body:15,cap:30,life:41,
    board:[433,10000001,10000001],hand:[],talents:[183],schools:[]};
  const q={r:7,me:p,opp:{...p,exp:35,life:12,board:[5000006,10000001,10000001]}};
  const plain=(await matrix(q)).values[0][0];
  const cell=(await matrix({...q,tableSettlement:true})).values[0][0];
  assert(!cell.error,cell.error);assert(!plain.settlements);
  assert.deepEqual(plain.branches,cell.branches);
  const [left,right]=cell.settlements[0].sides;
  assert.equal(left.destiny,43);assert.equal(right.destiny,12);
  assert.equal(left.kindness,4);assert.equal(right.kindness,4);
  assert.equal(q.me.life,41);
  const animal=await matrix({...q,tableSettlement:true,me:{...p,board:[10434,10000001,10000001]}});
  const state=animal.values[0][0].settlements[0].sides[0];
  assert.equal(state.animalCost,2);
  assert.equal(exitExp(p,false,state),34);
  const pre=(await matrix({...q,tableSettlement:true,
    me:{...p,board:[10000001,10000001,10000001]},opp:{...q.opp,hp:1,body:0}})).values[0][0];
  assert.equal(pre.settlements[0].sides[0].kindness,0);
});
