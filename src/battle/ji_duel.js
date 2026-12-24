'use strict';
// 战斗脚本的诊断输出与父进程的应答通道分开，避免个别效果打印空行干扰下一次决策。
// 只处理本地策略发来的候选矩阵。引擎未识别的效果不能当作零收益或胜局。
const {handle, engine} = require('./simulate.js');
const rules = require('../engine/database_snapshot.json');
const fateMap = require('../../data/fate_talent_map.json');
const stages = new Map();
// 实机有些融合材料也使用普通牌控件。按游戏编号只排除已核实的仅准备阶段，手牌仍保留。
const materials=new Set(rules.stages.filter(s=>s.gameId>0&&s.status==='仅准备阶段').map(s=>+s.gameId));
const preparationOnly=id=>materials.has(+id);
const realms = ['炼气','筑基','金丹','元婴','化神'];
const jobs = [null,'el','fu','mu','pa','fm','pm','ft'];
for(const stage of rules.stages) {
  const level=Number(stage.stage.match(/等级 (\d+)/)?.[1])||realms.indexOf(stage.stage)+1;
  if(stage.gameId!=null && level>0) stages.set(+stage.gameId,{name:stage.name,level,faceKnown:true});
}
for(let k=0;k<3;k++)if(stages.has(10000*k))stages.set(286+10000*k,stages.get(10000*k));
const plants={10008:'origin_herb_stacks',10009:'shuttle_orchid_stacks',10010:'healing_chamomile_stacks',
  10011:'divine_power_grass_stacks',10012:'flying_owl_reishi_stacks',10013:'toxic_purple_fern_stacks',
  10014:'rock_herb_stacks',10017:'fire_orchid_stacks',10018:'lose_power_grass_stacks',
  10019:'clear_chamomile_stacks',10020:'shadow_owl_reishi_stacks'};
function card(id) {
  if(id===0) return null;
  if(!stages.has(id)) throw Error('卡牌未映射 '+id);
  return stages.get(id);
}
function talents(ids,round) {
  if(!Array.isArray(ids)||!ids.length) throw Error('缺少仙命');
  return ids.map((id,i)=>{
    const meta=fateMap[id];
    if(!meta||meta.simulationKind==='unsupported'||meta.phases) throw Error('仙命未映射 '+id);
    const tier=Math.floor(id/10000)+2;
    return {detected:true,fateId:id,position:i+1,phase:meta.runtimeKey?.includes('{n}')?tier:i+1,
      name:meta.name,nameCn:meta.nameCn,grantedCardBaseIds:meta.grantedCardBaseIds||[],
      simulationKind:id===191?'user-default':meta.simulationKind,runtimeKey:meta.runtimeKey?.replace('{n}',tier),
      ...(meta.stackSource==='round_minus_1'?{stackOverride:round-1}:{}),
      ...('stackValue' in meta?{stackOverride:meta.stackValue}:{})};
  });
}

