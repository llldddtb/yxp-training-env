'use strict';
// 仅作离线裁判。先按战前信息运行，再对照先手、战果、血差。
const fs=require('node:fs');
const {createGunzip,createGzip}=require('node:zlib');
const {createInterface}=require('node:readline');
const {once}=require('node:events');
const {matrix}=require('../src/battle/ji_duel.js');

function side(p,previous) {
  const s=p.start,b=s.permanentBuffTempDatas||{},f=s.talentTempDatas||{};
  if(s.FZJXCareers?.length)throw Error('副职兼修');
  const last=previous?.get(p.i);
  // 刚选天衍卜卦时不可能有上场保存值。后续战斗缺字段仍保留未知。
  const newOracle=last?.ok&&Array.isArray(last.start.xianMoStrategies)&&!last.start.xianMoStrategies.includes(7024);
  return {hero:p.hero,job:p.job,exp:s.exp??0,tier:s.level,life:p.life,
    hp:[0,40,45,52,62,75][s.level]+(s.extraMaxHp||0),body:b[10023]||0,cap:b[10024]||0,
    buffs:b,board:s.usedCards,talents:s.talents||[],growth:f[92]||0,infuse:f[133]||0,
    schools:(s.xianMoStrategies||[]).map(id=>({id,stateKnown:Number.isInteger(s.modes?.[id]),
      ...(id===3013&&typeof s.dragonUsed==='boolean'?{used:s.dragonUsed}:{}),
      temp:s.modes||{},
      battleBuffs:{10037:b[10037]??(id===7024&&newOracle?0:undefined),10045:b[10045],10047:b[10047]}}))};
}

async function replay(r,a,b,seed,joint=false,force=false,previous=null,profile='recorded') {
  if(!a?.ok||!b?.ok||[a.life,b.life].some(x=>!Number.isFinite(x)||x<0||!joint&&x===0))return {skip:'战前状态'};
  let cell;
  try{
    const me=side(a,previous),opp=side(b,previous);
    if(Array.isArray(a.start.ownHand))me.hand=a.start.ownHand;
    // 仅整桌裁判在定阵后可同时读取两份已核对的本人输入。不同步给任一席决策。
    if(joint&&Array.isArray(b.start.ownHand))opp.hand=b.start.ownHand;
    if(joint)for(const [input,p] of [[me,a],[opp,b]]){
      const forge=p.start.forgeEffect;
      if(profile==='recorded'&&r>=10&&Number.isInteger(forge)&&forge>=1&&forge<=6){
        const skill=input.schools.find(x=>x.id===30005&&x.stateKnown);
        if(skill)skill.forgeEffect=forge;
      }
      const learned=p.start.talentDatas?.[189]?.commonParams;
      if(Array.isArray(learned))input.swordplayCards=learned;
      const growth=p.start.talentTempDatas?.[92];
      if(Number.isSafeInteger(growth)&&growth>=0){
        // 仅补战前已累计的以战淬剑、澄心无影。地火锻心的固定加攻由出牌函数结算。
        const extra=p.start.xianMoStrategies?.some(id=>id===23043||id===31010);
        const bonus=extra?p.start.permanentBuffTempDatas?.[20088]??0:0;
        input.recordedGrowth=growth+bonus;
      }
      const slots=p.start.privateTalentDatas?.[199]?.commonParams;
      if(Array.isArray(slots)&&slots.length===3&&slots.every(i=>Number.isInteger(i)&&i>=0))
        input.vase=slots;
    }
    const result=await matrix({r,me,opp,tableSettlement:true,battleSeed:seed,
      ...(joint&&profile!=='baseline'?{replayVersion:'1.8.10',recordedInputs:profile==='recorded'}:{}),
      ...(force?{replayFirst:a.result.first}:{})});
    cell=result.values?.[0]?.[0];
  }catch(e){return {skip:'输入不支持',reason:e.message.slice(0,80)};}
  if(/is not defined|is not a function|Cannot read/.test(cell?.error))throw Error(cell.error);
  if(!cell?.branches?.length)return {skip:'裁判不支持',reason:cell?.error?.slice(0,70)};
  const order=cell.branches.findIndex(x=>x[0]===a.result.first);
  if(order<0&&joint&&!force){
    // 仅用于比较结算，保留先手不符的标志，不计作自主判先成功。
    const aligned=await replay(r,a,b,seed,true,true,previous,profile);
    return {...aligned,forced:true};
  }
  if(order<0)return {skip:'先手不符'};
  const v=cell.branches[order],s=cell.settlements[order];
  if(!s?.sides)throw Error('未读到双边结算');
  if(!v[4]||!['win','lose'].includes(v[1]))return {skip:'未决'};
  const win=v[1]==='win',diff=Math.abs(v[2]-v[3]);
  const exact=win===a.result.won&&diff===a.result.diff;
  return {exact,win,diff,actions:2*v[4]-Number(s.firstOnly),sides:s.sides,atLimit:s.atLimit,
    ...(s.random?{random:true}:{}),...(cell.assumptions?.length?{assumptions:cell.assumptions}:{}),
    conditional:!!(cell.assumptions?.length||cell.warnings?.length||!cell.det||cell.branches.length>1)};
}

