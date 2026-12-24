'use strict';
// 仅用于离线合成环境。每名玩家持有独立牌池。准备期未覆盖的特效计入简化项，不记为模拟器实证。
const {bundle,limits,baseHp,change,rng,upgradeGoal,upgradeChance,possession,segment,features}=require('./core.js');
const {draws}=require('./ji_catalog.js');
const {budget,special,initialCards}=require('./ji_pool.js');
const deck=require('./演练牌堆.js');
const {matrix}=require('../battle/ji_duel.js');
const {action,choice}=require('./baseline.js');
const rules=require('../../data/rules.json');
if(rules.catalogHash!==bundle.hash)throw Error('演练资料版本不一致');
const catalog=bundle.cards;
const fateMap=require('../../data/fate_talent_map.json');
const schools=require('../engine/database_snapshot.json').hundredSchools.fates;
const oldEffect=new Map(schools.filter(t=>t.legacyEffectId!=null).map(t=>[t.id,t.legacyEffectId]));
const normal=new Set(draws(bundle,1,5).map(x=>x[0]));
// 可直接炼化的丹药、灵草药浴和灵宠赠牌编号。
const benefit=new Set([33,34,35,2000006,2000009,2000012,2000014,2000015,10000058]);
const cardIds=new Map(Object.entries(catalog).filter(([k,c])=>c.l===1&&c.engine).map(([k,c])=>[c.name,+k]));
const weighted=new Map();
function getGroup(key,random) {
  const groups=key==='schedule'?rules.schedule:rules.offers[key];
  if(!groups?.length)return [];
  if(!weighted.has(key)){
    let z=0;
    const prefix=groups.map(t=>z+=t[1]);
    weighted.set(key,prefix);
  }
  const prefix=weighted.get(key),u=random()*prefix.at(-1);
  let i=0,j=prefix.length-1;
  while(i<j) {
    const k=(i+j)>>1;
    if(prefix[k]>u)j=k;
    else i=k+1;
  }
  return groups[i][0].slice();
}
const {damage}=require('./八人规则.js');
function rand(seed,seat,r,k) {
  let n=(seed^Math.imul(seat+1,179426549)^Math.imul(r+1,957689077)^Math.imul(k+1,2654435761))>>>0;
  n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
  return rng(n^(n>>>16));
}
const counter=(record,k,amount=1)=>{record[k]=(record[k]||0)+amount;};
function create(seed,seat,record,guide=false) {
  const me={hero:4000004,job:1,tier:1,board:[0,0,0],hand:[],exp:0,life:100,hp:40,body:0,cap:6,
    rolls:0,buffs:{},talents:[183],schools:[]};
  const pool=new Map(initialCards(bundle,2,guide));
  return {seed,seat,me,record,guide,pool,normal,deck:deck.init(pool),wins:0,history:null,prev:null,rank:null,
    schedule:getGroup('schedule',rand(seed,seat,0,8)),decisions:[],turns:[],extraRolls:0,
    grants:[],extraPool:[],schoolRewards:new Set(),claimed:new Set()};
}
function gain(p,id,deal=false) {
  if(!id||!catalog[id]?.engine){counter(p.record,'unsupportedGrant');return;}
  // 当前配对演练和实战一样，准备前才结算手牌上限。旧训练环境沿用原有口径。
  if(!deal&&p.me.hand.length>12){
    if(!p.limitAtReady){p.me.exp++;counter(p.record,'overflow');return;}
    counter(p.record,'pendingGrant');
  }
  p.me.hand.push(id);
}
function draw(p,kind,random,forced=null) {
  const id=deck.draw(p,kind,random,catalog,'deal',forced);
  if(!id)counter(p.record,'emptyPool');
  return id;
}
function settleBenefit(p,random,only=0) {
  const m=p.me;
  for(let j=m.hand.length-1;j>=0;j--) {
    const c=catalog[m.hand[j]],base=c.base,n=2**(c.l-1);
    if(!benefit.has(base)||only&&m.hand[j]!==only)continue;
    if(base===2000015||base===34){
      const targets=[];
      for(const zone of [m.hand,m.board])zone.forEach((id,i)=>{
        const candidate=catalog[id];
        if((candidate?.k||(only||p.compareRelease)&&zone===m.hand&&i!==j)&&candidate?.l===1&&candidate.upgrade)
          targets.push([zone,i,candidate.upgrade]);
      });
      if(!targets.length)continue;
      // 与真实炼化张数一致。已升级的一级实体不能在同一次悟道丹中被重复选中。
      const multi=base===2000015;
      const count=Math.min(targets.length,multi?n:1);
      const track=only||p.compareRelease;
      if(track){
        const hits=targets.filter(([a,b])=>upgradeGoal(catalog[a[b]].base)).length;
        counter(p.record,'upgradeUses');
        counter(p.record,'upgradeShare',upgradeChance(targets.length,hits,count));
      }
      let matched=false;
      for(let k=0;k<count;k++){
        const [[zone,index,newId]]=targets.splice(Math.floor(random()*targets.length),1);
        if(track){
          const key=catalog[zone[index]].base;
          counter(p.record,'randomUpgrade'+key);
          if(upgradeGoal(key))matched=true;
        }
        zone[index]=newId;
      }
      if(track)counter(p.record,'upgradePrimary',Number(matched));
    }else if(base===2000006)m.hp+=n;
    else if(base===2000014)m.hp+=2*n;
    else if(base===2000012)m.exp+=n;
    else if(base===2000009)m.life+=2*n;
    else if(base===10000058){m.cap+=4*n;m.body+=4*n;}
    else if(base===33){m.hp+=n;m.life+=2*n;}
    else if(base===35)m.rolls+=n;
    else continue;
    m.exp++;
    m.hand.splice(j,1);
    counter(p.record,'benefit');
    if(only)return true;
  }
}
// 普通演练和复算共用抽牌条件。获得指定牌与从牌堆抽取要分开结算。
function fateDraw(tier,id){
  const desc=rules.fates[tier+'-'+id];
  if(!desc||!['感悟丛生','善假于物','炼体传承','崩拳传承','云巅雷劫'].includes(desc.name))return null;
  const n=Number(desc.effect.match(/抽(\d+)张/)?.[1]);
  if(!n)return null;
  const min=desc.effect.includes('筑基期以上')?2:1;
  const test=desc.name==='炼体传承'?c=>c.tags.includes(4):
    desc.name==='崩拳传承'?c=>c.name.startsWith('崩拳'):null;
  return {name:desc.name,n,kind:desc.name==='云巅雷劫'?'any':desc.name==='善假于物'?'job':'sect',
    forced:test||min>1?c=>c.realm>=min&&(!test||test(c)):null};
}
function brandDraw(){
  return {name:'命途-冥心烙印',kind:'sect',n:1,forced:c=>c.tags.includes(14)};
}
function applyFate(p,id,random) {
  const m=p.me,desc=rules.fates[m.tier+'-'+id];
  m.talents.push(id);
  if(id===185)return gain(p,81);
  if(id===187)return gain(p,82);
  if(id===184||id===186)return;
  if(!desc){counter(p.record,'otherFate');return;}
  const text=desc.effect.replace(/\s/g,'');
  const first=re=>Number(text.match(re)?.[1]||0);
  const remove=re=>Number(text.match(re)?.[1]||0);
  if(desc.name==='稳固根基') {
    m.exp=Math.max(0,m.exp-remove(/修为减(\d+)/));
    m.cap=Math.max(1,m.cap-remove(/体魄上限减(\d+)/));m.body=Math.min(m.body,m.cap);
    m.life+=first(/命元\+(\d+)/);m.hp+=first(/生命上限\+(\d+)/);return;
  }
  if(desc.name==='顿悟'){
    m.exp+=first(/修为\+(\d+)/);m.rolls=Math.max(0,m.rolls-remove(/换牌机会减(\d+)/));return;
  }
  if(['体修入道','筋骨健壮'].includes(desc.name)) {
    m.cap+=first(/体魄上限\+(\d+)/);m.body=Math.min(m.cap,m.body+first(/体魄\+(\d+)/));return;
  }
  if(desc.name==='变换之道'){
    m.rolls+=first(/换牌机会\+(\d+)/);p.extraRolls+=first(/储存上限\+(\d+)/);return;
  }
  if(desc.name==='锻体'){m.hp+=first(/生命上限\+(\d+)/);return;}
  if(desc.name==='冥心烙印'){m.life+=first(/命元\+(\d+)/);return;}
  if(desc.name==='以逸待劳'){m.exp+=first(/修为\+(\d+)/);return;}
  if(desc.grant.length){for(const c of desc.grant)gain(p,c);return;}
  const named=text.match(/^获得1张(.+?)$/);
  if(named&&cardIds.has(named[1])){gain(p,cardIds.get(named[1]));return;}
  if(p.guide){
    const spec=fateDraw(m.tier,id);
    if(spec){
      if(spec.name==='云巅雷劫')m.life=Math.max(1,m.life-remove(/命元减(\d+)/));
      for(let k=0;k<spec.n;k++)gain(p,draw(p,spec.kind,random,spec.forced));
      return;
    }
  }
  if(p.expertMode||p.compareRelease||p.fullTable){
    // 旧版和新版共用本人选择与当前牌堆可以直接结算的效果，未覆盖的效果仍保留简化计数。
    if(desc.name==='陨星淬体'){
      m.life=Math.max(1,m.life-remove(/命元减(\d+)/));m.hp+=first(/生命上限\+(\d+)/);return;
    }
    if(desc.name==='休养生息'||desc.name==='储纳灵气'){m.life+=first(/命元\+(\d+)/);return;}
    if(desc.name==='搏命之勇'){
      const amount=first(/体魄及体魄上限\+(\d+)/);m.body+=amount;m.cap+=amount;return;
    }
    if(desc.name==='善假于物'||desc.name==='崩拳传承'){
      const job=desc.name==='善假于物';
      for(let k=0;k<first(/抽(\d+)张/);k++)
        gain(p,draw(p,job?'job':'sect',random,job?null:t=>t.name.startsWith('崩拳')));
      return;
    }
  }
  if(desc.name==='感悟丛生'||desc.name==='炼体传承') {
    const n=first(/抽(\d+)张/);
    for(let k=0;k<n;k++)gain(p,draw(p,'sect',random,desc.name==='炼体传承'?t=>t.tags.includes(4):null));
    return;
  }
  if(fateMap[id]?.simulationKind==='non-combat-or-unsupported')counter(p.record,'otherFate');
}
// 演练没有主动刷新仙命时，保留全部次数。真实战绩若没有刷新记录只能核对这个上界。
function refreshBalance(ids,r,spent=0){
  if(r!==13)return 0;
  return Math.max(0,ids.reduce((n,id)=>n+(id===24011?3:id===25013||id===4042?5:0),0)-spent);
}
// 只解析明确写明的加池效果。限次主动技不能凭已选仙命推定已发动。
const otherJobs=[];
for(const job of [3,5,6,8,9])for(const [card] of draws(bundle,2,5,null,{sect:4,profession:job})){
  if(!normal.has(card)&&catalog[card].realm===5)otherJobs.push(card);
}
// 命理师的化神牌号超出基础职业的 1 到 15 号段，回执中可见天机·顺应和命运轮回。
for(const card of [11000018,11000019,11000020,11000021])
  if(catalog[card]?.engine&&catalog[card].realm===5)otherJobs.push(card);