function player(p,r,estimateOpponent=false) {
  const sect=Math.floor(p.hero/1000000), num=p.hero%1000000;
  if(sect<1||sect>4||num<1||num>6||!Number.isInteger(num)) throw Error('角色未映射');
  if(!Number.isInteger(p.tier)||p.tier<1||p.tier>5) throw Error('境界未确认');
  if(p.blocked) throw Error(p.blocked);
  const smith=p.talents?.includes(92)?require('./ji_sword.js').swordGrowth(r,p):null;
  // 仅预测对手时借用推荐模拟的玉瓶规则。我方、严格裁判、明确空瓶和可见的真实槽位均不推测。
  if(p.vase!=null&&!Array.isArray(p.vase))throw Error('玉瓶槽位格式无效');
  const extra={round:r,destiny:p.life,initialStatsBasis:'preparation',
    allowVaseInference:estimateOpponent===true&&!Array.isArray(p.vase),
    ...(estimateOpponent===true?{pilotHiddenHero:p.hero}:{}),
    swordplayCards:estimateOpponent&&p.hero===1000006?p.swordplayCards:undefined,
    ...(p.schools?.some(x=>[30005,7028,16024].includes(x.id))?{pilotSchoolSample:r}:{}),
    hundredSchools:p.schools??[],swordGrowth:smith?.value??p.growth,fiveElementsInfuseCount:p.infuse,
    vase:Array.isArray(p.vase)?p.vase.map(card):undefined};
  if(p.talents?.includes(199)&&!Array.isArray(extra.vase)&&!extra.allowVaseInference) throw Error('玉瓶状态缺失');
  // 只替换托管对手的战斗效果。修为已在预测分布中移动，不能在引擎里再加一次。
  const peach=estimateOpponent===true&&!!require('../env/core.js').peachBonus(r,p);
  const ids=peach?[134,...p.talents.filter(id=>id!==133)]:p.talents;
  return {peach,board:p.board.map(card),hand:Array.isArray(p.hand)?p.hand.map(card):null,
    growthUncertain:p.growthUncertain??smith?.uncertain??false,
    deckSlots:p.board.length,talents:talents(ids,r),extra,
    plantStacks:estimateOpponent===true?{}:Object.fromEntries(Object.entries(plants).filter(([i])=>p.buffs?.[i]).map(([i,k])=>[k,p.buffs[i]])),
    playerState:{hp:p.hp,maxHp:Math.max(p.hp,p.maxHp??p.hp),physique:p.body,maxPhysique:p.cap,cultivation:p.exp,
      character:['','sw','he','fe','dx'][sect]+num,sideJob:jobs[p.job]||null,realm:p.tier}};
}
function move(p,o) {
  if(!o) return p;
  const out={...p,playerState:{...p.playerState}};
  if(o.board) {
    if(o.board.length!==p.deckSlots) throw Error('候选槽位数量变化');
    out.board=o.board.map(card);
  }
  if(o.hand) out.hand=o.hand.map(card);
  if(p.extra.pilotHiddenHero&&o.schoolPlan)out.extra={...p.extra,pilotSchoolPlan:o.schoolPlan};
  if(p.extra.pilotHiddenHero&&out.hand==null&&Number.isInteger(o.schoolTarget))
    out.extra={...out.extra,pilotSchoolTarget:o.schoolTarget?card(o.schoolTarget):null};
  if(p.extra.pilotHiddenHero&&out.hand==null&&Number.isSafeInteger(o.held))
    out.extra={...out.extra,pilotReserve:o.held};
  // 只在模型明确构造的对照情景中假设对手关闭已知的天灵之音。手动推荐与其余仙命的默认假设不变。
  if(o.noSharedQi&&p.extra.hundredSchools.some(s=>s.id===1001)){
    out.extra={...out.extra,hundredSchools:p.extra.hundredSchools.filter(s=>s.id!==1001)};
    out.noSharedQi=true;
  }
  if(o.growth!=null){
    out.extra={...out.extra,swordGrowth:o.growth};
    out.growthUncertain=!!o.growthUncertain;
  }
  // 仅预测对手的突破情景可以补入推断仙命。真实裁判一律使用来报的仙命列表。
  if(o.rise&&p.extra.pilotHiddenHero&&o.tier<=5&&p.playerState.realm+1===o.tier&&p.talents.length===p.playerState.realm)
    out.talents=talents([...p.talents.map(t=>t.fateId),o.rise],p.extra.round);
  if(o.exp!=null) out.playerState.cultivation=o.exp;
  if(p.extra.pilotHiddenHero&&(o.owlSpeed===1||o.owlSpeed===2))
    out.plantStacks={...out.plantStacks,flying_owl_reishi_stacks:o.owlSpeed};
  if(o.hp!=null) {out.playerState.hp=o.hp;out.playerState.maxHp=Math.max(o.hp,o.maxHp??o.hp);}
  if(o.tier!=null) out.playerState.realm=o.tier;
  if(o.body!=null) out.playerState.physique=o.body;
  if(o.cap!=null) out.playerState.maxPhysique=o.cap;
  return out;
}

