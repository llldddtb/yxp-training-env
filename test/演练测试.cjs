'use strict';
// 配对演练独立验证。只读环境快照，输入是合成库存。
const test=require('node:test');
const assert=require('node:assert/strict');
const {create,rand,promote,prepare}=require('../src/env/自对局规则.js');

function hand(tier,n,expertMode){
  const p=create(835064,0,{});
  const r=tier===4?11:9;
  Object.assign(p,{round:r,limitAtReady:true,expertMode,compareRelease:!expertMode});
  const body=tier===4?55:36;
  Object.assign(p.me,{tier,body,cap:body+3,exp:30,hand:Array.from({length:n},(_,i)=>10000001+i)});
  return p;
}

test('突破时手牌有十二至十六张，专属牌都应先入手，不能擅自折算为修为',()=>{
  for(const expert of [false,true])for(const tier of [3,4])for(const n of [12,13,15,16]){
    const p=hand(tier,n,expert);
    const [id,card,k]=tier===4?[187,82,'Palm']:[185,81,'Heart'];
    p.onChoice=(kind,r,stage,opts)=>{
      assert.equal(kind,'fate');
      assert.ok(opts.includes(id));
      return id;
    };
    promote(p,p.round,rand(p.seed,p.seat,p.round,2));
    assert.equal(p.me.exp,30);
    assert.equal(p.me.hand.length,n+1);
    assert.equal(p.me.hand.at(-1),card);
    assert.equal(p.record['grant'+k],1);
    assert.equal(p.record['pending'+k]||0,Number(n>12));
  }
});

test('潜心修炼抽牌和突破专属牌同时到达，手牌上限不提前生效',()=>{
  const p=hand(4,15,true);
  p.me.schools.push({id:31049});
  p.onChoice=()=>187;
  promote(p,11,rand(p.seed,0,11,2));
  assert.equal(p.me.exp,29);
  assert.equal(p.me.hand.length,17);
  assert.equal(p.record.pendingGrant,2);
  assert.equal(p.me.hand.at(-1),82);
});

test('临时持有超限和提交准备分别校验，超限准备不得进入演练战果',async()=>{
  const p=hand(4,12,true);
  p.me.board=Array.from({length:8},(_,i)=>10000011+i);
  p.schedule=[];
  p.onChoice=()=>187;
  p.selectAction=async()=>({action:'ready'});
  await assert.rejects(prepare(p,11,{},6,0,null,true),/准备时仍超过手牌上限/);
});

test('悟道丹按等级升级一、二、四张一级实体，每张至多一次，两路裁判相同',()=>{
  const {settleBenefit}=require('../src/env/自对局规则.js');
  for(const expert of [true,false])for(const n of [1,2,4]){
    const p=hand(4,0,expert),id=2000015+10000*Math.log2(n);
    p.me.board=[82,10000039,10000047,10010038];
    p.me.hand=[10000108,id];
    const old=p.me.exp;
    const done=settleBenefit(p,()=>0,expert?id:0);
    if(expert)assert.equal(done,true);
    const cards=p.me.board.concat(p.me.hand);
    assert.equal(p.me.exp,old+1);
    assert.equal(cards.filter(i=>Math.floor(i/10000)%100===1).length,n+1);
    assert.equal(cards.filter(i=>Math.floor(i/10000)%100>1).length,0);
    assert.equal(p.record.upgradeUses,1);
    assert.equal(p.record.upgradePrimary,1);
    assert.equal(p.record.upgradeShare,1);
  }
});
