'use strict';
// 自主演练和真人桌只比较分布。不同阵容、不同策略不能按桌配成胜率对照。
const fs=require('node:fs');
const assert=require('node:assert/strict');
const path=require('node:path');
const [folder,report,output,...files]=process.argv.slice(2);
const read=name=>fs.readFileSync(path.join(folder,name),'utf8');
const real=JSON.parse(read(report));
assert(real.full);
const add=(o,k,v=1)=>o[k]=(o[k]||0)+v;
const ids=[0,1,2,3,4,5,6,7];
function summarize(name,n,trend,lengths,ko,battles,ghosts,extra={}){
  const rows={};
  for(const [r,t] of Object.entries(trend))rows[r]={
    在赛桌:t.桌,全桌平均存活:t.存活/n,在赛桌平均存活:t.存活/t.桌,淘汰人数:t.出局,
    人均战前命元:t.命元/t.存活,丹姬玩家轮:t.丹姬,丹姬平均境界:t.丹姬?t.境界/t.丹姬:null,
    丹姬平均余换:t.丹姬?t.剩余换牌/t.丹姬:null,
    丹姬可比手牌:t.手牌可比,丹姬平均手牌:t.手牌可比?t.手牌/t.手牌可比:null
  };
  const mean=o=>Object.entries(o).reduce((v,[k,m])=>v+k*m,0)/Object.values(o).reduce((x,y)=>x+y,0);
  return {name,n,平均局长:mean(lengths),平均命元出局轮:mean(ko),每桌战斗:battles/n,每桌镜像:ghosts/n,
    ...extra,局长:lengths,命元出局轮:ko,逐轮:rows};
}
function simulation(file){
  const games=read(file).trim().split(/\r?\n/).map(JSON.parse);
  assert.equal(games.length,new Set(games.map(x=>x.seed)).size);
  const trend={},length={},ko={},counts={};
  let battles=0,ghosts=0;
  for(const {players,matches,round,record,error} of games){
    assert(!error,error);
    assert.equal(round,matches.length);
    assert.deepEqual(players.map(x=>x.rank).sort(),ids.map(x=>x+1));
    assert.deepEqual(players.map(x=>x.seat).sort(),ids);
    add(length,round);
    for(const k of ['undecided','actionLimit','equalHpAtLimit','conditional','otherSchool','otherFate','tiedSeats'])
      add(counts,k,record[k]||0);
    for(let r=1;r<=round;r++){
      const alive=players.filter(x=>x.turns.length>=r);
      const pairs=matches[r-1],seats=alive.map(p=>p.seat);
      assert.deepEqual(pairs.flatMap(x=>x.ghost?[x.i]:[x.i,x.j]).sort(),seats.slice().sort());
      assert.equal(pairs.filter(x=>x.ghost).length,seats.length%2);
      const z=trend[r]??={桌:0,存活:0,命元:0,出局:0,丹姬:0,境界:0,剩余换牌:0,手牌:0,手牌可比:0};
      z.桌++;
      for(const b of pairs){
        assert(b.i!==b.j&&seats.includes(b.j));
        if(b.ghost)ghosts++;
        battles++;
        if(b.outcome!=='undecided'){
          assert(Number.isInteger(b.actions)&&b.actions>=1);
          if(b.actions>64)add(counts,'超出64动');
        }
        if(games[0].drawMode)assert(b.actions!==null&&b.actions<=64);
        if(b.atLimit){
          assert.equal(b.actions,64);
          if(b.hp[0]!==b.hp[1])assert.equal(b.outcome,b.hp[0]>b.hp[1]?'win':'lose');
        }
      }
      for(const p of alive){
        const [j,hp,tier,,,rolls,,hand]=p.turns[r-1];
        assert.equal(j,r);
        z.存活++;z.命元+=hp;z.丹姬++;z.境界+=tier;z.剩余换牌+=rolls;z.手牌+=hand;z.手牌可比++;
        if(p.turns.length===r&&p.rank>1){z.出局++;add(ko,r);}
      }
    }
  }
  assert.equal(Object.values(ko).reduce((a,b)=>a+b,0),games.length*7);
  return summarize(file,games.length,trend,length,ko,battles,ghosts,{种子:games.map(x=>x.seed),计数:counts});
}
const rows=[summarize(report,real.tally.桌数,real.trend,real.lengths,real.knockout,real.tally.战斗,real.tally.镜像),
  ...files.map(simulation)];
fs.writeFileSync(path.join(folder,output),JSON.stringify(rows,null,2)+'\n',{flag:'wx'});
for(const {name,n,平均局长,平均命元出局轮,每桌战斗,每桌镜像,计数,逐轮} of rows)
  console.log(name,n,平均局长,平均命元出局轮,每桌战斗,每桌镜像,计数,
    [8,11,13,15,17].map(r=>[r,...['在赛桌平均存活','人均战前命元','丹姬平均境界','丹姬平均余换'].map(k=>逐轮[r]?.[k]?.toFixed(2))]));
