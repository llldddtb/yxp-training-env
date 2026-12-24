// 天衍单独接入，不与普通仙命编号混用；支持范围必须逐项可见。
import {snapshot} from './database.js';
import {swogi,STICK_STANCE} from './card_info.js';

const cardRows=new Map(snapshot.stages.filter(s=>s.engine_id).map(s=>[s.engine_id,s]));
export const strategyCard=id=>cardRows.get(id)||{name:'',effect:''};
// 1.8.10 两张牌的原始耗血都为 2。费用、瞬影跳牌和耗血触发统一查询，避免改写现行快照。
export function battleHpCost(p,id) {
  if(p.replay1810&&(id.startsWith('14412')||id.startsWith('N418_')))return 2;
  return swogi[id].hp_cost;
}
export const strategyOnce=(p,key,limit=1)=>{
  const used=p.strategy_counts[key]||0;
  if(used>=limit) return false;
  p.strategy_counts[key]=used+1;return true;
};

const rows=new Map(snapshot.fates.filter(f=>f.id.startsWith('season-fate-fate-strategy-'))
  .map(f=>[Number(f.id.match(/strategy-(\d+)/)[1]),f]));
const mapped={138:['mark_of_wood_spirit_stacks',1],
  309:['vase_second_element_stacks',1],417:['vase_count_elements_stacks',1],338:['guxu_golden_book_stacks',1]};
const implemented=new Set([27,29,33,36,39,84,89,100,101,102,103,131,133,137,140,143,146,148,151,161,163,164,166,
  324,333,336,340,344,348,384,397,407,409,431,437,...Object.keys(mapped).map(Number),
  20,298,319,379,380,320,381,382,321,97,322,387,323,109,325,108,326,394,327,395,396,342,
  398,120,121,331,436,399,126,329,330,402,332,404,405,128,135,408,411,412,147,345,416,310,
  334,149,152,153,347,423,160,424,427,428,335,349,429,430,337,432]);
const switches=new Set([151,164,398,399,437]);
// 已逐条核对：这些效果只改变准备阶段选择、持牌、永久属性或下轮收益。
const preparation=new Set([1,2,3,4,5,6,7,9,10,11,12,13,14,15,16,17,18,19,21,22,23,24,25,28,
  30,31,34,35,37,38,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,
  63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,85,86,87,88,90,91,92,93,
  95,96,98,99,104,105,106,107,110,112,113,114,115,116,117,118,119,122,123,124,125,
  129,130,132,134,136,139,141,142,144,145,150,154,155,156,157,158,159,162,165,
  259,260,264,265,266,267,268,269,270,271,272,273,274,296,299,300,301,303,304,305,306,
  167,168,339,341,343,346,350,351,352,353,354,355,356,358,383,386,389,390,391,392,400,401,403,406,410,415,418,420,433]);
// 只认可明确的准备发牌/融汇公式；先排除混合战斗规则，不能凭“战斗效果”标签缺失就忽略。
const preparationText=f=>!/(?:战斗开始|每场战斗开始|视作|也可生效|每次使用|每当获得|每次激活|攻击时|战斗中|加体魄时|持续效果)/.test(f.effect)
  && /^(?:牌池中(?:额外)?加入|可在手牌中根据公式合成融汇牌|道韵预感必然包含|选择时减\d+修为|到达第?\d+轮后[：，]|到达元婴期后)/.test(f.effect);
