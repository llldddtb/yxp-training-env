'use strict';
// 百家之道澄心剑胚。累计值只含「铸剑师」战后成长；剑锋、剑纹、凝铸和心法交由战斗引擎分别处理。
const has=(p,id)=>p.schools?.some(s=>s.id===id)||p.picks?.includes(id);
function swordGrowth(r,p,asOf=r){
  if(!Number.isInteger(r)||r<1||!Number.isInteger(asOf)||asOf<1||asOf>r)return null;
  const talents=p.talents||[];
  const read=Number.isSafeInteger(p.growth)&&p.growth>=0&&(p.growth>0||asOf===1||!talents.includes(92));
  if(read&&asOf===r)return {value:p.growth,source:'已读',uncertain:false};
  // 命途共鸣可给其他角色剑胚。没有铸剑师时不能凭一张角色牌补上该仙命。
  if(!talents.includes(92))return null;
  const faster=has(p,7134),uncapped=faster||has(p,7012)||has(p,23043);
  const cover=n=>uncapped?n:Math.min(18,n);
  if(read){
    const value=p.growth+(r-asOf)*(faster?2:1);
    return {value:Math.max(p.growth,cover(value)),source:'上轮累计递推',uncertain:false};
  }
  // 没有累计值才按轮次重建。训练桌首次公开天衍的中位轮次是 7，绝不追溯翻倍。
  const when=p.smithSince;
  const known=Number.isInteger(when)&&when>=1&&when<=asOf;
  const start=faster?(known?when:Math.min(asOf,7)):r;
  return {value:cover(r-1+Math.max(0,r-start)),source:faster&&!known?'估计天衍生效轮次':'按轮次和仙命推断',
    uncertain:!!faster&&!known};
}
function nextSword(r,prev){
  if(!prev?.talents?.includes(92)||r<=1)return {};
  const x=swordGrowth(r,prev,r-1);
  return x?{growth:x.value,growthSource:x.source,growthUncertain:x.uncertain}:{};
}
module.exports={swordGrowth,nextSword};