function schoolPool(id,r){
  if(id===16002)return otherJobs.map(card=>[card,4]);
  const effect=rules.schools[id]?.effect||'';
  const direct=effect.match(/^牌池中加入(\d+)张(.+?)。第\d+轮后若没有该牌，则减1修为抽取1张/);
  if(direct){
    const card=schools.find(t=>t.id===id)?.params?.[0];
    if(catalog[card]?.name===direct[2]&&catalog[card].engine)return [[card,Number(direct[1])]];
  }
  const later=effect.match(/^到达第(\d+)轮后：.*并向牌池加入(\d+)张融汇宝珠/);
  if(later&&r>=Number(later[1])&&catalog[421]?.name==='融汇宝珠')return [[421,Number(later[2])]];
  return [];
}
// 道途授牌在对应境界只兑现一次。同名牌可能同时从传承抽到，不能再从牌池扣掉赠牌。
function pathGifts(id,tier){
  if(![23017,23021,23022].includes(id))return [];
  const names=rules.schools[id].effect.match(/^当自身到达(.+?)对应的境界/)?.[1].split('、')||[];
  return [...normal].filter(i=>names.includes(catalog[i].name)&&catalog[i].realm===tier);
}
function schoolRewards(p,r) {
  const m=p.me;
  for(const {id} of m.schools){
    if(p.guide)for(const i of pathGifts(id,m.tier)){
      const key=id+'/'+i;
      if(p.schoolRewards.has(key))continue;
      p.schoolRewards.add(key);m.exp=Math.max(0,m.exp-1);
      gain(p,i);counter(p.record,'schoolGrant');
    }
    if(p.schoolRewards.has(id))continue;
    const n=m.tier>=3&&id===24002?6:m.tier>=3&&id===25005?9:m.tier>=5&&id===25011?3:0;
    if(n){
      p.schoolRewards.add(id);m.rolls+=n;
      if(id!==25011)p.extraRolls+=n;
    }
  }
  for(const grant of p.grants){
    if(r<grant.r||p.claimed.has(grant.school))continue;
    p.claimed.add(grant.school);
    if(!grant.absent)for(const [card,n] of schoolPool(grant.school,r)){
      if(!p.pool.has(card))p.extraPool.push(card);
      deck.grant(p,card,n,catalog,rand(p.seed,p.seat,r,grant.school));
    }
    if(grant.absent&&possession(m).some(i=>catalog[i]?.f===catalog[grant.card].f))continue;
    if(grant.absent&&!deck.removeFront(p,grant.card,1)){counter(p.record,'emptyGrant');continue;}
    m.exp=Math.max(0,m.exp-grant.cost);
    gain(p,grant.card);
    counter(p.record,'schoolGrant');
  }
}
function applySchool(p,id) {
  const c=rules.schools[id],m=p.me;
  const t={id,enabled:true,stateKnown:true,temp:{},counters:{},battleBuffs:{}};
  // 合成玩家没有主动使用过龙魂战意，明确登记。真实玩家的未知状态不会采用此设定。
  if(id===3013)t.used=false;
  m.schools.push(t);
  if(id<1000){counter(p.record,'skippedSchool');return;}
  if(!c){counter(p.record,'otherSchool');return;}
  if(p.guide&&[23017,23021,23022].includes(id))return;
  if([31049,24002,25005,23062,24011,25013,4042].includes(id)||p.fullTable&&id===2011)return;
  if(id===16002){
    m.rolls+=10;p.extraRolls+=10;
    const random=rand(p.seed,p.seat,p.round,id);
    for(const [key,n] of schoolPool(id,p.round))deck.grant(p,key,n,catalog,random);
    return;
  }
  // 只解释快照里明确给出牌名、张数、触发轮次的准备效果，主动选择类效果单列。
  const add=c.effect.match(/^牌池中加入(\d+)张(.+?)。第(\d+)轮后若没有该牌，则减1修为抽取1张/);
  const extra=add&&schoolPool(id,p.round)[0];
  if(extra){
    const [card,n]=extra;
    if(!p.pool.has(card))p.extraPool.push(card);
    deck.grant(p,card,n,catalog,rand(p.seed,p.seat,p.round,id));
    p.grants.push({school:id,card,absent:true,r:Number(add[3]),cost:1});
    return;
  }
  const later=c.effect.match(/^到达第(\d+)轮后：修为减(\d+)，获得1张([^。，]+)[。，]/);
  if(later&&cardIds.has(later[3])){
    p.grants.push({school:id,card:cardIds.get(later[3]),r:Number(later[1]),cost:Number(later[2])});
    if(c.effect.includes('并向牌池')&&!schoolPool(id,Number(later[1])).length)counter(p.record,'otherSchool');
    return;
  }
  const head=c.effect.split(/[；。\n]/)[0];
  const k=head.match(/^(修为|换牌机会|命元|生命上限|体魄及上限)\+(\d+)$/);
  if(k) {
    const n=+k[2];
    if(k[1]==='体魄及上限'){m.body+=n;m.cap+=n;}
    else m[{'修为':'exp','换牌机会':'rolls','命元':'life','生命上限':'hp'}[k[1]]]+=n;
  }
  if((!c.battle&&!k)||c.effect.includes('每轮')||c.effect.includes('主动使用'))counter(p.record,'otherSchool');
}
function choose(p,r,kind,stage,random,attempt=0) {
  const group={fate:1,season:2,dao:3}[kind];
  let options=getGroup(group+'-'+stage,random);
  if(kind==='fate')options=options.filter(id=>fateMap[id]&&!fateMap[id].phases&&fateMap[id].simulationKind!=='unsupported');
  if(kind==='season')options=options.filter(id=>id<1000||rules.schools[id]&&!p.me.schools.some(x=>x.id===id));
  if(kind==='dao')options=options.filter(id=>id===27||catalog[id]?.engine);
  if(!options.length){counter(p.record,'missingChoice');return null;}
  // 策略只见本次候选与已保存的本人历史。
  const res=p.onChoice?{id:p.onChoice(kind,r,stage,options)}:
    (p.selectChoice||choice)(bundle,{kind,r,stage:kind==='fate'?stage:r,options,history:p.history,
      context:{tier:p.me.tier,body:p.me.body,cap:p.me.cap,exp:p.me.exp,
        ...(p.expertMode?{stock:possession(p.me),life:p.me.life,paid:p.me.tier===3&&p.me.body<21}:{}),
        spare:Math.max(0,p.me.hand.length-p.me.board.filter(x=>!x).length)}});
  if(!options.includes(res.id))throw Error('演练越过合法选择');
  if(kind==='season') {
    // 仅重抽离线生成器无法执行的组合。真实回放保持原选项，执行失败按不可判定统计。
    const id=oldEffect.get(res.id);
    if(res.id===30005||(id!=null&&p.me.schools.some(s=>oldEffect.get(s.id)===id))){
      counter(p.record,'resampledSchool');
      if(attempt>=10)throw Error('未能生成可执行的百家组合');
      return choose(p,r,kind,stage,random,attempt+1);
    }
  }
  counter(p.record,kind);
  return res.id;
}
function promote(p,r,random) {
  const m=p.me;
  while(m.tier<5&&Math.max(m.body,m.exp)>=limits[m.tier]) {
    const body=m.body>=limits[m.tier];
    m.hp+=baseHp[m.tier+1]-baseHp[m.tier]+Number(body);
    m.tier++;
    deck.sync(p,catalog,random);
    if(p.expertMode||p.compareRelease)counter(p.record,(body?'bodyBreak':'expBreak')+m.tier);
    if(m.schools.some(t=>t.id===31049)){
      m.rolls++;m.exp=Math.max(0,m.exp-1);
      gain(p,draw(p,'any',random));
    }
    const id=choose(p,r,'fate',m.tier,random);
    if(m.schools.some(t=>t.id===4004)&&id&&id%10000!==6)m.rolls++;
    const held=m.hand.length;
    if(id)applyFate(p,id,random);
    if(p.guide&&id&&m.schools.some(t=>t.id===4017)){
      if(id%10000===150){
        m.exp=Math.max(0,m.exp-1);
        gain(p,draw(p,'sect',random,brandDraw().forced));
      }else m.rolls++;
    }
    if(p.limitAtReady&&(id===185||id===187)){
      if(m.hand.length!==held+1||m.hand.at(-1)!==(id===185?81:82))
        throw Error('突破专属牌未入手');
      counter(p.record,id===185?'grantHeart':'grantPalm');
      if(held>12)counter(p.record,id===185?'pendingHeart':'pendingPalm');
    }
    schoolRewards(p,r);
    if(p.dao&&catalog[p.dao].realm<=m.tier){gain(p,p.dao);p.dao=0;}
    counter(p.record,'break'+m.tier);
  }
}
function start(p,r) {
  const me=p.me;
  const random=rand(p.seed,p.seat,r,1);
  while(me.board.length<Math.min(8,r+2))me.board.push(0);
  p.round=r;
  p.startTier=me.tier;
  // 上限限制本轮能否发放，不能把既有 D 截断。开局按第一轮发放。
  me.rolls=budget({me,r:r-1,pool:{guide:p.guide}}).next;
  me.rolls+=refreshBalance(me.schools.map(x=>x.id),r);
  const kinds=deck.dealKinds(r);
  const deal=kind=>{
    const id=deck.deal(p,kind,random,catalog);
    if(!id)counter(p.record,'emptyPool');
    return id;
  };
  if(r===1){
    for(const kind of kinds)gain(p,deal(kind));
    if(p.expertMode||p.compareRelease)p.opening=me.hand.slice();
  }else{
    me.exp+=2;me.hp+=2;me.cap+=5;
    if(me.hand.length>12){me.exp+=kinds.length;counter(p.record,'overflow',kinds.length);}
    else for(const kind of kinds)gain(p,deal(kind),true);
  }
  if(p.schedule.includes(r)){
    const id=choose(p,r,'season',r,random);
    if(id)applySchool(p,id);
  }
  schoolRewards(p,r);
  if(r===4){
    const id=choose(p,r,'dao',r,random);
    if(id===27)gain(p,draw(p,'any',random));
    else if(id&&catalog[id].realm<=me.tier)gain(p,id);
    else if(id)p.dao=id;
  }
  if(r===15)me.exp++;
}
function legal(me,expertMode=false){
  const out={eat:[],roll:[],merge:[],mix:[]};
  if(expertMode)out.refine=[];
  const stock=possession(me);
  for(const id of new Set(me.hand)) {
    const c=catalog[id],count=stock.filter(x=>x===id).length;
    if(expertMode&&benefit.has(c.base))out.refine.push(id);
    if(count===1&&!benefit.has(c.base)&&!special.has(id)&&!special.has(c.base))out.roll.push(id);
    if(!c.k||!c.upgrade)continue;
    if(me.talents.includes(186)&&me.body>=3&&c.l===1&&me.hand.includes(c.upgrade))out.mix.push(id);
    if(count>1)out.merge.push(id);
    else if(c.l===1)out.eat.push(id);
  }
  return out;
}
function apply(p,op,allowed,random,rolls) {
  const {id,action:kind}=op;
  if(!allowed[kind]?.includes(id))throw Error('非法动作 '+kind);
  if(kind==='refine'&&p.expertMode){
    if(!settleBenefit(p,random,id))throw Error('收益丹没有可执行的目标');
    return true;
  }
  let fresh=0;
  if(kind==='roll') {
    const base=catalog[id].base;
    fresh=deck.draw(p,p.round===1?'sect':'any',random,catalog,rolls===0?'first':'later',null,base);
    if(!fresh)return false;
  }
  const next=change(bundle,p.me,kind,id,fresh);
  if(!next||next.body<0||next.rolls<0)throw Error('消耗超过库存');
  p.me=next;counter(p.record,kind);
  return true;
}
function strategy(p,r,n) {
  const stage=segment(r);
  if(p.decisions.at(-1)?.stage!==stage)p.decisions.push({stage,f:features(r,p.me,n),r});
}
async function prepare(p,r,prev,n,mode,actor,fast=true) {
  const random=rand(p.seed,p.seat,r,2);
  start(p,r);
  if(!p.expertMode)settleBenefit(p,random);
  promote(p,r,random);
  strategy(p,r,n);
  let phase=0,rolls=0,moves=0,intent=null;
  const recalled=new Set();
  let i=0;
  for(;i<80;i++){
    const lastTier=p.me.tier;
    promote(p,r,random);
    // 旧控制器沿用当时的自动炼化。新控制器只在模型提交这张收益丹后执行一次。
    if(!p.expertMode){
      settleBenefit(p,random);
      promote(p,r,random);
    }else if(p.me.tier!==lastTier)phase=2;
    const me=p.me,a=legal(me,p.expertMode);
    // 只有当前阵上可收回的单张能进入换吃比较。演练里也要先收牌再重读实际库存。
    let fromBoard=null;
    if(p.expertMode){
      const stock=possession(me);
      fromBoard=me.board.map(id=>{
        const c=catalog[id];
        if(!id||!c?.k||me.hand.length>=12||recalled.has(id)||benefit.has(c.base)||
           special.has(id)||special.has(c.base)||stock.indexOf(id)!==stock.lastIndexOf(id))return 0;
        return c.upgrade&&c.l===1?3:1;
      });
    }
    if(phase===0&&!a.eat.length&&!fromBoard?.includes(3)&&!a.merge.length&&!a.refine?.length){phase=2;continue;}
    const recheck=p.expertMode&&me.tier===5&&me.rolls>0&&(a.roll.length||fromBoard?.some(Boolean));
    if(phase===5&&!a.eat.length&&!a.refine?.length&&me.hand.length<=12&&!recheck)break;
    const q={canRecall:!!p.expertMode,fromBoard,r,me,prev,phase,history:p.history,allowed:a,fast,flexible:true,moves,spent:rolls,
             ...(p.expertMode?{intent}:{}),limitMs:0,pool:deck.visible(p,rolls),startTier:p.startTier};
    let op;
    try {
      op=await (p.selectAction||action)(bundle,q);
      if(p.expertMode)intent=op.objective||op.info?.objective||intent;
      if(p.onAction)p.onAction(q,op);
    }
    catch(err){
      if(err.message.includes('手牌超限')){counter(p.record,'unresolvedOverflow');break;}
      throw err;
    }
    if(op.action==='skip') {
      if(phase===0)phase=2;
      else if(phase===2)phase=4;
      else throw Error('错误跳过');
    }else if(op.action==='line'){
      const before=possession(me).sort().join();
      me.board=op.board;me.hand=op.hand;
      if(before!==possession(me).sort().join())throw Error('演练摆牌不守恒');
      phase=5;
    }else if(op.action==='recall'){
      const j=op.id-1,id=op.info?.card,purpose=op.info?.forAction;
      const ok=purpose==='eat'?phase===0||phase===2:purpose==='roll'&&(phase===2||phase===5&&me.tier===5)&&me.rolls>0;
      if(!ok||!id||me.board[j]!==id||!(fromBoard?.[j]&(purpose==='eat'?2:1))||me.hand.length>=12)
        throw new RangeError('收牌对象或操作条件与当前阵位不符');
      me.board[j]=0;me.hand.push(id);recalled.add(id);
      if(phase===5)phase=2;
    }else if(op.action==='move'){
      const k=Math.floor(op.id/100)-me.board.length,j=op.id%100;
      [me.board[j],me.hand[k]]=[me.hand[k],me.board[j]];
      moves++;
    }else if(op.action==='ready')break;
    else if(!apply(p,op,a,random,rolls))phase=4;
    else if(op.action==='roll'){
      rolls++;
      if(p.expertMode&&phase===5){
        counter(p.record,'postLineRoll');
        phase=2;
      }
    }
    else if(p.expertMode&&phase===5&&op.action==='refine')phase=2;
  }
  if(i>=80)throw Error('单轮决策未收敛');
  if(p.limitAtReady&&p.me.hand.length>12)throw Error('准备时仍超过手牌上限');
  if(!p.me.board.some(Boolean))throw Error('未上阵');
  const m=p.me;
  p.turns.push([r,m.life,m.tier,m.exp,m.body,m.rolls,rolls,m.hand.length,m.board.filter(Boolean).length]);
  p.history={r,hero:m.hero,job:m.job,hp:m.hp,body:m.body,cap:m.cap,
    life:m.life,tier:m.tier,exp:m.exp,board:m.board.slice(),hand:m.hand.slice(),rolls:m.rolls,
    talents:m.talents.slice(),schools:m.schools.slice()};
  // 下一轮只能看本轮已经公开的牌面；不包含他人手牌、换牌数和后续资源。
  p.nextPublic={hero:m.hero,job:m.job,exp:m.exp,tier:m.tier,board:m.board.slice(),hp:m.hp,body:m.body,
    cap:m.cap,life:m.life,talents:m.talents.slice(),schools:m.schools.map(t=>({...t,stateKnown:false}))};
}
module.exports={damage,rand,bundle,create,start,prepare,legal,apply,promote,settleBenefit,matrix,counter,
  applySchool,schoolRewards,refreshBalance,schoolPool,fateDraw,brandDraw,pathGifts};