export function strategySupport() {
  return [...rows].map(([id,row])=>({id,name:row.name,effect:row.effect,
    status:implemented.has(id)?'已接入':preparation.has(id)||preparationText(row)?'准备阶段已反映': '尚未接入'}));
}
export const hasStrategy=(p,id)=>(p.fate_strategies?.has(id)||false)&&!p.hundred_deferred_effects?.has(id);
export function applyStrategies(p,choices=[],{opponent=false,ignoreUnknown=false}={}) {
  if(!Array.isArray(choices)) throw Error('天衍列表无效');
  p.fate_strategies=new Set();p.strategy_counts={};p.strategy_disabled=new Set();p.strategy_buffs={};
  p.strategy_assumed_hand=new Set();
  const report={applied:[],preparation:[],disabled:[],assumptions:[],ignored:[]},seen=new Set();
  for(const choice of choices) {
    const {id}=choice||{};
    const problem=!Number.isSafeInteger(id)||seen.has(id)?'天衍编号无效或重复：'+id:
      !rows.has(id)?'天衍未收录：'+id:
      [20,298].includes(id)&&(!Number.isSafeInteger(choice.battleBuffs?.[id===20?10045:10047]??0)||(choice.battleBuffs?.[id===20?10045:10047]??0)<0||!Number.isSafeInteger(choice.counters?.[id]??0)||(choice.counters?.[id]??0)<0)?'主动天衍状态无效：'+rows.get(id).name:
      id===126&&(!Number.isSafeInteger(choice.battleBuffs?.[10037])||choice.battleBuffs[10037]<0||choice.battleBuffs[10037]>(p.hundred_schools?.has(7024)?6:4))?'天衍卜卦缺少上场保存卦象':
      [27,29,384].includes(id)&&!p.hand_known&&!opponent?rows.get(id).name+'缺少实际手牌':
      id===131&&!['wood','fire','earth','metal','water'].some(e=>p[`innate_${e}_stacks`]>0)?'天衍先天印记缺少先天五行种类':null;
    if(problem) {if(ignoreUnknown){report.ignored.push(problem);continue;}throw Error(problem);}
    if(!Number.isSafeInteger(id)||seen.has(id)) throw Error('天衍编号无效或重复：'+id);
    seen.add(id);const row=rows.get(id);
    if(!row) throw Error('天衍未收录：'+id);
    if(choice.enabled===false&&switches.has(id)) {
      p.strategy_disabled.add(id);report.disabled.push(row.name);
      if(id!==151) continue; // 灵香缭绕的开关只禁用辟邪，治疗仍然生效。
    }
    if(preparation.has(id)||preparationText(row)) {report.preparation.push(row.name);continue;}
    if(!implemented.has(id)) {
      if(ignoreUnknown) {report.ignored.push('天衍尚未接入：'+row.name);continue;}
      throw Error('天衍尚未接入：'+row.name+'（'+id+'）');
    }
    if(switches.has(id)&&choice.stateKnown===false) report.assumptions.push({kind:'天衍开关',id,name:row.name,
      description:'快照未提供开关状态，本次按默认开启模拟'});
    p.fate_strategies.add(id);report.applied.push(row.name);
    // 只对已选天衍作局部假设，绝不篡改手牌数或补造云剑手牌。
    if(opponent&&!p.hand_known&&[27,29,384].includes(id)) {
      p.strategy_assumed_hand.add(id);
      report.assumptions.push({kind:'对手手牌天衍',id,name:row.name,
        description:id===384?'手牌未公开，按上限3灵气模拟':'手牌未公开，按满足本天衍条件模拟'});
    }
    if(id===126) {
      const saved=choice.battleBuffs?.[10037];
      if(!Number.isSafeInteger(saved)||saved<0||saved>(p.hundred_schools?.has(7024)?6:4)) throw Error('天衍卜卦缺少上场保存卦象');
      p.strategy_buffs.saved_hexagram=saved;
    }
    if(id===20||id===298) {
      const buff=id===20?10045:10047,actual=choice.battleBuffs?.[buff]??0;
      if(!Number.isSafeInteger(actual)||actual<0) throw Error('主动天衍战前增益无效');
      let amount=actual;
      if(!amount&&opponent) {
        const counter=choice.counters?.[id]??0;
        if(!Number.isSafeInteger(counter)||counter<0) throw Error('主动天衍计数无效');
        const available=id===20?counter<2:counter===0||p.round_number>=counter+2;
        if(available) {
          amount=id===20?6:2;
          report.assumptions.push({kind:'对手主动天衍',id,name:row.name,
            description:choice.stateKnown?'按已知次数及冷却，默认对手本轮主动使用':'对手次数及冷却未公开，按可用并主动使用模拟'});
        }
      }
      if(id===20) p.speed+=amount;else p.strategy_buffs.active_guard=amount;
    }
    const setting=mapped[id];
    if(setting) {
      if(typeof p[setting[0]]!=='number') throw Error('天衍执行字段缺失：'+row.name);
      if(id===338) p[setting[0]]=Math.max(p[setting[0]],1);else p[setting[0]]+=setting[1];
    }
  }
  if(hasStrategy(p,148)) p.convert_increase_atk_to_wood_thorn+=1;
  if(hasStrategy(p,161)) p.entering_styx_stacks+=2;
  if(hasStrategy(p,166)&&p.zen_mind_forging_body_stacks>0) p.zen_mind_forging_body_stacks++;
  if(hasStrategy(p,29)) {
    if(p.strategy_assumed_hand.has(29)||p.hand_count===0) p.speed+=4;
  }
  if(p.strategy_assumed_hand.has(27)&&p.strategy_assumed_hand.has(29)) report.assumptions.push({
    kind:'互斥手牌条件',description:'双方条件分别按有利于对手估算，不代表存在同时空手和非空手的真实手牌'});
  return report;
}
// 牌级变化必须早于先机和牌面被动初始化；只修改本场玩家自己的卡组。
export function prepareStrategyDeck(g,idx) {
  const p=g.players[idx],has=id=>hasStrategy(p,id);
  if(has(120)) {
    if(p.cards.length>=8&&p.empty_slots?.[7]) {
      const card=snapshot.stages.find(s=>s.name==='七星定魂'&&s.stage==='等级 1');
      if(!card?.engine_id) throw Error('七星定魂执行编号缺失');
      p.cards[7]=card.engine_id;p.empty_slots[7]=false;
    } else for(let slot=0;slot<p.cards.length;slot++)
      if(strategyCard(p.cards[slot]).name==='七星定魂') g.try_upgrade_card(idx,slot);
  }
  for(const [id,predicate] of [[327,c=>/再次行动/.test(c.effect)||/雷/.test(c.name)],
    [404,c=>/卦/.test(c.name)],[334,(_,id)=>swogi[id].is_wood_spirit]]) {
    if(!has(id)) continue;
    const slot=p.cards.findIndex(id=>predicate(strategyCard(id),id));
    if(slot>=0) g.try_upgrade_card(idx,slot);
  }
  if(has(335)) p.stance=STICK_STANCE;
  if(has(428)) p.max_force+=6;
  if(has(322)) p.unrestrained_sword_count++;
  if(has(329)&&idx===1) p.strategy_counts.forced_post_available=true;
  if(has(342)) g.players[1-idx].strategy_counts.extra_injury_remaining=3;
}
export function setupStrategies(g,idx) {
  const p=g.players[idx],has=id=>hasStrategy(p,id);
  if(has(335)) p.stance=STICK_STANCE;
  const healMax=amount=>{g.increase_idx_max_hp(idx,amount);g.increase_idx_hp(idx,amount);};
  if(p.strategy_buffs?.active_guard) g.increase_idx_x_by_c(idx,'guard_up',p.strategy_buffs.active_guard);
  if(p.strategy_buffs?.saved_hexagram) g.increase_idx_hexagram(idx,p.strategy_buffs.saved_hexagram);
  if(has(379)) g.increase_idx_x_by_c(idx,'sword_qi',1);
  if(has(412)) g.increase_idx_activate(idx,'activate_wood_spirit_stacks',1);
  if(has(27)) {
    if(p.strategy_assumed_hand.has(27)||p.hand_count>0) healMax(Math.floor(p.hp*0.12));
  }
  if(has(89)){p.cloud_sword_chain_count++;p.cloud_sword_used_count++;p.cloud_sea+=2;}
  if(has(131)) {
    const elements=['wood','fire','earth','metal','water'],own=elements.findIndex(e=>p[`innate_${e}_stacks`]>0);
    if(own<0) throw Error('天衍先天印记缺少先天五行种类');
    for(const offset of [1,2]) g.increase_idx_activate(idx,`activate_${elements[(own+offset)%5]}_spirit_stacks`,1);
  }
  if(has(140)) healMax(Math.floor(p.hp/10));
  for(const [id,element,field,value] of [[143,'earth','def',4],[333,'metal','penetrate',2],[146,'fire',null,0]]) {
    if(!has(id)) continue;
    g.increase_idx_activate(idx,`activate_${element}_spirit_stacks`,1);
    if(field) g.increase_idx_x_by_c(idx,field,value);else g.reduce_idx_max_hp(1-idx,2);
  }
  if(has(151)){if(!p.strategy_disabled.has(151)) g.increase_idx_x_by_c(idx,'hexproof',2);g.increase_idx_hp(idx,9);}
  if(has(340)) g.increase_idx_max_hp(idx,20);
  if(has(384)) {
    const count=p.strategy_assumed_hand.has(384)?6:p.cards.concat(p.hand_cards).filter(id=>swogi[id].is_cloud_sword).length;
    g.increase_idx_qi(idx,Math.min(3,Math.floor(count/2)));
  }
  if(has(397)) g.increase_idx_x_by_c(idx,'star_power',p.cultivation>=g.players[1-idx].cultivation+5?2:1);
  if(has(409)) healMax(g.get_n_different_five_elements(idx)*3);
  if(has(437)){g.increase_idx_x_by_c(idx,'increase_atk',1);g.increase_idx_debuff(idx,'internal_injury',2);}
}
export function beforeStrategyCard(g,id,idx) {
  const p=g.players[0],has=n=>hasStrategy(p,n),card=swogi[id],row=strategyCard(id);
  // 客户端按原始耗血费用结算；减费和复制不能改写这项数值。
  if(has(153)) {const damage=Math.floor((battleHpCost(p,id)||0)*0.4);if(damage>0) g.deal_damage(damage);}
  p.strategy_counts.thunder_smash=has(396)&&/雷/.test(row.name)&&/\d+攻|五雷轰顶/.test(row.effect+' '+row.name)&&strategyOnce(p,'first_thunder');
  if(p.strategy_counts.thunder_smash) g.increase_idx_debuff(1,'wound',1);
  if(has(97)&&g.is_cloud_sword(id)) g.add_c_of_x(1,'cloud_sea');
  if(has(320)&&g.is_cloud_sword(id)) g.add_c_of_x(1,'moon_water_sword_formation_stacks');
  if(has(380)&&g.is_sword_formation(id)) g.add_c_of_x(1,'cloud_sea');
  if(has(109)&&g.is_sword_formation(id)&&strategyOnce(p,'formation_guard')) {
    g.increase_idx_def(0,p.hundred_schools?.has(7017)?7:5);g.add_c_of_x(1,'guard_up');
  }
  if(has(325)&&g.is_unrestrained_sword(id)) g.increase_idx_qi(0,1);
  if(has(121)&&idx===7) g.increase_idx_debuff(1,'internal_injury',2);
  if(has(331)&&row.name.startsWith('星弈')&&strategyOnce(p,'seven_star_chain',7)){
    const next=g.get_next_idx(idx);
    if(p.replay1810&&p.hundred_schools?.has(7056)&&p.is_star_point[next])g.qi(1);
    else p.is_star_point[next]=true;
  }
  if(has(402)&&p.is_star_point[idx]&&strategyOnce(p,'star_abyss',3)) g.increase_idx_debuff(1,'internal_injury',1);
  if(has(332)&&(p.hundred_schools?.has(7057)?row.name.includes('卦'):/后招/.test(row.effect))&&strategyOnce(p,'empty_'+idx)) g.increase_idx_debuff(1,'weaken',1);
  if(has(330)&&row.name==='算无遗策'&&(!p.hundred_schools?.has(23079)||p.round_number>=3)) {
    g.add_c_of_x(3,'guard_up');p.strategy_counts.temporary_guard=(p.strategy_counts.temporary_guard||0)+3;
  }
  if(has(128)&&card.is_metal_spirit) g.increase_idx_qi(0,1);
  if(has(128)&&card.is_water_spirit) g.increase_idx_penetrate(0,p.hundred_schools?.has(7026)?2:1);
  if(has(345)&&row.name==='火灵秘印') {g.reduce_idx_hp(1,p.qi,false);g.reduce_idx_max_hp(1,p.qi);}
  if(has(427)&&/掌/.test(row.name)) g.add_c_of_x(2,'agility');
  if(has(337)&&/灵羽/.test(row.name)) g.increase_idx_qi(0,p.hundred_schools?.has(7060)?2:1);
  if(id==='601011') {
    if(hasStrategy(p,36)) g.add_c_of_x(2,'increase_atk');
    if(hasStrategy(p,33)&&!p.strategy_counts[`normal_${idx}`]) {
      p.strategy_counts[`normal_${idx}`]=true;g.add_c_of_x(2,'guard_up');
    }
  }
  if(/^61103[123]$/.test(id)) {
    if(hasStrategy(p,100)) g.increase_idx_qi(0,1);
    if(hasStrategy(p,101)) g.add_c_of_x(2,'sword_qi');
    if(hasStrategy(p,102)) for(const key of ['internal_injury','weaken','flaw','decrease_atk','entangle','wound','styx','indigestion']) g.reduce_c_of_x(2,key);
    if(hasStrategy(p,103)) g.add_c_of_x(2,'moon_water_sword_formation_stacks');
    if(hasStrategy(p,324)){g.add_c_of_x(5,'cloud_sea');p.cloud_sword_chain_count++;p.cloud_sword_used_count++;}
  }
}
export function strategyAfterEffect(g,id) {
  const p=g.players[0];
  p.strategy_counts.thunder_smash=false;
  if(hasStrategy(p,387)&&/^61103[123]$/.test(id)) {
    const qi=p.qi;g.reduce_c_of_x(qi,'qi');g.add_c_of_x(qi,'sword_qi');
  }
}
export function afterStrategyCard(g,id,idx) {
  const p=g.players[0],has=n=>hasStrategy(p,n),row=strategyCard(id);
  if((has(135)||p.formation_echo)&&/灵阵/.test(row.name)&&strategyOnce(p,'spirit_formation_echo')) {
    const level1=id.slice(0,-1)+'1';g.trigger_card(level1,idx);
  }
  if(has(416)&&swogi[id].is_fire_spirit&&strategyOnce(p,'fire_followup')) g.atk(p.hundred_schools?.has(7099)?6:5,true);
  // 只处理实际使用的一张牌，复制效果不再次扣层或递归触发双生伞。
  if(p.twin_umbrella&&!p.is_temporary_card&&p.trigger_depth===1){
    for(const element of ['wood','fire','earth','metal','water']){
      const key='activate_'+element+'_spirit_stacks';
      if(!swogi[id]['is_'+element+'_spirit']||p[key]<2)continue;
      p[key]--;
      g.trigger_card(id,idx);
      break;
    }
  }
}
export function strategyAfterHeal(g,idx) {
  const p=g.players[idx];
  if(hasStrategy(p,326)&&strategyOnce(p,'first_heal')) g.increase_idx_hp(idx,Math.floor(p.max_hp/5));
}
export function strategyCloudSeaUsed(g) {
  const p=g.players[0];
  if(hasStrategy(p,380)) g.increase_idx_def(0,2);
  if(hasStrategy(p,97)) g.increase_idx_qi(0,1);
}
export function strategyCosts(p,id,qi,hp) {
  const row=strategyCard(id);
  if(hasStrategy(p,321)&&/再次行动/.test(row.effect)) qi=Math.max(0,qi-1);
  return {qi,hp};
}
export function strategyAfterPayment(g,id) {
  const p=g.players[0];
  if(!(battleHpCost(p,id)>0)) return;
  if(hasStrategy(p,347)&&strategyOnce(p,'blood_qi')) {
    g.increase_idx_qi(0,1);
    if(p.hundred_schools?.has(7118))g.heal(3);
  }
}
export function strategyAttackBonus(g,idx,isExtra) {
  const p=g.players[idx],id=p.currently_triggering_card_id,row=strategyCard(id);
  let n=0;
  if(hasStrategy(p,152)&&((swogi[id]?.qi_cost||0)>0||/灵气/.test(row.effect))) n+=3;
  if(isExtra) return n;
  if(hasStrategy(p,424)&&p.currently_triggering_card_idx===7) n+=Math.floor(g.get_debuff_count(idx)/3);
  if(hasStrategy(p,432)&&(swogi[id]?.is_crash_fist||p.crash_footwork_stacks>0||p.dream_crash_footwork_fake_crash_fist>0)) n+=Math.min(4,Math.floor(p.qi/2));
  return n;
}
export function strategyTurnStart(g) {
  for(const p of g.players) {
    p.strategy_counts.physique_qi=false;p.strategy_counts.repeat_element_qi=0;p.strategy_counts.blood_qi=0;
  }
  const p=g.players[0];
  if(p.strategy_counts.temporary_guard) {
    g.reduce_c_of_x(Math.min(p.guard_up,p.strategy_counts.temporary_guard),'guard_up');
    p.strategy_counts.temporary_guard=0;
  }
  if(hasStrategy(p,344)&&p.hp<=20&&!p.strategy_counts.low_hp_guard) {
    p.strategy_counts.low_hp_guard=true;g.add_c_of_x(1,'guard_up');
  }
}
