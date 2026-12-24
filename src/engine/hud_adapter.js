// 原生HUD适配：精确数据库阶段、实际手牌、每个先手分支单次模拟。
import {GameState,Player,ready as engineReady,guess_character,hasPlayerCounter} from './gamestate_full.js';
import {swogi} from './card_info.js';
import {stages,snapshot} from './database.js';
import {inferVase} from './vase_inference.js';
import {applyHundredSchools} from './hundred_schools.js';
import {inferFlagHand} from './season_cards.js';
import {observeBattle,observeOpening} from './battle_trace.js';
import {refinementEffect} from './refinements.js';
export {GameState,Player,swogi};
const normalize=name=>String(name||'').replace(/[•・]/g,'·').trim();
const realms=['炼气','筑基','金丹','元婴','化神'];
// 用户默认规则按卡牌境界判断；去等级编号同时覆盖同名升级及战斗中生成的牌。
const assumedSwordplayCards=[...new Set(stages.filter(s=>s.status!=='仅准备阶段'&&
  realms.indexOf(s.realm)>=2&&s.name.includes('剑')&&s.engine_id).map(s=>s.engine_id.slice(0,-1)))];
const learnedSwords=new Map(stages.filter(s=>s.engine_id&&s.name.includes('剑')&&s.gameId!=null)
  .map(s=>[Number(s.gameId),s.engine_id.slice(0,-1)]));
