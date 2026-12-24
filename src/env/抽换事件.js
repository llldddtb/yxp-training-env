'use strict';
// 丹姬本人回放。先根据选择、计数和操作顺序确定事件，额外抽到的具体牌仅供独立的余量对账。
const {bundle,create,fateDraw,brandDraw,schoolPool}=require('./自对局规则.js');
const {chanceCard}=require('./ji_pool.js');
const deck=require('./演练牌堆.js');
const {schools}=require('../../data/rules.json');
const {pool,normal}=create(1,0,{},true),cards=bundle.cards;
// 只供旧结果对照，演练和实际抽换核验均保留三种丹药的特殊库存。
const uniformPool=new Map([...pool.keys()].map(i=>[i,cards[i].realm===5?6:8]));
const base=i=>cards[i]?.base??i;
const used=(a,id)=>a.schools.includes(id)?Math.max(0,(a.uses?.[id]||0)-(a.prevUses?.[id]||0)):0;

function activeDraws(a){
  const rows=[];
  for(const id of [15011,15012,15013,15014,16019,18003]){
    // 冷却技能保存上次使用轮次，限次技能保存累计次数。快照只用于确定行动发生在第几次换牌前。
    // 元婴修行和元婴之道的效果一致，次数分别记录，允许同轮都用。
    const n=id<=15013?Number(a.uses?.[id]===a.r&&used(a,id)>0):used(a,id)+(id===15014?used(a,25007):0);
    if(!n)continue;
    const positions=new Set((a.received||[]).filter(([,ids])=>ids.length).map(([k])=>k));
    const k=positions.size===1?[...positions][0]:null;
    const kind=id===16019?'job':id===18003?'any':'sect';
    const forced=id===15011?c=>c.tags.includes(4):id===15012?c=>c.tags.includes(14):
      id===15013?c=>c.tags.includes(6)||c.tags.includes(7):null;
    const event={name:id===15014?'元婴修行或元婴之道':'主动抽牌'+id,id,n,k,kind,forced,active:true};
    // 同轮多处刷新时，只有单张入手的次数恰好相符才按位置拆开。模拟端不用实际抽中的牌。
    const arrivals=(a.received||[]).filter(([,ids])=>ids.length);
    if(id===15014&&positions.size>1&&arrivals.length===n&&arrivals.every(([,ids])=>ids.length===1)){
      for(const pos of positions)rows.push({...event,k:pos,n:arrivals.filter(([i])=>i===pos).length});
    }else rows.push(event);
  }
  return rows;
}