// 只报告实际进入对战分支的局部假设。相同卡组也可能因顺序不同，推断出不同的玉瓶或阵旗。
function opponentNotes(integration){
  const notes=[];
  for(const a of integration?.assumptions||[]){
    const origin=a.corrected?'（按天梯修正）':'';
    if(a.kind==='五行校正回退')notes.push(a.description);
    else if(a.kind==='opponent-vase')notes.push((a.element?'玉瓶首格按'+a.element+'灵（'+a.card+'），另两格按空':
      '玉瓶首格按无额外五行激活估算，未确认空瓶')+origin);
    else if(a.kind==='五行阵旗手牌推测'){
      const names=a.cards.map(t=>t.name+t.level+'级');
      if(!names.some(x=>x.includes('灵阵')))names.push('无可触发灵阵');
      if(!names.some(x=>x.includes('灵印')))names.push('无可触发灵印');
      notes.push('五行阵旗按'+names.join('、')+'，仅用于阵旗，阵受旗等级限制，印只在偶数格触发'+origin);
    }
    else if(a.kind==='灵猫乱剑手牌推测')notes.push('灵猫乱剑按最多追加3段');
    else if(['对手手牌天衍','兴云布雨','八方来风默认速度','变招之音手牌速度','对手刻纹槽位','对手仙命借牌',
      '对手主动仙命','五行润养计数推测','剑招融汇领悟牌推测'].includes(a.kind)&&a.description)
      notes.push((a.name||a.kind)+'（'+a.description+'）');
  }
  return notes;
}
function estimatedEffects(cells){
  const notes=cells.filter(t=>!t?.error&&t?.branches?.length&&t.branches.every(b=>['win','lose'].includes(b[1])))
    .flatMap(t=>t.opponentNotes||[]);
  return [...new Set(notes)];
}

