'use strict';
// 由原环境的卡表、境界阈值、合成和换牌状态转移抽出。没有模型读取或推理依赖。
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const raw=fs.readFileSync(require.resolve('../../data/catalog.json'));
const hash=createHash('sha256').update(raw).digest('hex');
const {cards,schema,patch}=JSON.parse(raw);
if(schema!==2||patch!=='1.8.10')throw Error('卡牌表版本错误');
if(cards[10000]?.base===0)for(let l=1;l<=3;l++){
  const id=286+10000*(l-1);
  if(cards[id]?.name==='普通攻击')cards[id]={...cards[10000],l,base:286,upgrade:null};
}
const bundle={cards,hash};
const wisdomTargets=new Set([82,10000048,10000047,10000038,10000039,10000108]);
const upgradeGoal=base=>wisdomTargets.has(base);
const limits=[0,9,21,36,55,Infinity];
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const possession=me=>[...me.board,...(me.hand||[])].filter(id=>id>0);
const baseHp=[0,40,45,52,62,75];
function rng(seed) {
  let s=seed>>>0;
  return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return (s+.5)/4294967296;};
}
// 花沁蕊的公开状态可能仍停在五行润养。桃枝如意已经出现时，上轮修为已含奖励。
function peachBonus(r,p){
  return r>=6&&p.hero===3000003&&Array.isArray(p.talents)&&!p.talents.includes(134)?1:0;
}
// 每次在剩余一级实体里等概率抽取，升级后离开候选池。这里计算至少一次命中核心的概率。
function upgradeChance(total,hits,n){
  if(!hits||!total||!n)return 0;
  if(n===1)return hits/total;
  let miss=1;
  for(let j=0;j<Math.min(total,n);j++)miss*=Math.max(0,total-hits-j)/(total-j);
  return 1-miss;
}
function consume(bundle,me,action,id,draw=0) {
  const hand=me.hand.slice(),board=me.board.slice(),next={...me,hand,board};
  const j=hand.indexOf(id);
  if(j<0)return null;
  hand.splice(j,1);
  if(action==='roll'){
    if(me.rolls<=0||draw<=0)return null;
    hand.push(draw);
    next.rolls--;
  }else if(action==='eat'){
    next.exp++;
  }else if(action==='merge'){
    const upgraded=bundle.cards[id]?.upgrade;
    if(!upgraded)return null;
    const placed=board.indexOf(id),k=hand.indexOf(id);
    if(placed>=0)board[placed]=upgraded;
    else if(k>=0)hand[k]=upgraded;
    else return null;
    // 普通合牌在演练中增加 1 修为。
    next.exp++;
  }else return null;
  return next;
}
function change(bundle,me,action,id,draw=0){
  if(action!=='mix')return consume(bundle,me,action,id,draw);
  const hand=me.hand.slice(),j=hand.indexOf(id);
  if(j<0)return null;
  hand.splice(j,1);
  const second=bundle.cards[id]?.upgrade,third=bundle.cards[second]?.upgrade;
  const k=hand.indexOf(second);
  if(!third||k<0||!me.talents?.includes(186)||me.body<3||me.tier<3)return null;
  hand[k]=third;
  return {...me,hand,board:me.board.slice(),body:me.body-3};
}
function segment(r){return r<=4?0:r<=10?1:2;}
function features(r,me,tally=8) {
  const target=me.tier<5?limits[me.tier]:55;
  return [Number(r<=4),Number(r>=5&&r<=10),Number(r>=11),me.tier/5,clamp(me.life,0,140)/100,
    clamp(me.rolls,0,30)/20,clamp(me.hand.length,0,15)/10,me.board.filter(Boolean).length/8,
    clamp(target-me.exp,-10,25)/20,clamp(target-me.body,-10,25)/20,
    clamp(me.cap-me.body,0,15)/10,Number(me.talents.includes(186)),tally/8];
}
module.exports={bundle,change,limits,baseHp,clamp,upgradeGoal,upgradeChance,rng,peachBonus,possession,segment,features};
