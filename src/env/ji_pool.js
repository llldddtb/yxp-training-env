'use strict';
// 各堆按累计加入量选堆，抽牌、删牌只改变余量。仅模拟本人牌池，不依赖对手或隐藏牌序。
const {draws,dan}=require('./ji_catalog.js');
const {clamp}=require('./core.js');
const snapshot=require('../engine/database_snapshot.json');
const schools=new Map(snapshot.hundredSchools.fates.map(x=>[x.id,x]));
// 牌面文本可能在“置换”与冒号之间换行。双用途牌也可按置换处理，但不混入普通删牌规则。
const replacement=new Set(snapshot.stages.filter(x=>/(?:^|\n)\s*置换\s*[：:]/.test(x.effect)).map(x=>+x.gameId));
const special=new Set(snapshot.stages.filter(x=>/^置换\s*[：:]/.test(x.effect?.trim())).map(x=>+x.gameId));
const chanceCard=id=>id>=99000001&&id<=99050003&&id%10000>=1&&id%10000<=3&&special.has(id);
const base=(bundle,id)=>bundle.cards[id]?.base??id;
function put(book,id,n,g,tier){
  let entry=book.cards.get(id);
  if(!entry)book.cards.set(id,entry={id,g,tier,added:0,n:0,drawn:0,removed:0,bias:false});
  entry.n+=n;
  entry.added+=n;
}
function draw(book,id){
  const card=book.cards.get(id);
  if(!card||!card.n){book.partial=true;return;}
  card.n--;card.drawn++;card.bias=false;card.confirmed=false;
}
function remove(card,season=true){
  if(!card||special.has(card.id))return 0;
  const n=Math.min(card.n,card.g===0&&season?3:2);
  card.n-=n;
  card.removed+=n;
  if(n){card.bias=true;card.confirmed=false;}
  return n;
}
function firstDraw(q){
  return q.pool?q.pool.first??null:q.spent===0?true:q.spent>0?false:null;
}
// 演练与实战共用目录的初始张数。洗髓丹、锻体玄丹、悟道丹各 3 张，不能按境界覆盖。
function initialCards(bundle,r,_guide=false,spec=dan){
  return draws(bundle,r,5,null,spec);
}
function ledger(bundle,q,spec=dan) {
  const {r,me,pool}=q;
  const book={cards:new Map(),tier:me.tier,partial:pool?.partial??true,
    ...(pool?.ladderEstimate===true?{ladderEstimate:true}:{}),
    first:firstDraw(q),
    season:snapshot.activeSeason==='百家之道',shuffle:0};
  // 全部基础牌先建档。是否已解锁分别按发牌前、突破后的境界判断。
  for(const [id,n] of initialCards(bundle,r,pool?.guide===true,spec)){
    const c=bundle.cards[id];
    put(book,id,n,c.sect===spec.sect?0:1,c.realm);
  }
  for(const {id,counters} of me.schools||[]){
    // 境界之道仅记录累计使用次数时，无法还原优先换牌的剩余次数。
    if(id===25012&&counters?.[id]>0)book.partial=true;
    const x=schools.get(id);
    if(!x||!x.effect.includes('牌池'))continue;
    const named=x.effect.match(/牌池中加入(\d+)张([^。；，]+)/);
    const card=x.params?.[0];
    if(named&&bundle.cards[card]?.name===named[2]&&bundle.cards[card].engine)
      put(book,card,+named[1],0,bundle.cards[card].realm);
    else if(id===16002){
      for(const [key,c] of Object.entries(bundle.cards)){
        if(c.l===1&&c.realm===5&&c.engine&&!c.sect&&[2,3,5,6,8,9].includes(Math.floor(+key/1000000))&&
            Math.floor(+key/1000000)!==spec.profession&&+key%1000000>=1&&+key%1000000<=15)
          put(book,+key,4,1,5);
      }
    }else book.partial=true;
  }
  if(me.talents?.some(id=>id%10000===188))book.partial=true;
  for(const [type,a,b,c,d] of pool?.events||[]){
    if(type==='tier'){
      book.shuffle++;
      for(const x of book.cards.values())x.bias=false;
    }else if(type==='roll'){
      const out=book.cards.get(base(bundle,c));
      if(!out||special.has(c)||special.has(out.id)){book.partial=true;continue;}
      remove(out,book.season);
      if(d)draw(book,base(bundle,d));else book.partial=true;
    }else if(type==='deal'){
      const entries=c.map(i=>book.cards.get(i));
      const correct=entries.every(x=>x&&x.tier<=b)&&entries.filter(x=>x.g===0).length>=(a===1?5:2)
        &&(a===1||entries.some(x=>x.g===1));
      if(correct)for(const i of c)draw(book,i);
      else book.partial=true;
    }else if(type==='counts'){
      // 服务端按基础编号给出当前绝对余量。只更新本次出现的键，已扣过的事件不再二次扣除。
      for(const [id,n] of Object.entries(a)){
        const key=base(bundle,+id),card=bundle.cards[key];
        if(!Number.isSafeInteger(n)||n<0)continue;
        // 不为已退池的牌虚构基础张数。仅本轮本人牌库明确报出正余额，才补入这个编号。
        if(!book.cards.has(key)&&n>0&&b===r&&card?.sect===spec.sect&&card.engine&&card.realm){
          put(book,key,n,0,card.realm);
          book.partial=true;
        }
        const x=book.cards.get(key);
        if(!x)continue;
        if(n>x.added)x.added=n;
        x.n=n;
        x.confirmed=b===r;
      }
    }else if(type==='draw')draw(book,base(bundle,a));
    else if(type==='add'&&b>0&&bundle.cards[a])put(book,a,b,c,d);
    // 获得、复制、炼化、合牌不另扣库存。
  }
  return book;
}
function reroll(tier,realm,n,mode) {
  if(realm>=tier||tier<=1)return {cross:false,p:0};
  if(mode==='first'&&(tier<=3||realm<=2))return {cross:true,p:1};
  const divisor=mode==='deal'?[0,1,512,1024,2048,4096][tier]:tier===2?512:1024;
  return {cross:false,p:Math.min(1,n/divisor)};
}
// 离线天梯估计。仅用项目已有的半数重抽对照修正化神普通发牌和续换。
// 这不是实机公布的概率。总结口径、实战默认值、首换和指定抽牌均保留原规则。
function ladderReroll(tier,realm,n,mode){
  if(tier===5&&realm<tier&&(mode==='deal'||mode==='later'))return {cross:false,p:.5};
  return reroll(tier,realm,n,mode);
}
// 在未知顺序可交换的前提下，对本次“从前往后删除 k 张 X”精确计算删后前两位的联合概率。
// 不是删完再洗牌。重复删牌等未观测历史仍有位置偏差，不能据此宣称知道真实牌序。
function topPair(total,copies,k){
  const run=n=>{
    if(n>copies||n>total)return 0;
    let p=1;
    for(let i=0;i<n;i++)p*=(copies-i)/(total-i);
    return p;
  };
  const x=run(k+1),xx=run(k+2);
  const yx=total>k+1?x*(k+1)*(total-copies)/(total-k-1):0;
  return {x,xx,xy:x-xx,yx,yy:Math.max(0,1-x-yx)};
}
function distribution(book,out=0,mode='later',forced=null,tier=book.tier) {
  const piles=[[],[]],added=[0,0],size=[0,0];
  let deletion=null;
  for(let x of book.cards.values()){
    if(x.tier>tier)continue;
    if(x.id===out){
      x={...x};
      const k=remove(x,book.season);
      if(k&&x.n)deletion={k,x};
    }
    added[x.g]+=x.added;
    if(x.n>0){piles[x.g].push(x);size[x.g]+=x.n;}
  }
  if(!size[0]&&!size[1])return [];
  if(forced!=null&&!size[forced])return [];
  const sect=forced!=null?Number(forced===0):!size[1]?1:!size[0]?0:added[0]/(added[0]+added[1]);
  const share=[sect,1-sect],cross=[0,0],rows=[];
  for(const g of [0,1]){
    const m=size[g];
    if(!m)continue;
    const use=deletion?.x.g===g&&m>deletion.x.n&&m>1;
    const pair=use?topPair(m+deletion.k,deletion.x.n+deletion.k,deletion.k):null;
    const other=use?m-deletion.x.n:m;
    let same=0,rx=0,ry=0;
    const group=[];
    for(const c of piles[g]){
      const isX=use&&c.id===out;
      const p=use?(isX?pair.x:(1-pair.x)*c.n/other):c.n/m;
      const retry=(book.ladderEstimate?ladderReroll:reroll)(tier,c.tier,m,mode);
      const again=retry.p*(retry.cross?share[g]:1);
      if(retry.cross)cross[1-g]+=share[g]*p*retry.p*share[1-g];
      same+=p*again;
      if(isX)rx=again;else ry+=again*c.n/other;
      group.push({c,p,isX,again,keep:p*(1-retry.p)});
    }
    for(const {c,p,isX,again,keep} of group){
      // 第一次被退回的牌随机插回，可位于顶端。若首张不回到顶端，下一张是原先的第二张。
      let second=p*same;
      if(use){
        const otherRate=other>1?(ry*other-again)/(other-1):0;
        const joint=isX?pair.xx*rx+pair.yx*ry:
          c.n/other*(pair.xy*rx+pair.yy*otherRate);
        second=(p*again+(m-1)*joint)/m;
      }
      rows.push([c.id,share[g]*(keep+second),g,p]);
    }
  }
  return rows.map(([id,p,g,front])=>[id,p+cross[g]*front]).filter(x=>x[1]>1e-15);
}
function removalScore(book,id){
  const x=book.cards.get(id);
  if(!x||special.has(id))return 0;
  if(x.g===1)return Number(x.n>0)+Number(x.tier>=3)+.01*x.n;
  if(!x.n)return .1;
  const b=book.tier<5?0:x.tier===5?1.65:x.tier<=2&&book.first===true?-1.4:0;
  return 10+(!x.bias&&!book.partial?10:0)+x.n+b;
}
function income(r,season=true){
  if(r<=9)return 3;
  if(season&&r>=13||r>=20)return 6;
  return r>=15?5:4;
}
function budget(q){
  const {r,me}=q;
  const schools=new Map((me.schools||[]).map(x=>[x.id,x]));
  const extra=(me.talents||[]).reduce((n,id,i)=>n+(id%10000===6?6+2*clamp(id>=10000?Math.floor(id/10000):i-1,0,3):0),0);
  let cap=25+extra-12*Number(schools.has(2009))+10*Number(schools.has(16002));
  if(me.tier>=3)cap+=6*Number(schools.has(24002))+9*Number(schools.has(25005));
  if(schools.has(4004))cap=1+extra;
  // 主动使用的效果不能只因选过就计入。缺少已用次数时不主动为恢复发放而换牌。
  if(schools.has(22002)){
    const times=schools.get(22002).counters?.[22002];
    const used=schools.get(22002).used??(Number.isInteger(times)?times>0:null);
    if(typeof used!=='boolean')cap=null;
    else if(used)cap+=10;
  }
  if(schools.has(18001)){
    const times=schools.get(18001).uses;
    if(!Number.isInteger(times)||times<0||times>3)cap=null;
    else if(cap!=null)cap+=5*times;
  }
  // 本人当前回执能直接给出含仙命修正的上限。缺字段时才采用本地规则。
  if(Number.isSafeInteger(q.pool?.cap)&&q.pool.cap>0)cap=q.pool.cap;
  if(schools.has(23037))cap=null;
  // 离线普通演练的换牌次数固定按本批百家之道天梯回执。
  const season=q.pool?.guide===true||snapshot.activeSeason==='百家之道';
  const gain=i=>income(i,season)+Number(schools.has(4004))+2*Number(schools.has(23075)&&me.life<=50);
  const carry=n=>schools.has(23059)?n+Math.min(3,Math.floor(n/10)):n;
  // 用户确认的是发放条件。等于上限照发，超过上限保留原数且本轮不加，不能截断库存。
  const advance=(n,i)=>carry(n)+(cap==null||carry(n)<=cap?gain(i):0);
  let overflow=0;
  if(cap!=null)while(overflow<me.rolls&&carry(me.rolls-overflow)>cap)overflow++;
  // 倒推第十轮结束不超限的最大留换数。每轮先核对额外结转，再加发放，不能用停发后的数反推。
  let ceiling=cap;
  if(cap!=null&&r>=5&&r<=10&&me.tier<5){
    for(let i=10;i>r;i--){
      const limit=Math.max(0,ceiling-gain(i));
      ceiling=limit;
      while(ceiling>0&&carry(ceiling)>limit)ceiling--;
    }
    return {cap,grant:gain(r+1),overflow,next:advance(me.rolls,r+1),ceiling};
  }
  return {cap,grant:gain(r+1),overflow,next:advance(me.rolls,r+1)};
}
// 每条路径只复制发生变化的牌库项。首换跨堆只在真实的第一次计算，续换按更新后的余量重算。
function nextBook(book,out,received){
  const next={...book,first:false,cards:new Map(book.cards)};
  for(const id of new Set([out,received])){
    const row=book.cards.get(id);
    if(row)next.cards.set(id,{...row});
  }
  remove(next.cards.get(out),book.season);
  if(!next.cards.get(received)?.n)return null;
  draw(next,received);
  return next;
}
module.exports={nextBook,firstDraw,initialCards,ledger,remove,draw,reroll,ladderReroll,topPair,distribution,removalScore,budget,income,special,replacement,chanceCard};
