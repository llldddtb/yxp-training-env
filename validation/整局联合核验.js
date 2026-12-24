'use strict';
// 一桌只初始化一次。实际配对、轮间准备净变化和实际战果是外部输入，绝不回填上轮算错的命元。
// 发生存活分叉时结束该桌连续核验。另保留每轮重置的诊断，便于区分单步误差与累积误差。
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {read,affectsLife}=require('./八席战斗复核.js');
const {settle,exitExp,eliminate,compareExit,match,historyOf,score,guards}=require('../src/env/八人规则.js');
const {rng}=require('../src/env/core.js');
const [folder,split,output,court='裁判']=process.argv.slice(2);
assert(['train','validation'].includes(split));
const full=split==='validation',base=path.join(folder,split);
const tally={},checks={},sample={},trend={},lengths={},knockout={},sizes={},errors={};
const count=(o,k,v=1)=>o[k]=(o[k]||0)+v;
function check(k,v){
  const a=checks[k]??={n:0,hit:0};a.n++;a.hit+=Number(v);
}
function example(k,...v){
  const list=sample[k]??=[];if(list.length<8)list.push(v);
}
function identity(a){
  return {life:a.life,exp:a.start.exp||0,board:a.start.usedCards||[],
    talents:a.start.talents||[],schools:a.start.xianMoStrategies||[]};
}
function pairs(p){
  return p.filter(a=>!a.paired||a.i<a.j).map(({i,j,paired})=>({i,j,ghost:!paired}));
}
function pairing(t,history,random){
  const n=t.players.length,actual=pairs(t.players),ids=t.players.map(x=>x.i);
  const generated=match(ids,t.r,[0,1,2,3,4,5,6,7],history,random);
  const acting=generated.flatMap(x=>x.ghost?[x.i]:[x.i,x.j]);
  assert.deepEqual(acting.sort(),ids.slice().sort());
  assert.deepEqual(actual.flatMap(x=>x.ghost?[x.i]:[x.i,x.j]).sort(),ids.slice().sort());
  assert.equal(actual.filter(p=>p.ghost).length,n%2);
  for(const p of actual)if(p.ghost){
    const source=t.players.find(q=>q.i===p.j);
    check('镜像源另有真人对局',source.paired&&source.j!==p.i);
  }
  if(n<8||t.r>7){
    const h=historyOf(history);
    const ok=score(h,actual,n)===score(h,generated,n);
    check('配对优先集合',ok);check('人数'+n,ok);
    if(n===3&&h.mutual){
      const p=actual.find(p=>!p.ghost);
      check('互镜像后隔轮重赛',h.real[8*p.i+p.j]===2);
    }
    if(!ok)count(errors,'配对/'+n+'/'+t.r);
  }
  history.push(actual);
  if(history.length>2)history.shift();
}
function rankAudit(rows,gid,r){
  const out=rows.filter(x=>x.actual.end<=0);
  for(const a of out)for(const b of out){
    if(a.actual.place>=b.actual.place)continue;
    count(tally,'同出局对');
    if(a.zeroStart!==b.zeroStart)check('战前归零排在后',b.zeroStart);
    if(!a.exact||!b.exact)continue;
    count(tally,'双边战果可比');
    const order=compareExit(a,b);
    if(order){
      check('排序',order>0);
      if(!a.zeroStart&&!b.zeroStart)
        check(a.actions===b.actions?'同动异修':'行动不同',order>0);
      if(order<0)example('排名差异',gid,r,a.i,b.i,a.actions,b.actions,a.exp,b.exp);
    }else count(tally,'不可分对');
  }
}
async function main(){
  const it=read(court.endsWith('.jsonl.gz')?court:base+'-'+court+'.jsonl.gz');
  for await(const [gid,rounds] of read(base+'.jsonl.gz')){
    const {value}=await it.next();
    assert.equal(value[0],gid);
    const map=new Map(value[1].map(([r,i,f])=>[8*r+i,f]));
    const random=rng(parseInt(gid.slice(0,8),16)),history=[];
    const life=Array(8),before=Array(8),spent=Array.from({length:8},()=>new Set()),cause=[];
    let continuous=true,net=true,allFights=true,allExact=true,rankable=true,order=true,hasUncertain=false;
    let alive=[0,1,2,3,4,5,6,7],last;
    count(tally,'桌数');count(lengths,rounds.length);
    for(const [k,t] of rounds.entries()){
      const {r,players}=t,idx=new Map(players.map(x=>[x.i,x])),next=rounds[k+1];
      assert.equal(k+1,r);assert.equal(idx.size,players.length);
      const rows=[];
      pairing(t,history,random);
      const z=trend[r]??={桌:0,存活:0,命元:0,出局:0,丹姬:0,境界:0,剩余换牌:0,手牌:0,手牌可比:0};
      z.桌++;z.存活+=players.length;
      count(sizes,players.length);
      for(const x of players){
        const i=x.i,b=idx.get(x.j),l=x.result;
        assert(b);if(next)assert.equal(l.end>0,next.players.some(y=>y.i===i));
        const me=identity(x),foe=identity(b);
        z.命元+=x.life;
        if(l.end<=0){z.出局++;count(knockout,r);}
        if(x.hero===4000004&&x.job===1){
          z.丹姬++;z.境界+=x.start.level;z.剩余换牌+=l.rolls;
          if(x.start.ownHand){z.手牌+=x.start.ownHand.length;z.手牌可比++;}
        }
        const reverse=x.paired&&(full?i>x.j:l.won);
        const f=map.get(8*r+(reverse?x.j:i)),trace=f?.sides?.[+reverse];
        if(!reverse){
          count(tally,'战斗');
          if(!x.paired)count(tally,'镜像');
          if(full||f){
            assert(f);
            if(f.forced)count(tally,'先手按记录补跑');
            if(!trace){
              count(errors,'裁判/'+f.skip);
              if(f.reason)count(errors,'细项/'+f.reason);
              allFights=false;
            }
            else{
              if(f.conditional)count(tally,'含随机或条件分支');
              check('战果及血差',f.exact);
              check('胜负',f.win===l.won);
              if(!x.paired){
                check('镜像胜负',f.win===l.won);
                check('镜像战果及血差',f.exact);
              }
              if(f.forced)check('指定先手胜负',f.win===l.won);
              else check('未强制改序胜负',f.win===l.won);
              check('行动上限',f.actions<=64);
              if(f.atLimit){
                check('打满胜负',f.win===l.won);check('打满含血差',f.exact);
                if(f.diff===0)check('打满平血先手胜',l.won===l.first);
              }
            }
            if(!f.exact)allExact=false;
          }
        }
        const needed=affectsLife(x)||affectsLife(b);
        if(needed&&!f?.exact)hasUncertain=true;
        const effect=trace||{destiny:x.life,kindness:0};
        const used=new Set([...guards,105].filter(id=>x.start.talentTempDatas?.[id]===0));
        const single=settle(me,foe,r,l.won,l.diff,effect,used);
        if(!l.won)check('败方伤害',single.loss===l.damage);
        check('逐轮净命元',single.life===l.end);
        if(next){
          check('逐轮出局',single.life>0===(l.end>0));
          if(single.life>0!==(l.end>0)){
            const reason=f?.skip||(!f?.exact?'战果不符':'战果相同');
            count(errors,'出局/'+reason);
            example('出局差异',gid,r,i,single.life,l.end,reason,f?.reason);
          }
        }
        const start=continuous&&k?life[i]+(x.life-before[i]):x.life;
        // 返生造化丹重选突破仙命。只在使用计数从未用变为已用时重置，不能每轮恢复。
        if(x.start.reborn){spent[i].clear();count(tally,'返生重选');}
        const state=settle({...me,life:start},foe,r,l.won,l.diff,
          {...effect,destiny:start+(effect.destiny-x.life)},spent[i]);
        const actions=f?.actions??null,exp=exitExp(me,l.won,effect);
        rows.push({i,...state,actions,exp,zeroStart:start===0,actual:l,exact:!!f?.exact});
        if(continuous){
          if(state.life!==l.end&&!cause[i]){
            const clue=f?.skip||(!needed?'跨轮计数':f?.exact?'战果相同':'战果不符');
            cause[i]=[r,clue,f?.reason||null,state.life-l.end];
          }
          if(state.life===l.end)cause[i]=null;
          if(state.life>0!==(l.end>0)){
            count(errors,'分叉原因/'+cause[i][1]);
            example('分叉起点',gid,i,r,...cause[i]);
          }
          if(state.trigger)spent[i].add(state.trigger);
          life[i]=state.life;before[i]=l.end;
          if(state.life!==l.end)net=false;
          check('连续净命元',state.life===l.end);
        }
      }
      rankAudit(rows,gid,r);
      if(!continuous)continue;
      assert.deepEqual(alive.slice().sort(),players.map(x=>x.i).sort());
      const gone=rows.filter(x=>x.life<=0);
      const needTime=gone.filter(x=>!x.zeroStart).length>1;
      const enough=!needTime||gone.every(x=>x.zeroStart||x.exact);
      if(!enough)rankable=false;
      // 时间缺失仅判断存活和名次段，绝不把占位值当作已核对行动。
      const result=eliminate(rows.map(x=>({...x,actions:x.actions??0})),random);
      alive=result.alive;
      if(enough)for(const a of result.ranks){
        if(a.low!==a.high){rankable=false;continue;}
        if(idx.get(a.i).result.place!==a.rank)order=false;
      }
      const ok=rows.every(x=>x.life>0===(x.actual.end>0));
      if(!ok){continuous=false;example('首次分叉',gid,r);count(errors,'首次分叉/'+r);}
      last=rows;
    }
    const final=rounds.at(-1).players.filter(x=>x.result.end>0);
    check('跨轮存活全符',continuous);
    check('跨轮命元全符',continuous&&net);
    if(!hasUncertain)check('特效可判桌存活',continuous);
    if(full){
      check('每战有结果',allFights);
      check('每战都复现',allExact);
    }
    if(final.length===1){
      check('可收官桌冠军',continuous&&alive.length===1&&last.find(x=>x.i===alive[0]).actual.place===1);
      if(continuous&&rankable)check('八席均可区分且可比',order);
    }else{
      assert.equal(final.length,2);
      const [a,b]=final.sort((x,y)=>x.result.place-y.result.place);
      check('双存活为前二',a.result.place===1&&b.result.place===2);
      check('双存活收官相差百毫秒内',Math.abs(a.result.finishGap-b.result.finishGap)<=100);
      if(b.result.won)count(tally,'双存活亚军末战胜');
    }
  }
  assert((await it.next()).done);
  assert.equal(tally.桌数,JSON.parse(fs.readFileSync(base+'范围.json')).eight);
  fs.writeFileSync(output,JSON.stringify({split,full,tally,checks,trend,lengths,knockout,sizes,errors,sample},null,2)+'\n',{flag:'wx'});
  console.log(split,JSON.stringify({tally,checks}));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