function actions(a){
  const before=a.beforePromotion??0,events=[];
  const push=(k,name,event)=>events.push({k,name,...event});
  // 首次选择时加入，延迟生效的条目只在新达到条件时加入一次。
  for(const id of a.schools){
    const old=new Map(a.prevSchools.includes(id)?schoolPool(id,a.r-1):[]);
    for(const [card,n] of schoolPool(id,a.r)){
      const count=n-(old.get(card)||0);
      if(count>0)push(0,'百家加池',{add:card,n:count,sect:id!==16002,early:true});
    }
  }
  if(a.r===4&&a.dao4===27)push(0,'自在随心',{kind:'any',n:1,early:true});
  if(a.level===a.tier+1){
    if(a.prevSchools.includes(31049))push(before,'潜心修炼',{kind:'any',n:1});
    const ids=a.talents.filter(i=>!a.prevTalents.includes(i));
    const spec=ids.length===1&&fateDraw(a.level,ids[0]);
    if(spec)push(before,spec.name,spec);
    if(a.prevSchools.includes(4017)&&ids.length===1&&ids[0]%10000===150)
      push(before,'命途-冥心烙印',brandDraw());
    // 兼修可再次选择本人已有职业，仅从实际选择的境界开始追加一套初始库存。
    if(a.profession===1&&a.talents.includes(188+10000*(a.level-2))&&
       a.secondary?.some(([tier,job])=>tier===a.level&&job===1)&&
       !a.prevSecondary?.some(([tier,job])=>tier===a.level&&job===1))
      push(before,'副职兼修',{jobFrom:a.level});
  }
  // 副职转换后重选炼丹师。仅处理已发动且所有手牌刷新都能定位到突破后同一换牌间隔的记录。
  if(used(a,16001)===1&&a.profession===1&&a.prevProfession===1&&a.refreshAt?.length===1&&
     a.refreshAt[0]>=before&&!a.secondary?.length)
    push(a.refreshAt[0],'副职转换',{jobFrom:Math.max(1,a.level-1),replaceJob:true});
  // 自选副职牌缺少指定目标。只在对账中核对，不从已抽到的牌推断选择。
  for(const e of activeDraws(a))if(e.k!==null&&e.id!==16019)events.push(e);
  // 仅当计数递增且不改变手牌的刷新能唯一定位操作时，采用点击时的目标。
  for(const id of [25009,25014,24007,2016]){
    if(used(a,id)!==1)continue;
    const options=new Map();
    for(const [k,last,first,second] of a.targets||[]){
      const targets=id===25009?[last]:id===25014?[first,second]:id===24007?[first]:[];
      if(!targets.every(i=>pool.has(base(i))))continue;
      const ids=targets.map(base);
      options.set([k,...ids].join('/'),{k,ids});
    }
    if(options.size!==1)continue;
    const [{k,ids}]=options.values();
    if(id===25009)push(k,'封印之道',{seal:ids[0]});
    else if(id===2016){
      if(a.tier!==a.level&&k===before)continue;
      const tier=k<before?a.tier:a.level;
      for(const i of pool.keys())if(cards[i].realm===tier)push(k,'境界专精',{add:i,n:4});
    }else for(const i of ids)push(k,'衍生之道',{add:i,n:id===25014?4:6});
  }
  return events;
}
function jobChanges(event,uniform){
  const entries=[];
  for(const [id,n] of uniform?uniformPool:pool)if(!normal.has(id)){
    if(cards[id].realm>=event.jobFrom)entries.push([id,n]);
    else if(event.replaceJob)entries.push([id,0]);
  }
  return entries;
}
function execute(p,event,random){
  const {add,seal,n,kind,forced,sect}=event;
  if(event.jobFrom){
    for(const [id,count] of jobChanges(event,p.uniform)){
      if(event.replaceJob){
        deck.removeFront(p,id,p.pool.get(id)||0);
        p.pool.set(id,0);p.deck.added.set(id,0);
      }
      if(count)deck.grant(p,id,count,cards,random);
    }
  }else if(add){
    if(!p.pool.has(add)&&sect)p.extraPool.push(add);
    deck.grant(p,add,n,cards,random);
  }else if(seal)deck.removeFront(p,seal,p.pool.get(seal)||0);
  else for(let k=0;k<n;k++){
    let filter=forced;
    if(event.active&&event.id!==18003){
      const prior=c=>(!forced||forced(c))&&(event.id===15014?c.realm===4:c.realm>=4);
      if(p.deck.stacks[0].some(i=>prior(cards[i])))filter=prior;
    }
    deck.draw(p,kind,random,cards,'deal',filter);
  }
}

// 扩展样本按记录中能区分的发牌来源分开。发给的机缘券不消耗副职牌堆，不比较券本身的概率。
function batch(a,extended=false){
  const auto=(a.deal||[]).concat(a.r===2?a.job:[]),kinds=deck.dealKinds(a.r);
  const ordinary=i=>pool.has(i)&&cards[i].realm<=a.tier;
  const standard=auto.length===kinds.length&&auto.every(ordinary);
  if(standard||!extended||!a.deal)return {auto,kinds,standard};
  if(a.r>=12&&a.hand.length>12&&!auto.length)return {auto,kinds:[],standard:true,reason:'超限停发'};
  const left=auto.slice(),reasons=[];
  const ticket=left.findIndex(chanceCard);
  if(a.r>2&&ticket>=0){
    left.splice(ticket,1);kinds.splice(kinds.indexOf('job'),1);reasons.push('机缘券替代副职');
  }
  // 额外获得的指定牌必须在已选条目中有依据，且不属于基础两堆，避免从相同牌名中挑有利结果。
  for(let j=left.length-1;j>=0&&left.length>kinds.length;j--){
    const id=left[j],name=cards[id]?.name;
    if(!pool.has(id)&&name&&a.prevSchools.some(i=>schools[i]?.effect?.includes(name))){
      left.splice(j,1);reasons.push('额外授牌');
    }
  }
  const ok=left.length===kinds.length&&left.every(ordinary)&&reasons.length>0;
  return {auto:left,kinds,standard:ok,reason:ok?reasons.join('+'):undefined};
}
module.exports={actions,execute,batch,used,activeDraws,jobChanges,uniformPool};
