'use strict';
// 八席均为姬方生炼丹师。对手历史严格先冻结，全部准备完之后才把双方当前阵容交给战斗裁判。
const {rand,create,prepare,matrix,counter}=require('./自对局规则.js');
const {shuffle,match,settle,actions,eliminate,exitExp}=require('./八人规则.js');

function pairing(living,seed,r,recent=[]) {
  // 旧离线调用方只传上轮每席对手，互指才算双方都交过手。正式整桌保存最近两轮。
  if(recent.length&&typeof recent[0]==='number'){
    const last=recent;
    recent=[last.flatMap((j,i)=>{
      const ghost=last[j]!==i;
      return j>=0&&j!==i&&(ghost||i<j)?[{i,j,ghost}]:[];
    })];
  }
  // 前七轮用固定的开局置换，不随换牌、裁判或随机卡牌的执行次数改变。
  const order=shuffle([0,1,2,3,4,5,6,7],rand(seed,0,1,27));
  return match(living,r,order,recent,rand(seed,0,r,31));
}

function sampleBranch(cell,random){
  const w=cell.branchWeights||cell.branches.map(()=>1);
  if(w.length!==cell.branches.length||w.some(x=>!Number.isFinite(x)||x<0)||!w.some(x=>x>0))
    throw Error('战斗分支权重无效');
  let v=random()*w.reduce((a,b)=>a+b,0);
  for(let k=0;k<w.length;k++)if((v-=w[k])<0)return k;
  return w.findLastIndex(x=>x>0);
}

async function game(seed,mode='normal',configure=null) {
  if(!['normal','ladder'].includes(mode))throw Error('模式必须是 normal 或 ladder');
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw Error('需要 32 位无符号整数种子');
  const record={},recent=[],matches=[];
  const ladderEstimate=mode==='ladder';
  if(ladderEstimate)mode='normal';
  const players=Array.from({length:8},(_,i)=>({...create(seed,i,record,mode==='normal'),ladderEstimate,fullTable:true,spent:new Set()}));
  if(configure)for(const p of players)configure(p);
  let alive=players.map(x=>x.seat),round=0;
  // 仅保留失控保护。达到保护上限时不可按剩余命元虚构名次。
  for(let r=1;r<=64&&alive.length>1;r++){
    round=r;
    const pairs=pairing(alive,seed,r,recent);
    recent.push(pairs);
    if(recent.length>2)recent.shift();
    const assignment={};
    for(const {i,j,ghost} of pairs){
      assignment[i]=j;
      if(!ghost)assignment[j]=i;
    }
    for(const s of alive) {
      const other=players[assignment[s]].prev||{hero:4000004};
      players[s].me.field=alive.filter(i=>i!==s&&i!==assignment[s]).map(i=>players[i].prev).filter(Boolean);
      const original=Math.random;
      try{
        Math.random=rand(seed,s,r,187);
        await prepare(players[s],r,other,alive.length,0,null,true);
      }finally{Math.random=original;}
    }
    const result=[],battles=[];
    for(const {i,j,ghost} of pairs) {
      const random=rand(seed,i,r,13+j);
      const left=players[i],right=players[j];
      const previous=Math.random;
      let cell;
      try{
        Math.random=random;
        // 双方定阵后才交给裁判；镜像与本体读同一份本轮战前状态。
        const response=await matrix({r,me:left.me,opp:right.me,tableSettlement:true,
          ...(mode==='normal'?{replayVersion:'1.8.10',recordedInputs:true}:{})});
        cell=response.values?.[0]?.[0];
      }catch(err){return {seed,round:r,error:err.message,record};}
      finally{Math.random=previous;}
      if(!cell?.branches?.length)return {seed,round:r,error:cell?.error||'未得到裁判结果',record};
      const k=sampleBranch(cell,random);
      const [,outcome,hp,other,turn,,body1,body2]=cell.branches[k];
      const meta=cell.settlements?.[k];
      if(![hp,other,body1,body2].every(Number.isFinite)||meta?.sides?.length!==2)
        return {seed,round:r,error:'缺少战斗结算状态',record};
      const known=['win','lose'].includes(outcome);
      if(meta.atLimit){
        counter(record,'actionLimit');
        if(hp===other)counter(record,'equalHpAtLimit');
      }
      if(!known)counter(record,'undecided');
      else {
        counter(record,'fights');
        if(!cell.det)counter(record,'random');
        if(cell.assumptions?.length||cell.warnings?.length)counter(record,'conditional');
      }
      if(ghost)counter(record,'ghost');
      const steps=known?actions(turn,meta.firstOnly):null;
      battles.push({i,j,ghost,actions:steps,outcome,...(meta.atLimit?{atLimit:true,hp:[hp,other]}:{})});
      for(const side of ghost?[0]:[0,1]){
        const p=side?right:left,o=side?left:right;
        const win=known?outcome===(side?'lose':'win'):null;
        // 未决对战没有胜败奖励，保留未决标志，不能当作双方胜出。
        const changes=known?settle(p.me,o.me,r,win,Math.abs(hp-other),meta.sides[side],p.spent):
          {life:p.me.life,loss:0,trigger:0,body:0,hp:0,rolls:0};
        result.push({...changes,i:p.seat,win,zeroStart:p.me.life===0,actions:steps,finalBody:side?body2:body1,
          exp:known?exitExp(p.me,win,meta.sides[side]):p.me.exp});
      }
    }
    if(result.length!==alive.length||alive.some(i=>!result.some(x=>x.i===i)))throw Error('配对不完整');
    const exit=eliminate(result,rand(seed,0,r,52));
    for(const x of result){
      const p=players[x.i],m=p.me;
      if(x.trigger){p.spent.add(x.trigger);counter(record,'protect'+x.trigger);}
      m.body=Math.max(0,Math.min(m.cap,x.finalBody+x.body));
      m.life=x.life;m.exp=x.exp;m.hp+=x.hp;m.rolls+=x.rolls;
      if(x.trigger===154)m.cap+=4;
      if(x.win){
        if(p.wins<4||m.schools.some(t=>t.id===23062))m.cap++;
        p.wins++;
      }
      p.history.life=m.life;
      p.prev={...p.nextPublic,life:m.life,exp:m.exp};
      p.turns.at(-1).push(x.win===null?-1:Number(x.win),x.loss);
    }
    for(const x of exit.ranks){
      const p=players[x.i];
      p.rank=x.rank;
      if(x.low!==x.high){p.rankRange=[x.low,x.high];counter(record,'tiedSeats');}
    }
    matches.push(battles);
    alive=exit.alive.sort((a,b)=>a-b);
  }
  if(alive.length>1){
    counter(record,'roundLimit');
    return {seed,round,record,matches,error:'达到安全轮数，仍有多人存活'};
  }
  return {seed,round,record,matches,drawMode:ladderEstimate?'ladder':'normal',players:players.map(t=>({seat:t.seat,rank:t.rank,
    ...(t.rankRange?{rankRange:t.rankRange}:{}),decisions:t.decisions,turns:t.turns}))};
}
module.exports={pairing,game,sampleBranch};