async function fight(r,left,right,trace=false,probe=null) {
  const y=await handle({...left,opponent:right,mode:'matchup',kind:'simulate',context:{round:r,season:10},
    turnOrderOverride:left.extra.replayOrder,
    tacticalAnalysis:trace},!probe);
  if(y.error) return {error:y.error};
  if(y.ignored?.length) return {error:y.ignored.join('、')};
  const assumptions=right.noSharedQi?['对手天灵之音关闭的对照情景']:[];
  if([left,right].some(p=>p.growthUncertain&&p.board.some(x=>x?.name==='澄心剑胚')))
    assumptions.push('天衍铸剑师取得轮次未知');
  for(const f of [y.talentIntegration,y.opponentTalentIntegration]) {
    for(const x of [...(f?.assumptions||[]),...(f?.fateStrategies?.assumptions||[])])
      assumptions.push(x.kind||x.name||'未确定状态');
  }
  // 多种负面并存时，固定随机数换不掉默认的众数。托管按实际分支概率复判，不改变手动推荐。
  const runs=[],weights=[];
  for(const b of y.orderBranches){
    const probs=b.opening?.removal||[1];
    for(const [i,p] of probs.entries()){
      let run=b;
      if(i){
        const other=await handle({...left,opponent:right,mode:'matchup',kind:'simulate',context:{round:r,season:10},
          turnOrderOverride:b.turnOrder,extra:{...left.extra,pilotRemoval:i}},true);
        if(other.error||other.ignored?.length)return {error:other.error||other.ignored.join('、')};
        run=other.orderBranches[0];
        if(run?.turnOrder!==b.turnOrder||run.opening?.removal?.join()!==probs.join())
          return {error:'负面清除复评分支无法对齐'};
      }
      runs.push(run);weights.push(p/y.orderBranches.length);
    }
  }
  const expanded=runs.length!==y.orderBranches.length;
  // 只有开启引擎的输入依赖跟踪，且所有先后手分支都没读过我方手牌，才可共享本次战果。
  if(probe&&!expanded&&y.inputDependencies?.hand?.[0]===false)probe.independent=true;
  const notes=opponentNotes(y.opponentTalentIntegration);
  for(const kind of ['先天五行未知，分情景估计','铸剑效果未知，分情景估计']){
    if(assumptions.includes(kind))notes.push(kind);
  }
  if(right.peach)notes.push('花沁蕊第6轮起按润养完成估计，预测修为加1、开局1护体');
  return {order:y.turnOrder,det:y.deterministic,assumptions,warnings:y.warnings||[],
    ...(trace&&y.tactical?{tactical:y.tactical}:{}),
    ...(notes.length?{opponentNotes:notes}:{}),
    ...(left.extra.tableSettlement?{settlements:runs.map(b=>({sides:b.settlement,firstOnly:b.stoppedAfterFirst,atLimit:!!b.atLimit,random:b.random}))}:{}),
    ...(runs.some(b=>b.afterSchool)?{afterSchool:runs.map(b=>b.afterSchool||null)}:{}),
    ...(expanded?{branchWeights:weights}:{}),
    ...(runs[0]?.opening?.bodyTrace?{bodyTrace:runs.map(b=>b.opening?.bodyTrace)}:{}),
    ...(runs.some(b=>b.opening?.removalLimited)?{removalLimited:true}:{}),
    branches:runs.map(b=>[b.turnOrder==='me-first',b.outcome,b.myHp,b.oppHp,b.endTurn,b.myPhysiqueGain,
      b.myPhysique+(b.afterSchool?.body||0),b.oppPhysique,b.myMaxPhysique,b.oppMaxPhysique])};
}
function scenarioSeed(r,i){
  return (Math.imul(r,0x9e3779b1)+Math.imul(i+1,0x85ebca6b))>>>0;
}
async function matrix(q,repeat=null,orderTrial=null) {
  if(q.warmup) {await (await engine).ready(); return {ok:true};}
  const start=performance.now(),r=q.r,me=player(q.me,r,q.estimateLeft===true),opp=player(q.opp,r,q.estimateOpponent===true);
  if(q.estimateLeft===true)me.extra.pilotPublicTrial=true;
  if(q.tableSettlement===true)me.extra.tableSettlement=opp.extra.tableSettlement=true;
  // 只有整桌裁判可以指定历史版本和同时使用双方本人回执，普通预测继续使用既有假设。
  if(q.tableSettlement===true&&q.replayVersion==='1.8.10'){
    for(const [input,side] of [[q.me,me],[q.opp,opp]]){
      side.extra.replayVersion=q.replayVersion;
      if(q.recordedInputs===true){
        side.extra.recordedInputs=true;
        side.extra.swordplayCards=input.swordplayCards;
        if(Number.isSafeInteger(input.recordedGrowth)){
          side.extra.swordGrowth=input.recordedGrowth;
          side.growthUncertain=false;
        }
      }
    }
  }
  // 仅供摆牌内部对照。外部请求不能覆盖正式对阵的先后手。
  if(typeof orderTrial==='boolean')me.extra.replayOrder=orderTrial?'me-first':'opp-first';
  if(q.tableSettlement===true&&typeof q.replayFirst==='boolean')
    me.extra.replayOrder=q.replayFirst?'me-first':'opp-first';
  if(q.debuffRisk&&q.observe&&q.me.tier===5)me.extra.pilotRemoval=0;
  const lines=q.lines||[null],scenarios=q.scenarios||[null];
  if(!Number.isInteger(r)||r<1||lines.length*scenarios.length>1024) throw Error('请求范围异常');
  const values=[];
  // 仅供同批换吃对照。每个敌阵、随机种子、己方修为与牌序分别处理，不跨请求保存。
  const shared=new Map();
  if(q.sharedBoards&&!q.observe&&!q.hudTrace&&!repeat&&q.estimateOpponent&&Number.isInteger(q.scenarioOffset)){
    for(const line of lines){
      if(!line?.board||!Array.isArray(line.hand)||!Number.isInteger(line.exp)||
          Object.keys(line).some(k=>!['board','hand','exp'].includes(k)))continue;
      const id=line.exp+'/'+line.board.join();
      shared.set(id,shared.has(id)?(shared.get(id)||[]):null);
    }
  }
  for(const x of lines) {
    const row=[];
    const common=shared.size&&x?.board&&Array.isArray(x.hand)&&Object.keys(x).every(k=>['board','hand','exp'].includes(k))?
      shared.get(x.exp+'/'+x.board.join()):null;
    for(const [index,y] of scenarios.entries()) {
      if(q.limitMs&&performance.now()-start>q.limitMs){
        // 补充试阵超时不丢弃已算完的整组原候选。未算完一行不能拿来比较。
        if(q.required>0&&values.length>=q.required)return {values,partial:true,ms:Math.round(performance.now()-start)};
        return {error:'整组复评超过时限'};
      }
      // 预测情景之间错开随机数，对同一情景的不同摆法使用相同的随机流。
      let left=move(me,x);
      if(x?.ownSchools){
        if(!q.observe||x.ownSchools.length!==me.extra.hundredSchools.length||
          x.ownSchools.some((t,j)=>t.id!==me.extra.hundredSchools[j].id))
          throw Error('开关复评不可新增或替换仙命');
        left={...left,extra:{...left.extra,hundredSchools:x.ownSchools}};
      }
      if(x?.refineId){
        const held=q.me.hand?.slice(),at=held?.indexOf(x.refineId);
        if(!(at>=0))throw Error('炼化假设缺少实际持牌');
        held.splice(at,1);
        if(held.sort().join()!==x.hand?.slice().sort().join())throw Error('炼化假设与余牌不符');
        left={...left,extra:{...left.extra,pilotRefine:x.refineId}};
      }
      const seed=q.battleSeed??(q.estimateOpponent&&Number.isInteger(q.scenarioOffset)?
        scenarioSeed(r,q.scenarioOffset+index):null);
      if(seed!=null)left={...left,extra:{...left.extra,pilotSeed:seed}};
      try {
        if(common?.[index]){row.push(common[index]);continue;}
        let right=move(opp,y);
        // 同一个敌阵下，所有候选共用仙命随机情景。双方各自取样。
        if(left.extra.pilotSchoolSample!=null||right.extra.pilotSchoolSample!=null){
          const n=(q.scenarioOffset??0)+index;
          if(left.extra.pilotSchoolSample!=null)left={...left,extra:{...left.extra,pilotSchoolSample:r+n}};
          if(right.extra.pilotSchoolSample!=null)right={...right,extra:{...right.extra,pilotSchoolSample:r+1+Math.floor(n/4)+n}};
        }
        // 使用两个实际传入引擎的完整对象。相同卡序但速度、场外效果、种子或位置不同都必须重算。
        const key=repeat&&seed!=null?JSON.stringify([r,left,right,!!q.hudTrace]):null;
        if(key&&repeat.cells.has(key)){
          row.push(repeat.cells.get(key));repeat.hits++;
        }else{
          const probe=common?{}:null;
          const cell=await fight(r,left,right,!!q.hudTrace,probe);
          if(probe?.independent&&cell.branches?.length)common[index]=cell;
          if(key&&!cell.error&&cell.branches?.length){
            const cells=repeat.cells;
            if(cells.size>=2048)cells.delete(cells.keys().next().value);
            cells.set(key,cell);
          }
          row.push(cell);
        }
      }
      catch(err){row.push({error:err.message});}
    }
    values.push(row);
  }
  return {values,ms:Math.round(performance.now()-start)};
}
module.exports={matrix,preparationOnly,player,move,estimatedEffects,scenarioSeed};