async function* read(file) {
  for await(const line of createInterface({input:fs.createReadStream(file).pipe(createGunzip()),crlfDelay:Infinity}))
    yield JSON.parse(line);
}

function special(a) {
  // 只为核对战中直接改命、减伤、战后恢复而加跑，选择条件不看战果。
  return a.start.usedCards?.some(id=>[5000006,5010006,5020006,433,10433,20433,
    99000101,99010101,99020101,99000105,99010105,99020105,174,60,10060,20060,69,10069,20069].includes(id))
    ||a.start.xianMoStrategies?.includes(7121);
}
function affectsLife(a){
  // 梦·神来之笔可随机发动裂虚界元枪等。只标记需要裁判，不能假定已经触发。
  return special(a)||a.start.usedCards?.some(id=>id===341||id===10341);
}
async function main([data,output,count,mode,profile='recorded']) {
  if(!['baseline','version','recorded'].includes(profile))throw Error('复核口径无效');
  const joint=mode==='joint'||mode==='full';
  const needs=joint?affectsLife:special;
  const stream=fs.createWriteStream(output,{flags:'wx'}),zip=createGzip({level:2});
  zip.pipe(stream);
  const begin=Date.now();
  let done=0,calls=0;
  await matrix({warmup:true});
  // 复核一方打镜像时，镜像源同时按自己的正常对局结算。
  for await(const [gid,rounds] of read(data)){
    const records=[];
    let last=new Map();
    for(const {r,players} of rounds){
      const index=new Map(players.map(p=>[p.i,p]));
      const tied=players.filter(x=>x.life>0&&x.result.end<=0).length>1;
      for(const a of players){
        const b=index.get(a.j);
        if(!b)continue;
        if(mode!=='full'&&a.paired&&!(a.result.end<=0&&tied)&&!needs(a)&&!needs(b))continue;
        // 全战斗复算按重编席位选方向，绝不从实际输赢选择左方。
        if(a.paired&&(mode==='full'?a.i>b.i:a.result.won))continue;
        const seed=parseInt(gid.slice(0,7),16)+r*8+a.i;
        const now=await replay(r,a,b,seed,joint,false,joint?last:null,profile);
        const prior=a.paired||joint?null:await replay(r,a,last.get(a.j),seed);
        calls+=1+Number(!a.paired&&!joint)+Number(!!now.forced);
        records.push([r,a.i,now,prior]);
      }
      last=index;
    }
    if(!zip.write(JSON.stringify([gid,records])+'\n'))await once(zip,'drain');
    if(++done%500===0)process.stderr.write(done+' 桌，'+calls+' 次，'+Math.round((Date.now()-begin)/1000)+' 秒\n');
    if(+count&&done>=+count)break;
  }
  zip.end();await once(stream,'finish');
  process.stdout.write(JSON.stringify({done,calls,seconds:(Date.now()-begin)/1000})+'\n');
}
module.exports={read,special,affectsLife,replay};
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e);process.exitCode=1;});
