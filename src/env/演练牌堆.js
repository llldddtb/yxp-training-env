'use strict';
// 仅供合成环境持有私有顺序。托管只会得到余量和已经兑现的换牌记录。
const {reroll,ladderReroll,special}=require('./ji_pool.js');
function init(pool){
  return {added:new Map(pool),stacks:[[],[]],level:0,job:false,record:[],since:0};
}
function shuffle(rows,random){
  for(let i=rows.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [rows[i],rows[j]]=[rows[j],rows[i]];
  }
}
function group(p,id){return p.extraPool.includes(id)||p.normal.has(id)?0:1;}
function sync(p,catalog,random,kind){
  const d=p.deck,tier=p.me.tier;
  // 第二轮前两张门派牌先入手，选定副职后才洗副职堆。
  const job=p.round>1&&(p.round!==2||kind!=='sect'||d.job);
  for(let g=0;g<2;g++){
    if(g===1&&!job)continue;
    if(d.level===tier&&(g===0||d.job))continue;
    const stack=[];
    for(const [id,n] of p.pool)if(group(p,id)===g&&catalog[id].realm<=tier)
      for(let j=0;j<n;j++)stack.push(id);
    shuffle(stack,random);
    d.stacks[g]=stack;
  }
  if(d.level!==tier){
    d.record.push(['tier',tier]);
    d.since=0;
  }
  d.level=tier;d.job=job;
}
function grant(p,id,n,catalog,random){
  const d=p.deck;
  d.added.set(id,(d.added.get(id)||0)+n);
  p.pool.set(id,(p.pool.get(id)||0)+n);
  const stack=d.stacks[group(p,id)];
  if(catalog[id].realm<=d.level){
    for(let j=0;j<n;j++)stack.splice(Math.floor(random()*(stack.length+1)),0,id);
  }
}
function removeFront(p,id,k){
  const stack=p.deck.stacks[group(p,id)];
  let count=0;
  for(;count<k;count++){
    const index=stack.indexOf(id);
    if(index<0)break;
    stack.splice(index,1);
  }
  if(count)p.pool.set(id,p.pool.get(id)-count);
  return count;
}
function dealKinds(r){
  return r===1?Array(5).fill('sect'):r>=12?['sect','sect','job','any']:['sect','sect','job'];
}
function draw(p,kind,random,catalog,mode='deal',forced=null,out=0,probability=p.ladderEstimate?ladderReroll:reroll){
  sync(p,catalog,random,kind);
  const {stacks,added}=p.deck;
  if(out){
    if(special.has(out))return 0;
    const k=group(p,out)===0?3:2;
    if(stacks[0].length+stacks[1].length<=Math.min(k,p.pool.get(out)||0))return 0;
    removeFront(p,out,k);
  }
  const sums=[0,0];
  for(const [id,n] of added)if(catalog[id].realm<=p.me.tier)sums[group(p,id)]+=n;
  const find=g=>!forced?(stacks[g].length?0:-1):stacks[g].findIndex(id=>forced(catalog[id]));
  function select(){
    if(kind==='sect')return 0;
    if(kind==='job')return 1;
    const first=random()*(sums[0]+sums[1])<sums[0]?0:1;
    return find(first)>=0?first:1-first;
  }
  let g=select(),index=find(g);
  if(index<0)return 0;
  // N 取删牌后、第一次抽牌前所选堆的实际张数。插回后最多再抽一次。
  const m=stacks[g].length;
  let id=stacks[g].splice(index,1)[0];
  const retry=probability(p.me.tier,catalog[id].realm,m,mode,stacks[0].length+stacks[1].length+1);
  if(!forced&&retry.p>0&&random()<retry.p){
    stacks[g].splice(Math.floor(random()*m),0,id);
    if(retry.cross)g=select();
    id=stacks[g].shift();
  }
  if(!id||!(p.pool.get(id)>0))throw Error('演练牌堆与记录余量不一致');
  p.pool.set(id,p.pool.get(id)-1);
  if(out){p.deck.since++;p.deck.record.push(['roll',p.round,p.me.tier,out,id]);}
  else p.deck.record.push(['draw',id]);
  return id;
}
// 轮初固定发牌位遇空堆时转另一堆。限定来源的仙命、主动取牌仍走 draw。
function deal(p,kind,random,catalog,probability){
  const take=k=>draw(p,k,random,catalog,'deal',null,0,probability);
  const id=take(kind);
  if(id||kind==='any')return id;
  const other=take(kind==='job'?'sect':'job');
  if(other)p.deck.emptyDeals=(p.deck.emptyDeals||0)+1;
  return other;
}
function visible(p,spent){
  const counts=Object.fromEntries(p.pool);
  return {first:spent===0,sincePromotion:p.deck.since,partial:false,...(p.guide?{guide:true}:{}),
    ...(p.ladderEstimate?{ladderEstimate:true}:{}),events:p.deck.record.concat([['counts',counts,p.round,'离线本人余量']])};
}
module.exports={init,sync,grant,removeFront,dealKinds,deal,draw,visible};