const index=new Map();
const byName=new Map();
for(const stage of stages) {
  const level=Number(stage.stage.match(/\d+/)?.[0])||realms.indexOf(stage.stage)+1;
  const key=`${normalize(stage.name)}@${level}`;
  if(index.has(key)&&(index.get(key).engine_id!==stage.engine_id||index.get(key).effect!==stage.effect)) throw Error('数据库阶段歧义：'+key);
  index.set(key,stage);
  if(!byName.has(stage.name))byName.set(stage.name,[]);
  byName.get(stage.name).push(stage);
}
const qiUpgradeCache=new Map();
function qiUpgradeUnit(name) {
  if(qiUpgradeCache.has(name))return qiUpgradeCache.get(name);
  const rows=byName.get(name)||[],values=rows.map(s=>({s,m:s.effect.match(/^灵气\+(\d+)(?:\n|$)/),level:Number(s.stage.match(/等级 (\d+)/)?.[1])}));
  let unit=0;
  if(values.length>1&&values.every(x=>x.m&&x.level)){
    values.sort((a,b)=>a.level-b.level);const first=values[0],last=values.at(-1);
    const gain=(Number(last.m[1])-Number(first.m[1]))/(last.level-first.level);
    if(gain>0&&values.every(x=>Number(x.m[1])-Number(first.m[1])===gain*(x.level-first.level)&&
      x.s.effect.replace(/^灵气\+\d+/,'灵气+#')===first.s.effect.replace(/^灵气\+\d+/,'灵气+#')&&
      swogi[x.s.engine_id].qi_cost===swogi[first.s.engine_id].qi_cost))unit=gain;
  }
  qiUpgradeCache.set(name,unit);return unit;
}
export function resolveStage(slot,allowPreparation=false) {
  if(slot?.ignored) return index.get('神秘种子@1');
  // 搜索生成的绝大多数牌名已经规范化。保留别名回退和每次阶段检查。
  let key=slot?`${slot.name}@${slot.level??slot.phase}`:'普通攻击@1';
  let stage=index.get(key);
  if(!stage&&slot) {
    key=`${normalize(slot.name)}@${slot.level??slot.phase}`;
    stage=index.get(key);
  }
  if(!stage) throw Error('未支持的卡牌或等级：'+key);
  if(stage.status==='仅准备阶段') {
    if(allowPreparation) return stage;
    throw Error('仅准备牌不能上阵：'+key);
  }
  if(typeof swogi[stage.engine_id]?.card_actions!=='function') throw Error('卡牌尚无执行实现：'+key);
  return stage;
}
export async function ready(){await engineReady;}
const descriptorCache=new Map();
export async function describeCards(slots) {
  await ready();
  return slots.map(slot=>{
    const s=resolveStage(slot);
    if(descriptorCache.has(s))return descriptorCache.get(s);
    const c=swogi[s.engine_id],effect=s.effect.replace(/\s/g,'');
    const meta={id:s.engine_id,marking:c.marking,realm:s.realm,layer:s.layer,retired:!!s.retiredSeason,effectText:effect,
      qiCost:c.qi_cost||0,addsQi:!!c.is_add_qi,opening:c.opening!==undefined||/开局：/.test(effect),
      agilityProducer:/身法\+|(?:加|获得)\d*身法/.test(effect),
      agilityGain:Number(s.effect.match(/(?:^|\n)身法\s*\+\s*(\d+)/)?.[1]||0),
      agilityPhysique:Number(effect.match(/体魄≥(\d+)[:：]身法\+/)?.[1]||0),
      conditionalAgility:Number(effect.match(/体魄≥\d+[:：]身法\+(\d+)/)?.[1]||0),
      agilityPerPhysique:Number(effect.match(/每有(\d+)体魄加1身法/)?.[1]||0),
      agilityCap:Number(effect.match(/身法[（(]上限(\d+)/)?.[1]||0),
      physiqueGain:Number(effect.match(/体魄\+(\d+)/)?.[1]||0),
      selfEntangle:Number(effect.match(/自身加(\d+)层[困捆]缚/)?.[1]||0),
      skipCount:Number(effect.match(/跳过自身下(\d+)张牌/)?.[1]||0),
      qiUpgradeUnit:qiUpgradeUnit(s.name),
      benefitAmplifier:/加防[、或].*生命.*多加/.test(effect),
      healing:/生命\+\d|恢复\d+生命/.test(effect),
      targetHpSensitive:/对方.*生命|敌方.*生命/.test(effect),
      ignoresSwordIntent:/不触发剑意/.test(effect),
      resourceReads:[['qi','灵气'],['def','防'],['star_power','星力'],['hexagram','卦象'],['force','气势'],['water_force','水势'],['agility','身法'],['physique','体魄']]
        .filter(([,word])=>new RegExp('(?:每有|每耗|耗尽|消耗)[^。；]*'+word).test(effect)).map(([key])=>key),
      qiSensitive:/每[^\n]*灵气|灵气[^\n]*(?:多|倍)|耗尽灵气|消耗\d+灵气/.test(s.effect),
      qiDisrupt:/对方[^\n]*灵气/.test(s.effect),
      orderSensitive:/跳过|倒转|替换|随机|复制|重复/.test(s.effect),
      skipsCards:/跳过/.test(effect),
      continuous:c.is_continuous||/持续(?:[（(]不可叠加[）)])?\s*[:：]/.test(s.effect),
      consumption:c.is_consumption||/(?:^|\n)消耗(?:$|\n)/.test(s.effect),
      element:['wood','fire','earth','metal','water'].find(x=>c[`is_${x}_spirit`])||null,
      elements:['wood','fire','earth','metal','water'].filter(x=>c[`is_${x}_spirit`]),
      circulation:s.name==='五行流转',activationChase:s.name==='混元无极阵',
      mitigation:/受到的攻击减|减伤/.test(s.effect),
      activates:/激活/.test(s.effect),guard:/获得\d+层护体/.test(s.effect),
      antiChase:/双方.*无法.*再次行动|对方.*无法.*再次行动|困缚|捆缚/.test(s.effect.replace(/自身[^\n]*[困捆]缚[^\n]*/g,'')),
      disrupt:/对方跳过|对方.*无法|双方.*无法|对方.*不能|封印|对方.*出牌顺序/.test(s.effect),
      verified:s.status==='可严格执行'};
    Object.freeze(meta.elements);Object.freeze(meta.resourceReads);
    descriptorCache.set(s,Object.freeze(meta));return meta;
  });
}
const rng=(state=20260920)=>{return()=>{state+=0x6D2B79F5;let t=state;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};};
const blankIntegration=()=>({appliedRuntimeTalents:[],representedByCards:[],unsupportedDirectTalents:[],ignoredNonCombatTalents:[],ignored:[],partial:false});
const fateNames=new Map();
for(const f of snapshot.fates) {
  if(!fateNames.has(f.name)) fateNames.set(f.name,[]);
  fateNames.get(f.name).push(f);
}
function applyTalents(player,talents,slots,{extra={},opponent=false}={}) {
  const report=blankIntegration();
  const active=(talents||[]).filter(t=>t?.detected);
  const hasAttain=active.some(t=>t.name==='Attain Qi');
  const isRuyi=t=>t.fateId===134||t.nameCn==='桃枝如意'||t.name==='Peach Branch Ruyi';
  const isInfuse=t=>t.fateId===133||t.nameCn==='五行润养'||t.name==='Five Elements Infuse';
  const hasRuyi=active.some(isRuyi);
  let handledInfuse=false;
  const handledDefaults=new Set();
  for(const t of active) {
    if([220,221,222,261,263,277,278,279,280].includes(t.fateId)){
      if(handledDefaults.has(t.fateId))continue;
      handledDefaults.add(t.fateId);
      if(t.fateId===220){
        player.cloud_rain=true;
        if(!player.hand_known)report.assumptions=[...(report.assumptions||[]),{kind:'兴云布雨',id:220,
          description:'手牌未公开，只按已知上阵云剑计算初始灵气'}];
      }
      if(t.fateId===221)player.dragon_chase=true;
      if(t.fateId===222)player.dragon_ascent=new Set(active.map(f=>f.fateId));
      if(t.fateId===261)player.spirit_wine=true;
      if(t.fateId===263)player.spirit_seal_bonus=true;
      if(t.fateId===277)player.spirit_tree=true;
      if(t.fateId===278)player.elements_united=true;
      if(t.fateId===279)player.formation_echo=true;
      if(t.fateId===280)player.twin_umbrella=true;
      report.appliedRuntimeTalents.push(t.nameCn||t.name);continue;
    }
    if([271,272].includes(t.fateId)){report.ignoredNonCombatTalents.push(t.nameCn||t.name);continue;}
    if([273,274,275].includes(t.fateId)){
      if(t.fateId===273)player.star_abyss=true;
      if(t.fateId===274)player.swift_talent=true;
      if(t.fateId===275)player.ancient_knowledge=true;
      report.appliedRuntimeTalents.push(t.nameCn||t.name);continue;
    }
    if(hasAttain&&t.name==='Mortal Body') continue;
    const wind=t.fateId===191||t.nameCn==='八方来风'||t.name==='Wind Rose';
    const fusion=t.fateId===192||t.nameCn==='剑招融汇'||t.name==="Chengyun's Fusion Style";
    if(wind||fusion) {
      const id=wind?191:192;
      if(handledDefaults.has(id)) continue;
      handledDefaults.add(id);
      if(wind) {
        const recorded=player.recorded_inputs&&player.hand_known;
        const n=recorded?player.hand_count:opponent&&extra.pilotHiddenHero?extra.pilotReserve:null;
        player.hand_speed_default=Number.isInteger(n)?1+Math.min(7,Math.max(0,n)):8;
        player.speed+=player.hand_speed_default;
        report.appliedRuntimeTalents.push('八方来风');
        if(!recorded)report.assumptions=[...(report.assumptions||[]),{kind:'八方来风默认速度',id,name:'八方来风',
          description:Number.isInteger(n)?'按预测留牌加速 '+player.hand_speed_default:'按用户指定默认速度+8，不改写修为或其它牌的手牌数量'}];
        continue;
      }
      if(opponent||player.recorded_inputs) {
        const actual=Array.isArray(extra.swordplayCards)?extra.swordplayCards.map(id=>learnedSwords.get(id)):[];
        if(actual.length&&actual.every(Boolean)){
          player.swordplay_talent_cards=[...new Set(actual)];
        }else{
          player.swordplay_talent_cards=assumedSwordplayCards.slice();
          report.assumptions=[...(report.assumptions||[]),{kind:'剑招融汇领悟牌推测',id,name:'剑招融汇',
            description:'缺少公开领悟名单，按金丹及以上名称含剑的牌估计'}];
        }
      }
    }
    if(isInfuse(t)||isRuyi(t)) {
      // 转换前后同一仙命只计一次；明确桃枝如意优先于计数和对手轮次推测。
      if(handledInfuse) continue;
      handledInfuse=true;
      let enabled=hasRuyi,source='已读取桃枝如意',count=null;
      if(!hasRuyi&&opponent&&!player.recorded_inputs) {
        if(!Number.isSafeInteger(player.round_number)||player.round_number<1) {report.ignored.push('五行润养：对手对局轮次未知');continue;}
        enabled=player.round_number>6;source='按用户指定轮次推测';
        report.assumptions=[...(report.assumptions||[]),{kind:'五行润养计数推测',id:133,name:'五行润养',round:player.round_number,
          description:enabled?'第7轮起按已完成、开局1护体模拟':'第1至6轮按未完成、无开局护体模拟'}];
      } else if(!hasRuyi) {
        count=extra.fiveElementsInfuseCount;
        if(!Number.isSafeInteger(count)||count<0) {report.ignored.push('五行润养：当前累计计数未读取');continue;}
        enabled=count>=15;source=extra.fiveElementsInfuseSource||'已提供当前计数';
      }
      if(enabled) player.peach_branch_ruyi_stacks+=1;
      report.appliedRuntimeTalents.push(enabled?'桃枝如意':'五行润养（尚未完成）');
      report.conditionalFates=[{id:133,count,active:enabled,source}];
      continue;
    }
    if(t.fateId===178||t.nameCn==='阴晴圆缺'||t.name==='The moon waxes and wanes') {
      if(!Number.isInteger(player.round_number)||player.round_number<=0) {report.ignored.push('阴晴圆缺：对局轮次未知');continue;}
      if(player.round_number%2===0) player.speed+=3;
      report.appliedRuntimeTalents.push('阴晴圆缺');continue;
    }
    // 角色仙命 193 的授牌已计入准备输入，战斗中的四类剑牌判定与天衍 108 相同。
    if(t.fateId===193){
      player.yeying_sword_formation=true;
      report.appliedRuntimeTalents.push('曳影剑阵');continue;
    }
    const evidence=fateNames.get(normalize(t.nameCn||t.name))||[];
    if(evidence.length&&evidence.every(f=>f.category==='仅准备阶段'&&f.classification_status.startsWith('已核对'))) {
      report.ignoredNonCombatTalents.push(t.name);continue;
    }
    // 同名仙命不能跨境界合并分类；已确认的抽牌效果已包含在战前输入中。
    if(t.simulationKind==='preparation-confirmed') {report.ignoredNonCombatTalents.push(t.name);continue;}
    if(t.simulationKind==='card-grant') {report.representedByCards.push(t.name);continue;}
    if(t.simulationKind==='non-combat-or-unsupported') {report.ignored.push('仙命战斗分类待核实：'+(t.nameCn||t.name||t.fateId));continue;}
    let key=typeof t.runtimeKey==='string'?t.runtimeKey.replaceAll('{n}',String(t.position||t.phase||'')):null;
    if(t.simulationKind==='transform'&&t.name==='Attain Qi') key='surge_of_qi_stacks';
    if(t.simulationKind==='transform'&&t.name==='Solitary Void Golden Scroll') {
      key='guxu_golden_book_stacks';
    }
    if(!key||!hasPlayerCounter(player,key)||/\{/.test(key)) {report.unsupportedDirectTalents.push(t.name||key);report.ignored.push('仙命未识别：'+(t.nameCn||t.name||t.fateId));}
    else {
      const value=t.stackOverride===undefined?1:Number(t.stackOverride);
      if(!Number.isFinite(value)||value<0) {report.ignored.push('仙命层数无效：'+t.name);continue;}
      player[key]+=value;
      report.appliedRuntimeTalents.push(t.name);
    }
  }
  const elements=['wood','fire','earth','metal','water'].filter(e=>player[`innate_${e}_stacks`]>0);
  if(elements.length>1) {
    for(const element of elements) player[`innate_${element}_stacks`]=0;
    player.innate_mark_stacks=0;report.ignored.push('先天五行种类冲突');
  }
  if(player.innate_mark_stacks>0&&!elements.length) {player.innate_mark_stacks=0;report.ignored.push('先天印记缺少先天五行种类');}
  report.partial=!!report.ignored.length;
  return report;
}
const handDependent=/手牌|留牌/;
// 协议给的是已累计的炼化效果值，不是卡牌等级或炼化次数，不能再乘等级数值。
const plantKinds={origin_herb_stacks:'life',shuttle_orchid_stacks:'damage',healing_chamomile_stacks:'regen',
  divine_power_grass_stacks:'increase_atk',flying_owl_reishi_stacks:'speed',toxic_purple_fern_stacks:'enemy_internal_injury',
  rock_herb_stacks:'def',fire_orchid_stacks:'enemy_max_hp',lose_power_grass_stacks:'enemy_decrease_atk',
  clear_chamomile_stacks:'hexproof',shadow_owl_reishi_stacks:'shadow_owl'};
function makePlayer(game,i,slots,state,talents,plants,hand,extra={}) {
  const p=game.players[i],selected=slots.map(s=>resolveStage(s));
  // 只有托管拿公开库存单独试摆时才将左侧按预测对象处理。实战我方仍要求明确手牌与仙命状态。
  const opponent=i===1||(!Array.isArray(hand)&&extra.pilotPublicTrial===true&&!!extra.pilotHiddenHero);
  p.replay1810=extra.tableSettlement===true&&extra.replayVersion==='1.8.10';
  p.recorded_inputs=p.replay1810&&extra.recordedInputs===true;
  Object.assign(p,{hp:state.hp,max_hp:state.maxHp,physique:state.physique,max_physique:state.maxPhysique,
    cultivation:state.cultivation,realm:state.realm??null,cards:selected.map(s=>s.engine_id),empty_slots:slots.map(s=>!s),ignored_slots:slots.map(s=>!!s?.ignored),
    hand_count:0,cloud_sword_hand_count:0,hand_cards:[],hand_known:Array.isArray(hand),
    spirit_cat_assume_max_hits:opponent&&!(p.recorded_inputs&&Array.isArray(hand)),
    round_number:extra.round||0,destiny:extra.destiny||0});
  // 客户端准备生命不含初始体魄；开局仅增加上限，不补血，也不触发治疗被动。
  if(extra.initialStatsBasis==='preparation') p.max_hp+=p.physique;
  if(hand?.includes(null)) throw Error('手牌不能包含空格');
  if(!Array.isArray(hand)&&selected.some((s,n)=>!slots[n]?.ignored&&handDependent.test(s.effect)&&!(opponent&&['灵猫乱剑','五行阵旗'].includes(s.name)))) throw Error((i?'对手':'我方')+'手牌未知，不能计算依赖手牌的卡牌');
  if(Array.isArray(hand)) {
    const held=hand.map(s=>resolveStage(s,true));
    p.hand_count=held.length;
    p.hand_cards=held.filter(s=>s.status!=='仅准备阶段').map(s=>s.engine_id);
    p.cloud_sword_hand_count=p.hand_cards.filter(id=>swogi[id].is_cloud_sword).length;
  }
  for(const [key,value] of Object.entries(plants||{})) {
    if(!plantKinds[key]||!Number.isSafeInteger(value)||value<0) throw Error('灵植状态无效：'+key);
    if(value) p.refinements.push({kind:plantKinds[key],amount:value});
    if(plantKinds[key]==='speed') p.speed+=value;
  }
  // 仅用于我方托管“现在炼化”这一条假设。实际已炼化效果仍取准备区输入。
  if(i===0&&extra.pilotRefine){
    const stage=snapshot.stages.find(s=>+s.gameId===extra.pilotRefine);
    if(!stage)throw Error('待炼化牌没有对应阶段');
    const effect=refinementEffect(stage);
    p.refinements.push(effect);
    if(effect.kind==='speed'||effect.kind==='dream_owl')p.speed+=effect.amount;
  }
  // 先天五行已有明确种类时始终使用实值。未知仅在托管情景中分开取样，不写回实战状态。
  const elements=['metal','water','wood','fire','earth'];
  const sample=extra.pilotSchoolSample;
  const hypothesize=Number.isInteger(sample)&&extra.hundredSchools?.some(x=>x.id===7028)&&
    !talents?.some(t=>/^innate_(metal|water|wood|fire|earth)_stacks$/.test(t.runtimeKey));
  if(hypothesize)p['innate_'+elements[sample%5]+'_stacks']=1;
  const integration=applyTalents(p,talents,slots,{extra,opponent});
  if(hypothesize)integration.assumptions=[...(integration.assumptions||[]),
    {kind:'先天五行未知，分情景估计',name:'天衍-先天印记',description:'本情景按'+'金水木火土'[sample%5]+'估计'}];
  // 离线输入不依赖任何训练权重，手牌未知时保留通用推测标记。
  const flagUnknown=opponent&&!Array.isArray(hand)&&selected.some((s,n)=>!slots[n]?.ignored&&s.name==='五行阵旗');
  if(flagUnknown){
    const inferred=inferFlagHand(selected.map((s,n)=>({...s,ignored:!!slots[n]?.ignored})),null);
    p.five_elements_flag_hand_cards=inferred.cards;
    integration.assumptions=[...(integration.assumptions||[]),inferred.assumption];
  }
  if(p.spirit_cat_assume_max_hits&&selected.some(s=>s.name==='灵猫乱剑')) integration.assumptions=[...(integration.assumptions||[]),{
    kind:'灵猫乱剑手牌推测',name:'灵猫乱剑',description:'按用户指定，对手本牌按最多追加3段模拟，不推测其它牌的手牌效果'}];
  // 托管仅为借牌效果传入一个情景目标，显式 null 代表此分支没有可用目标。
  const borrow=opponent&&extra.pilotHiddenHero&&!p.hand_known?extra.pilotSchoolTarget:undefined;
  const target=borrow?resolveStage(borrow,true):borrow;
  if(target&&(!target.engine_id||target.status==='仅准备阶段'))throw Error('借牌情景目标无法用于战斗');
  // 离线八席双方都是已锁定的参赛者。有明确回执的开关和刻纹槽位沿用本人的选择。
  const recorded=extra.tableSettlement===true&&extra.hundredSchools?.every(t=>t.stateKnown===true);
  integration.fateStrategies=applyHundredSchools(p,extra.hundredSchools,{opponent:opponent&&!recorded,sample,ignoreUnknown:true,borrow:target?.engine_id??target,
    retained:opponent&&extra.pilotHiddenHero?extra.pilotReserve:null,
    plan:opponent&&extra.pilotHiddenHero?extra.pilotSchoolPlan:null});
  if(integration.fateStrategies.assumptions.length) integration.assumptions=[...(integration.assumptions||[]),...integration.fateStrategies.assumptions];
  if(extra.swordGrowth!==null&&extra.swordGrowth!==undefined) {
    if(!Number.isSafeInteger(extra.swordGrowth)||extra.swordGrowth<0) throw Error('剑胚累计成长无效');
    p.clear_heart_sword_growth=extra.swordGrowth;
  } else if(selected.some(s=>s.name==='澄心剑胚')) throw Error((i?'对手':'我方')+'剑胚累计成长未读取');
  const needsVase=selected.some(s=>s.name==='五行忘忧梦')||p.five_elements_pure_vase_stacks>0||p.vase_second_element_stacks>0||p.vase_count_elements_stacks>0;
  if(needsVase&&!Array.isArray(extra.vase)) {
    if(i&&extra.allowVaseInference) {
      const inferred=inferVase(p,selected,swogi,stages,null);
      p.five_elements_pure_vase_cards=inferred.cards;
      integration.assumptions=[...(integration.assumptions||[]),inferred.assumption];
    } else {
      p.five_elements_pure_vase_stacks=0;p.vase_second_element_stacks=0;p.vase_count_elements_stacks=0;
      integration.ignored.push('玉瓶仙命：玉瓶槽位未知');
    }
  }
  if(Array.isArray(extra.vase)) {
    if(extra.vase.length>3) throw Error('玉瓶不能超过三个槽位');
    p.five_elements_pure_vase_cards=extra.vase.map(c=>c?resolveStage(c,true).engine_id:null);
  }
  p.character=state.character||guess_character(p);
  p.side_job=state.sideJob||null;
  return integration;
}
function setup(slots,options) {
  const g=new GameState(undefined,undefined,options.searchOnly===true);
  // 手工模拟仍用原始随机流。托管对照可以显式指定同一情景共用的种子。
  const seed=options.extra?.pilotSeed;
  if(seed!==undefined&&(!Number.isInteger(seed)||seed<0||seed>0xffffffff))throw Error('模拟种子无效');
  g.random=rng(seed);
  g.log=()=>{};
  const real=options.mode==='matchup';
  if(options.extra?.tableSettlement&&real)g.tableSettlement=true;
  const a=makePlayer(g,0,slots,options.playerState,options.talents,options.plantStacks,options.hand,options.extra);
  // 单人场也按真实血线结算。没有预测时使用同等生命的中性对手，不能用超大血量延长战斗。
  const target=options.extra?.pilotTarget||options.playerState;
  const hp=target.hp,maxHp=target.maxHp??hp;
  if(!real&&(!Number.isSafeInteger(hp)||hp<=0||!Number.isSafeInteger(maxHp)||maxHp<hp))throw Error('木桩生命或上限无效');
  const dummy={hp,maxHp,physique:0,maxPhysique:0,cultivation:0};
  const oppSlots=real?options.opponentSlots:Array(slots.length).fill({ignored:true,name:'内部木桩',level:1});
  const b=makePlayer(g,1,oppSlots,real?options.opponentState:dummy,real?options.opponentTalents:[],real?options.opponentPlantStacks:{},real?options.opponentHand:[],options.opponentExtra);
  if(real&&Number.isInteger(options.extra?.pilotRemoval))
    g.pilotRemoval={owner:g.players[0],index:options.extra.pilotRemoval};
  return {g,a,b,real};
}
function initiative(g,i) {
  const p=g.players[i];let speed=p.speed;
  if(p.elements_united||g.get_n_different_five_elements(i)===1) for(let n=2;n<=5;n++) speed+=(n+1)*p[`p${n}_concentrated_element_stacks`];
  return p.cultivation+speed;
}
function run(slots,options,meFirst,{g,a,b,real}) {
  const initialPhysique=g.players[0].physique;
  // 记录实际执行依赖，覆盖仙命、复制牌和随机生成牌，避免靠卡名白名单漏判。
  const inputDependencies={hand:[0,1].map(i=>(!!g.players[i].fate_strategies?.has(29)&&!g.players[i].strategy_assumed_hand?.has(29))||
    (g.players[i].hundred_schools?.has(29001)&&g.players[i].hand_known)),cultivation:[false,false]};
  if(!options.searchOnly)g.players.forEach((player,index)=>{
    for(const key of ['hand_count','cloud_sword_hand_count','hand_cards','hand_known','cultivation']) {
      let value=player[key];
      const group=key==='cultivation'?'cultivation':'hand';
      Object.defineProperty(player,key,{configurable:true,enumerable:true,
        get(){inputDependencies[group][index]=true;return value;},set(next){value=next;}});
    }
  });
  // 先手与开局结算保持一致，结束后恢复“我方始终索引0”。
  if(!meFirst) g.players.reverse();
  g.start_of_game_setup();
  if(!meFirst) g.players.reverse();
  if(options.lastStandSecond) g.players[meFirst?1:0].can_last_stand=1;
  const trace=options.tacticalAnalysis?observeBattle(g,options.evaluationTrace,options.mechanicAnalysis):null;
  const practice=!real&&options.extra?.pilotOpening===2&&options.extra?.pilotPractice;
  const opening=options.extra?.pilotOpening?observeOpening(g,options.extra.pilotOpening===2,!!real||!!practice,!real&&!!options.extra.pilotPublicTrial):null;
  if(practice){
    const target=g.players[1];
    if(practice==='collect'){
      // 离线只记录我方向木桩打出的实际分段，回合内所有追击归同一动。
      const record=g.observePilotHit;
      g.observePilotHit=(from,to,dmg,block)=>{
        record(from,to,dmg,block);
        const own=opening.curve.frames.at(-1)?.[0];
        if(own&&to===target&&from!==target&&dmg>0)(own.hits??=[]).push(dmg);
      };
    }else{
      if(!Array.isArray(practice)||practice.length>12||practice.some(a=>!Array.isArray(a)||a.length>64||
          a.some(n=>!Number.isSafeInteger(n)||n<1||n>10000)))throw Error('木桩攻击序列无效');
      g.practiceAttack=p=>{
        if(p!==target)return;
        // 统一按普通攻击结算，给雷系、掌系等判断提供中性来源，不往牌库加入新牌。
        const previous=p.currently_triggering_card_id;
        p.currently_triggering_card_id='601011';
        try{
          for(const dmg of practice[p.hundred_turn-1]||[]){
            g.atk(dmg);
            if(g.check_for_death())break;
          }
        }finally{p.currently_triggering_card_id=previous;}
      };
    }
  }
  if(options.continueAfterDefeat) {
    const check=g.check_for_death;let finished=false;
    // 仅用于独立的血量展示推演；首次真实终局后不再因死亡中断出牌。
    g.check_for_death=function(){
      if(finished)return false;
      const ended=check.call(this);
      if(ended){finished=true;this.game_over=false;return false;}
      return ended;
    };
  }
  // 匿名节奏画像与单独的阵尾复核需要完整观察窗。靶子归零后补回原上限，我方死亡仍会终止。
  let refill=0;
  if(!real&&options.extra?.pilotCycleWindow&&!practice){
    const target=g.players[1],check=g.check_for_death;
    g.check_for_death=function(){
      if(target.hp<=0&&target.max_hp>0){
        refill+=target.max_hp-target.hp;
        target.hp=target.max_hp;
      }
      return check.call(this);
    };
  }
  const dealt=[],taken=[],myHpSeries=[],oppHpSeries=[],actionHpSeries=[];
  // 天梯整场最多 64 次单方行动。每次从回合开始计，追击和额外出牌不再加动。
  // 短程评估与展示续算不产生上限胜负。
  const limit=real&&!options.continueAfterDefeat?32:64;
  let endTurn=null,lastActionCount=0,atLimit=false;
  for(let turn=0;turn<Math.min(limit,options.maxTurns||limit);turn++) {
    refill=0;
    const beforeMe=g.players[0].hp,beforeOpp=g.players[1].hp;
    const actionHp=options.captureActionHp?[]:null;
    lastActionCount=0;
    for(let action=0;action<2;action++) {
      const who=meFirst?action:1-action;
      if(g.game_over) break;
      lastActionCount++;
      trace?.begin(turn+1,who);
      if(who) g.players.reverse();
      try {g.sim_turn();} finally {if(who)g.players.reverse();}
      trace?.end();
      if(options.captureActionHp)actionHp.push(g.players.map(p=>p.hp));
    }
    if(options.captureActionHp)actionHpSeries.push({afterFirst:actionHp[0],afterSecond:actionHp[1]});
    dealt.push(Math.max(0,beforeOpp-g.players[1].hp+refill));taken.push(Math.max(0,beforeMe-g.players[0].hp));
    myHpSeries.push(g.players[0].hp);oppHpSeries.push(g.players[1].hp);
    // 第四阶段空桩比较只旁听动末状态，追击中的多张牌合并为同一动。
    if(!real&&opening&&options.extra?.pilotOrderReserve){
      const p=g.players[0];
      (opening.reserves??=[]).push([p.def,p.guard_up,p.qi,p.agility,p.force_of_water,
        p.increase_atk,p.physique,p.max_hp,-p.internal_injury]);
    }
    atLimit=real&&!options.continueAfterDefeat&&!g.game_over&&turn+1===limit&&lastActionCount===2;
    if(g.game_over||atLimit){endTurn=turn+1;break;}
  }
  const [p,q]=g.players;
  if(opening&&g.pilotRemoval?.probabilities)opening.removal=g.pilotRemoval.probabilities;
  if(opening&&g.pilotRemoval?.limited)opening.removalLimited=true;
  // 死战后可能双方均为负血：剩余生命高者胜，相同则本场先手胜。
  const outcome=!real||endTurn===null?'undecided':p.hp===q.hp?(meFirst?'win':'lose'):p.hp>q.hp?'win':'lose';
  // 战后结算单独输出，不给本战的万玄、百杀或斩杀时点追补数值。
  let afterSchool;
  if(real&&outcome!=='undecided'&&(p.hundred_schools?.has(7121)||p.hundred_roll_reward)){
    const layers=p.hundred_schools?.has(7121)?g.get_debuff_count(0):0;
    afterSchool={layers,body:Math.max(0,Math.min(p.max_physique-p.physique,Math.floor(layers/2))),
      life:Number(layers>=10),rolls:p.hundred_roll_reward||0};
  }
  // 仅整桌离线裁判取这组数值。按实际发动后的状态结算，不能见到慈念曲就减伤。
  const settlement=options.extra?.tableSettlement&&real?[p,q].map((who,i)=>({
    destiny:who.destiny,kindness:who.kindness_tune_stacks,exp:who.cultivation,
    animalCost:who.tableAnimalCost||0,
    rolls:who.hundred_roll_reward||0,
    layers:who.hundred_schools?.has(7121)?g.get_debuff_count(i):0
  })):null;
  return {...(atLimit?{atLimit}:{}),...(settlement?{settlement}:{}),...(afterSchool?{afterSchool}:{}),dealt,taken,myHpSeries,oppHpSeries,endTurn,stoppedAfterFirst:endTurn!==null&&lastActionCount===1,
    outcome,myHp:p.hp,oppHp:q.hp,myMaxHp:p.max_hp,oppMaxHp:q.max_hp,
    myPhysique:p.physique,myMaxPhysique:p.max_physique,myPhysiqueGain:Math.max(0,p.physique-initialPhysique),
    oppPhysique:q.physique,oppMaxPhysique:q.max_physique,
    ...(trace?{tactical:trace.result()}:{}),
    ...(opening?{opening}:{}),
    ...(options.captureActionHp?{actionHpSeries}:{}),
    usedRandomness:g.used_randomness,talentIntegration:a,opponentTalentIntegration:b,inputDependencies};
}
const cumulative=values=>{let n=0;return values.map(x=>n+=x);};
export async function simulate(slots,options={}) {
  await ready();
  try {
    // 判先时已创建完整双方状态。首个分支直接使用，另一分支必须独立初始化。
    const prepared=setup(slots,options),{g}=prepared,scores=g.players.map((_,i)=>initiative(g,i));
    const initiativeBonus=scores.map((score,i)=>score-g.players[i].cultivation);
    const automatic=options.mode!=='matchup'?'me-first':scores[0]>scores[1]?'me-first':scores[0]<scores[1]?'opp-first':'tied';
    const override=options.turnOrderOverride||'auto';
    if(!['auto','me-first','opp-first'].includes(override)) throw Error('手动先后手参数无效');
    const practice=options.mode==='solo'&&options.extra?.pilotOpening===2&&Array.isArray(options.extra.pilotPractice);
    const turnOrder=(!practice&&options.mode!=='matchup')||override==='auto'?automatic:override;
    // 手动只覆盖行动次序，不改写修为，也不删除同修为的后手最后一击资格。
    options={...options,lastStandSecond:automatic==='tied'};
    const orders=turnOrder==='tied'?[true,false]:[turnOrder!=='opp-first'];
    const runs=orders.map((order,i)=>run(slots,options,order,i?setup(slots,options):prepared)),first=runs[0];
    globalThis.__YISIM_LAST_RUN_COUNT=runs.length;
    const average=key=>runs.length===1?first[key].map(Math.round):Array.from({length:Math.max(...runs.map(r=>r[key].length))},(_,i)=>Math.round(runs.reduce((sum,r)=>sum+(r[key][i]??(key.endsWith('HpSeries')?r[key].at(-1):0)??0),0)/runs.length));
    const damage=average('dealt'),received=average('taken'),totals=cumulative(damage);
    // 每次 run 都创建独立轨迹，补充分支号无需再复制每次出牌的全部字段。
    const traceRows=key=>{
      const rows=first.tactical[key]||[];
      for(const row of rows)row.branch=0;
      if(runs.length===1)return rows;
      const other=runs[1].tactical[key]||[];
      for(const row of other)row.branch=1;
      return rows.concat(other);
    };
    const outcomes=new Set(runs.map(r=>r.outcome));
    return {...first,turnOrder,turnOrderOverride:override,lastStandSecond:options.lastStandSecond,initiative:scores,
      ...(first.tactical?{tactical:{...first.tactical,
        events:traceRows('events'),recoveries:traceRows('recoveries'),
        turns:traceRows('turns'),skips:traceRows('skips'),
        minHp:Math.min(...runs.map(r=>r.tactical.minHp)),
        finishAction:Math.max(...runs.map(r=>r.tactical.finishAction)),
        deadCirculations:Math.max(...runs.map(r=>r.tactical.deadCirculations)),
        wastedChases:Math.max(...runs.map(r=>r.tactical.wastedChases))}}:{}),
      inputDependencies:{hand:[0,1].map(i=>runs.some(r=>r.inputDependencies.hand[i])),
        cultivation:[0,1].map(i=>runs.some(r=>r.inputDependencies.cultivation[i])),
        initiativeBonus},
      outcome:outcomes.size===1?first.outcome:'mixed',sampleCount:runs.length,
      orderBranches:runs.map((r,i)=>({turnOrder:orders[i]?'me-first':'opp-first',outcome:r.outcome,
        myHp:r.myHp,oppHp:r.oppHp,myHpSeries:r.myHpSeries,oppHpSeries:r.oppHpSeries,endTurn:r.endTurn,stoppedAfterFirst:r.stoppedAfterFirst,
        ...(r.settlement?{random:!!r.usedRandomness}:{}),
        ...(r.atLimit?{atLimit:true}:{}),...(r.settlement?{settlement:r.settlement}:{}),
        ...(r.afterSchool?{afterSchool:r.afterSchool}:{}),myPhysique:r.myPhysique,myMaxPhysique:r.myMaxPhysique,myPhysiqueGain:r.myPhysiqueGain,
        oppPhysique:r.oppPhysique,oppMaxPhysique:r.oppMaxPhysique,
        ...(r.opening?{opening:r.opening}:{}),
        ...(r.actionHpSeries?{actionHpSeries:r.actionHpSeries}:{})})),
      deterministic:runs.every(r=>!r.usedRandomness)&&outcomes.size===1,
      first8Turns:totals[Math.min(7,totals.length-1)]||0,cumulativeDamage:totals,cumulativeTaken:cumulative(received),
      myHpSeries:average('myHpSeries'),oppHpSeries:average('oppHpSeries'),
      verdict:{winRate:runs.filter(r=>r.outcome==='win').length/runs.length},
      databaseSha256:snapshot.databaseSha256,activeSeason:snapshot.activeSeason,seasonUpdateSha256:snapshot.seasonUpdateSha256,
      maintenanceUpdateSha256:snapshot.maintenanceUpdateSha256,clientUpdateSha256:snapshot.clientUpdateSha256,error:null};
  } catch(e) {return {error:e.message||String(e)};}
}
