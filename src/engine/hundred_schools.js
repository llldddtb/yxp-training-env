// 百家之道使用独立编号；只在效果核对相同后复用既有共用执行函数。
import {snapshot} from './database.js';
import {swogi} from './card_info.js';
import {applyStrategies, strategyOnce} from './fate_strategies.js';

const rows=new Map(snapshot.hundredSchools.fates.map(f=>[f.id,f]));
const cards=new Map(snapshot.stages.filter(s=>s.engine_id).map(s=>[s.engine_id,s]));
const switches=new Set([...Array.from({length:10},(_,i)=>1001+i),3001,7155,31014,5010,7036,7094,7116,7135,7147,23069,30014,33002,33007]);
const slots=new Set([30005,30025,5001,5009,5012,5014,31025,35001,35002,35003,...Array.from({length:23},(_,i)=>13001+i)]);
const legacyRows=new Map(snapshot.fates.filter(f=>f.id.startsWith('season-fate-fate-strategy-')).map(f=>[Number(f.id.match(/strategy-(\d+)/)[1]),f]));
const customBattle=new Set([16024,...switches,3001,3002,3003,3004,3005,3011,3012,3013,5001,5004,5005,5007,5008,5009,5011,
  7097,7100,7122,7123,7128,7129,7130,7136,7138,11001,11002,11003,11004,...slots,29001,2015,5013,7110,7155,
  7139,7140,7141,7142,7143,7144,7145,7146,7148,7149,7150,7151,7152,7154,
  30003,30010,30015,30017,30023,31001,31002,31003,31004,31005,31006,31007,31008,31009,31010,31011,
  31013,31014,31015,31017,31018,31019,31020,31021,31022,31023,31024,31026,31027,31028,31029,
  31030,31031,31032,31033,31034,31035,31037,31038,31039,31040,31041,31042,31043,31044,31045,
  31046,31047,31048,31050,28001,28002,33001,33003,33004,33005,33007,33008,33009,33011]);
// 这些效果由客户端在赛季开局流程的指定位置挂载，不能提前响应普通仙命。
const delayedBuffs=new Map([[7053,326],[7059,336],[7063,342],[7077,395],[7087,423],[7091,431],[7109,407]]);
export const hasHundred=(p,id)=>p.hundred_schools?.has(id)||false;
const name=id=>cards.get(id)?.name||'';
// 第 10 赛季旧战绩的生效轮次。只在离线裁判明确指定 1.8.10 时应用。
const previousRound=new Map([[31023,12],[31034,13],[31039,10],[31040,10]]);
const isNormal=id=>/^60101[123]$/.test(id);
// 常规牌按执行牌类判断；命理师转换牌的资料归属待核实标签不能禁用其战斗效果。
const regular=id=>/^[13]/.test(id)&&cards.has(id)&&!cards.get(id).retiredSeason;
export function applyHundredSchools(p,choices=[],options={}) {
  if(!Array.isArray(choices))throw Error('百家之道仙命列表无效');
  p.hundred_schools=new Set();p.hundred_choices=new Map();
  p.hundred_borrow=null;
  p.hundred_opponent=!!options.opponent;
  p.hundred_qi_ready=false;
  const selected=[],ignored=[],disabled=[],assumptions=[],seen=new Set(),skipped=new Set();
  for(const input of choices){
    const id=input?.id,row=rows.get(id);let choice=input;
    // 客户端IsSkipStrategy以id<1000表示跳过机缘，不是旧天衍或漏实现的仙命。
    if(Number.isSafeInteger(id)&&id>0&&id<1000){skipped.add(id);continue;}
    if(!Number.isSafeInteger(id)||!row||seen.has(id)){ignored.push('百家之道编号未收录或重复：'+id);continue;}
    seen.add(id);
    // 尚未到客户端指定轮次的混合仙命只保留准备收益，不提前挂载战斗效果。
    // 30005 到第十轮才选附加效果。轮次未知仍保留缺口，不能把所有带 effectRound 的强化都提前跳过。
    const delayed=/^第\d+轮起生效/.test(row.effect)||(id===30005&&p.round_number>0);
    const begins=p.replay1810?previousRound.get(id)??row.effectRound:row.effectRound;
    if(row.battle&&delayed&&p.round_number<begins){skipped.add('未到生效轮次：'+row.name);continue;}
    // 铸剑效果与格位分开记录。没有确认的六选一只允许在托管的标注情景中估计。
    if(id===30005){
      const mode=input.forgeEffect;
      if(!Number.isInteger(mode)||mode<1||mode>6){
        if(!Number.isInteger(options.sample)){
          ignored.push('百家之道尚未接入已选效果：'+row.name);continue;
        }
        choice={...input,forgeEffect:1+options.sample%6};
        assumptions.push({id,kind:'铸剑效果未知，分情景估计',name:row.name,description:'试算效果'+choice.forgeEffect});
      }
    }
    if(id===16024&&!p.recorded_inputs&&Number.isInteger(options.sample))p.hundred_paper=options.sample%4;
    const expected=options.opponent?options.plan?.[id]:undefined;
    if((id===30003||id===30023)&&options.opponent&&!input.stateKnown&&typeof expected==='boolean'){
      const mode=expected?0:1;
      choice={...input,temp:{...input.temp,[id]:mode}};
      assumptions.push({kind:'对手仙命模式',id,name:row.name,description:'模拟效果'+(mode+1)});
    }
    if(slots.has(id)&&Number.isInteger(expected)&&!input.stateKnown){
      const low=firstSlot(p,id),range=row.slotRange;
      const end=id===5014?p.cards.length-1:range?.[0]===0?Math.min(range[1],p.cards.length):p.cards.length;
      if(expected>=low&&expected<end){
        choice={...choice,stateKnown:true,temp:{...input.temp,[id]:expected}};
        assumptions.push({kind:'对手刻纹槽位',id,name:row.name,description:'模拟第'+(expected+1)+'格触发'});
      }
    }
    if(switches.has(id)){
      if(options.opponent){
        const enabled=typeof expected==='boolean'?expected:true;
        choice={...input,enabled,temp:{...input.temp,[id]:enabled?0:1}};
        assumptions.push({kind:'对手仙命开关',id,name:row.name,description:enabled?'模拟对手开启':'模拟对手关闭'});
      }else{
        const known=choice.stateKnown===true||(choice.stateKnown!==false&&typeof choice.enabled==='boolean');
        if(!known){ignored.push(row.name+'：我方实际开关状态未读取，忽略该效果');continue;}
        choice={...input,enabled:typeof input.enabled==='boolean'?input.enabled:(input.temp?.[id]??0)===0};
      }
      if(choice.enabled===false){disabled.push(row.name);if(id!==7036)continue;}
    }
    if(id===3013){
      if(options.opponent){
        const available=!choice.stateKnown||(choice.counters?.[id]??0)<3;
        if(choice.used!==true&&available){choice={...choice,used:true};assumptions.push({kind:'对手主动仙命',id,name:row.name,description:'按用户规则，次数允许时默认对手主动使用；只有后手才获得效果'});}
        if(choice.used!==true){disabled.push(row.name+'（次数已用尽）');continue;}
      }else if(typeof choice.used!=='boolean'){
        ignored.push(row.name+'：我方本轮主动使用状态未确认，按未使用估算');continue;
      }else if(!choice.used){disabled.push(row.name+'（本轮未使用）');continue;}
    }
    p.hundred_choices.set(id,choice);
    if(slots.has(id)&&!choice.stateKnown){
      if(!options.opponent){ignored.push(row.name+'：刻纹槽位未读取');continue;}
      const fallback=firstSlot(p,id);
      assumptions.push({kind:'对手刻纹槽位',id,name:row.name,description:'未公开槽位，暂按第'+(fallback+1)+'格估算'});
    }
    if(([5013,5014,35003].includes(id)||p.replay1810&&id===31001)&&!p.hand_known){
      if(!options.opponent||options.borrow!==null&&!cards.has(options.borrow)){
        ignored.push(row.name+'：手牌未公开，无法确认目标');continue;
      }
      // 只在托管明确给出情景时启用，未知手牌的严格模拟仍报缺口。
      p.hundred_borrow=options.borrow;
      assumptions.push({kind:'对手仙命借牌',id,name:row.name,description:options.borrow?
        '假设'+(id===35003?'随机触发':'最右侧为')+name(options.borrow):'假设无可借用的手牌'});
    }
    p.hundred_schools.add(id);
    if(row.legacyEffectId!==null&&id!==7129){
      const old=row.legacyEffectId;
      // 道韵、悟道、元婴的两种百家条目各自生效。准备收益已反映，只登记一次旧版分类。
      if([17,28,62].includes(old)&&!row.battle&&selected.some(x=>x.id===old))continue;
      selected.push({...choice,id:old,counters:{...choice.counters,[old]:choice.counters?.[id]??0},temp:{...choice.temp,[old]:choice.temp?.[id]??0}});
    }
  }
  const report=applyStrategies(p,selected,options);
  const oldPreparation=new Set(report.preparation),rename=text=>{
    for(const id of p.hundred_schools){const row=rows.get(id),old=legacyRows.get(row.legacyEffectId);if(old)text=text.replaceAll(old.name,row.name);}
    return text;
  };
  report.ignored=report.ignored.map(rename).concat(ignored);
  report.assumptions=report.assumptions.map(a=>{const row=[...p.hundred_schools].map(id=>rows.get(id)).find(f=>f.legacyEffectId===a.id);return row?{...a,id:row.id,name:row.name}:a;}).concat(assumptions);
  report.disabled=[...new Set(report.disabled.map(rename).concat(disabled))];
  report.applied=[];report.preparation=[...skipped].map(id=>typeof id==='number'?'跳过仙人机缘（编号'+id+'，无战斗效果）':id);
  for(const id of [...p.hundred_schools]){
    const row=rows.get(id),old=row.legacyEffectId;
    if(old!==null&&id!==7129){
      if(p.fate_strategies.has(old))report.applied.push(row.name);
      else if(oldPreparation.has(legacyRows.get(old)?.name))report.preparation.push(row.name);
      else p.hundred_schools.delete(id);
    }else if(customBattle.has(id))report.applied.push(row.name);
    else if(!row.battle||[7121,31012,31036,33006,33010].includes(id))report.preparation.push(row.name);
    else{p.hundred_schools.delete(id);report.ignored.push('百家之道尚未接入：'+row.name);}
  }
  // 两种影枭均是持有方常驻免阻断，与影枭兔卡、一次性防阻断分别结算。
  p.hundred_owl=hasHundred(p,28001)||hasHundred(p,28002);
  p.hundred_deferred_effects=new Set([...delayedBuffs].filter(([id])=>hasHundred(p,id)).map(([,old])=>old));
  // 原生普通仙命仍保留原先堆叠值；仅撤回赛季映射提前注入的部分。
  if(hasHundred(p,7066))p.mark_of_wood_spirit_stacks--;
  if(hasHundred(p,7105))p.entering_styx_stacks-=2;
  if(hasHundred(p,3005))p.speed+=3;
  if(hasHundred(p,29001)){
    const limit=12+[...seen].reduce((n,id)=>n+Number(/手牌上限\s*\+(\d+)/.exec(rows.get(id)?.effect||'')?.[1]||0),0);
    const estimated=Number.isInteger(options.retained);
    const count=p.hand_known?p.hand_count:estimated?Math.min(limit,Math.max(0,options.retained)):limit;
    p.speed+=Math.max(0,count-(p.hand_speed_default||0));
    if(!p.hand_known)report.assumptions.push({kind:'变招之音手牌速度',id:29001,name:'变招之音',
      description:'对手手牌未公开，按'+(estimated?'预测留牌':'手牌上限')+count+'张估算；不与八方来风重复叠加'});
  }
  return report;
}
export function prepareHundred(g,idx){
  const p=g.players[idx];
  // 此处已过初始牌组设置，不能再追加只在设置阶段读取的计数。只消耗确认空着的末格。
  const last=p.cards.length-1;
  if(hasHundred(p,30010)&&p.round_number>=8&&last>=0&&p.empty_slots?.[last]){
    p.cards[last]='624011';
    p.empty_slots[last]=false;
  }
  if(hasHundred(p,31004)){const i=p.cards.findIndex(id=>swogi[id].is_sword_formation);if(i>=0)g.try_upgrade_card(idx,i);}
  if(hasHundred(p,31027)&&p.round_number>=13){const i=p.cards.findIndex(id=>name(id).includes('混元'));if(i>=0)g.try_upgrade_card(idx,i);}
  if(hasHundred(p,31001))p.sword_flow=new Set((p.replay1810?p.hand_cards:p.cards.slice(0,4)).map(name).filter(n=>n.includes('剑')));
  if(hasHundred(p,31043))p.max_force+=6;
  for(const [sid,predicate] of [[7100,id=>swogi[id].is_fire_spirit],[7122,id=>swogi[id].is_water_spirit],
    [7128,id=>name(id).startsWith('星弈')||name(id).includes('卦')],[7129,id=>/灵气|卦象/.test(cards.get(id)?.effect||'')]]){
    if(!hasHundred(p,sid))continue;
    const slot=p.cards.findIndex(predicate);if(slot>=0)g.try_upgrade_card(idx,slot);
  }
  if(hasHundred(p,1009))for(const q of g.players)for(let i=Math.max(0,q.cards.length-3);i<q.cards.length;i++){
    if(!p.replay1810||regular(q.cards[i]))q.cards[i]=thirdLevel(q.cards[i]);
  }
}
export function setupHundred(g,idx){
  const p=g.players[idx],has=id=>hasHundred(p,id),add=(who,k,n)=>g.increase_idx_x_by_c(who,k,n);
  const both=effect=>{for(const who of [0,1])effect(who,g.players[who]);};
  const healMax=n=>{g.increase_idx_max_hp(idx,n);g.increase_idx_hp(idx,n);};
  const second=id=>p.hundred_choices.get(id)?.temp?.[id]===1;
  if(has(16024)){
    const roll=p.hundred_paper??g.random_int(4),v=Math.floor(p.hp/10);
    if(roll===0)healMax(v);
    else if(roll===1)add(idx,'def',v);
    else if(roll===2)p.hundred_roll_reward=1;
    else g.increase_idx_debuff(idx,'weaken',1);
  }
  if(has(7110)&&idx===1)p.hundred_upgrade_count=2;
  if(has(7140)){const v=Math.max(0,Math.min(8,p.cultivation-g.players[1-idx].cultivation));if(v){healMax(v);g.deal_damage_inner(v,false,idx);}}
  if(has(7142)&&p.destiny<=50)add(idx,'def',30);
  if(has(7149))add(idx,'qi',Math.floor(p.physique/25));
  if(has(7150)&&p.destiny<=50){p.max_physique+=3;if(!p.replay1810)g.increase_idx_physique(idx,3);}
  if(p.replay1810){
    if(has(31013)&&p.cards.some(id=>['炼气','筑基'].includes(cards.get(id)?.realm)))add(1-idx,'snake_shadow',1);
    if(has(31044)&&p.cards.filter(id=>cards.get(id)?.effect.includes('生命')).length>=6)add(idx,'regen',4);
  }
  if(has(30003)){if(second(30003))add(idx,'regen',2);else add(idx,'qi',1);}
  if(has(30015))add(idx,'guard_up',1);
  if(has(30023))p.steadfast_attack=second(30023);
  if(has(31004))add(idx,'def',3);
  if(has(31010)&&!p.cards.some(id=>name(id)==='澄心剑胚')){
    const n=p.round_number>=12?4:1;add(idx,'qi',n);p.clear_heart_sword_growth=(p.clear_heart_sword_growth||0)+n;
  }
  // 旧天梯的上场存卦在本场六爻阵伤害挂载前到账，不能再按本场新获得卦象补伤害。
  if(p.replay1810&&has(7024)&&p.strategy_buffs.saved_hexagram)g.increase_idx_hexagram(idx,p.strategy_buffs.saved_hexagram);
  if(has(31021))add(idx,'hexagram_formacide_stacks',p.cards.filter(id=>id.endsWith('3')&&cards.get(id)?.effect.includes('卦象')).length);
  if(has(31029)){
    const n=g.get_n_different_five_elements(idx);add(idx,'qi',n);
    if(n===5)for(const e of ['wood','fire','earth','metal','water'])g.increase_idx_activate(idx,'activate_'+e+'_spirit_stacks',1);
  }
  if(has(31031))g.increase_idx_activate(idx,'activate_water_spirit_stacks',1);
  if(has(31032))g.increase_idx_activate(idx,'activate_wood_spirit_stacks',1);
  for(const id of p.cards){
    if(id.startsWith('N446_'))g.increase_idx_debuff(1-idx,'weaken',2+Number(id.at(-1)));
    if(id.startsWith('N469_'))both(who=>g.increase_idx_debuff(who,'internal_injury',Number(id.at(-1))));
  }
  const arm=id=>{if(has(id))p.hundred_deferred_effects.delete(delayedBuffs.get(id));};
  // 按本机客户端OnBattleStart的次序结算，避免旧模块与新模块各算一次。
  if(has(1001))both(who=>add(who,'qi',2));
  if(has(1002))both(who=>add(who,'increase_atk',1));
  if(has(1003))both((who,q)=>{const n=Math.floor(q.hp*.15);add(who,'max_hp',n);add(who,'hp',n);});
  if(has(1004))both(who=>g.increase_idx_debuff(who,'internal_injury',3));
  if(has(1005))both(who=>add(who,'dream_predicament_for_immortals_stacks',1));
  if(has(1006))both((who,q)=>{const n=Math.floor(q.hp*.15);g.reduce_idx_hp(who,n,false);g.reduce_idx_max_hp(who,n);});
  if(has(1007))both((who,q)=>{q.hundred_upgrade_first=true;});
  if(has(1008))both((who,q)=>{q.hundred_attack_cost=(q.hundred_attack_cost||0)+2;});
  if(has(1010))both((who,q)=>{q.hundred_weaken_third=true;});
  if(has(3001))g.increase_idx_debuff(1-idx,'decrease_atk',1);
  if(has(3002))add(idx,'guard_up',1);
  p.hundred_qi_ready=has(3011);
  if(has(3013)&&p.hundred_choices.get(3013).used===true){
    if(idx===0||p.cultivation+p.speed===g.players[1-idx].cultivation+g.players[1-idx].speed)healMax(10);
    else p.can_last_stand=1;
  }
  if(has(7005)){p.cloud_sword_chain_count++;p.cloud_sword_used_count++;p.cloud_sea+=2;}
  if(!p.replay1810&&has(7024)&&p.strategy_buffs.saved_hexagram)g.increase_idx_hexagram(idx,p.strategy_buffs.saved_hexagram);
  if(has(7028)){
    const elements=['wood','fire','earth','metal','water'],own=elements.findIndex(e=>p[`innate_${e}_stacks`]>0);
    for(const offset of [1,2])g.increase_idx_activate(idx,`activate_${elements[(own+offset)%5]}_spirit_stacks`,1);
  }
  if(has(7098)){g.increase_idx_activate(idx,'activate_fire_spirit_stacks',1);g.reduce_idx_max_hp(1-idx,4);}
  if(has(7066)){g.increase_idx_activate(idx,'activate_wood_spirit_stacks',1);g.increase_idx_qi(idx,2);}
  if(has(7095)){g.increase_idx_activate(idx,'activate_earth_spirit_stacks',1);g.increase_idx_def(idx,8);}
  if(has(7096)){g.increase_idx_activate(idx,'activate_metal_spirit_stacks',1);g.increase_idx_penetrate(idx,4);}
  if(has(7036)){if(p.hundred_choices.get(7036).enabled!==false)add(idx,'hexproof',2);g.increase_idx_hp(idx,9);}
  arm(7053);arm(7059);arm(7063);
  if(has(7063))g.players[1-idx].strategy_counts.extra_injury_remaining=3;
  if(has(7067))add(idx,'sword_qi',1);
  if(has(7069)){
    const count=p.strategy_assumed_hand.has(384)?6:p.cards.concat(p.hand_cards).filter(id=>swogi[id].is_cloud_sword).length;
    g.increase_idx_qi(idx,Math.min(3,Math.floor(count/2)));
  }
  arm(7077);
  if(has(7078))add(idx,'star_power',p.cultivation>=g.players[1-idx].cultivation+5?2:1);
  if(has(7083))healMax(g.get_n_different_five_elements(idx)*3);
  arm(7087);arm(7091);
  if(has(7094)){add(idx,'increase_atk',1);g.increase_idx_debuff(idx,'internal_injury',2);}
  if(has(7103))healMax(Math.floor(p.hp/10));
  if(has(7105))g.increase_idx_debuff(idx,'styx',2);
  arm(7109);
  if(has(23066))g.increase_idx_activate(idx,'activate_wood_spirit_stacks',1);
  if(has(7112))g.increase_idx_max_hp(idx,20);
  // 客户端用bgt跳过，恰好50仍生效；保留原文歧义的来源记录。
  if(has(7123)&&p.destiny<=50)healMax(Math.floor(p.hp*.15));
  if(has(7136))p.unrestrained_sword_count++;
  if(has(11002)){add(idx,'hexagram',1);for(let i=2;i<p.cards.length;i++)p.is_star_point[i]=true;}
  if(has(11004))add(idx,'physique',3);
  if(has(15018)&&(p.strategy_assumed_hand.has(27)||p.hand_count>0))healMax(Math.floor(p.hp*.12));
  const sand=p.cards.filter(id=>name(id)==='流沙秘印').map(id=>snapshot.hundredSchools.grantCards.find(c=>c.name==='流沙秘印').stages.find(s=>s.engineId===id)?.params[0]).filter(n=>n>0);
  if(sand.length)p.hundred_sand_divisor=Math.min(...sand);
}
function thirdLevel(id){
  // 只认同名、确有三级的牌。不会把梦牌的高阶境界降回三级。
  if(!id||!/[12]$/.test(id)||!cards.has(id))return id;
  const up=id.slice(0,-1)+'3';
  return swogi[up]&&name(up)===name(id)&&cards.get(up)?.stage==='等级 3'?up:id;
}
const canHeal=new Set([...cards].filter(([,s])=>{
  const t=s.effect?.replace(/\s/g,'')||'';
  return /(?<!对方)生命(?:及上限)?\+|(?:自身|每次|则|时|后|额外)加(?:\d+|等量|相同)[点]?生命(?!上限)|吸取对方.{0,8}生命/.test(t);
}).map(([id])=>id));
function firstSlot(p,id){
  const range=rows.get(id)?.slotRange;
  return id===5012?1:range?.[0]===-1?Math.max(0,p.cards.length-range[1]):0;
}
function grid(p,id){
  const c=p.hundred_choices.get(id),range=rows.get(id)?.slotRange;
  const v=!c?.stateKnown&&p.hundred_opponent?firstSlot(p,id):c?.temp?.[id]??0;
  const end=id===5014?p.cards.length-1:range?.[0]===0?range[1]:p.cards.length;
  return Number.isInteger(v)&&v>=firstSlot(p,id)&&v<end?v:-1;
}
export function prepareHundredUse(g,id,idx){
  const p=g.players[0];
  // 谋定后动等按“使用”计数。先确认能出牌，满级和不可升级的牌不消耗机会。
  if(p.replay1810&&p.hundred_upgrade_count>0&&g.try_upgrade_card(0,idx)){
    p.hundred_upgrade_count--;
    id=p.cards[idx];
  }
  // 1.8.10 强化之音在实际用牌时结算，无法升级的牌不耗次数，费用仍按出牌前等级。
  if(p.replay1810&&p.hundred_upgrade_first&&g.try_upgrade_card(0,idx)){
    p.hundred_upgrade_first=false;
    id=p.cards[idx];
  }
  // 秘卷针对五行道盟门派牌，包含混元等无单一五行标记的牌。
  // 只有真实出牌入口触发；蓄气、跳过及临时复制均不消耗这一次机会。
  if(hasHundred(p,11003)&&swogi[id].marking==='fe'&&strategyOnce(p,'五行秘卷首用')){
    g.try_upgrade_card(0,idx);
    return p.cards[idx];
  }
  return id;
}
export function prepareHundredCard(g,idx){
  const p=g.players[0],id=p.cards[idx];
  if(hasHundred(p,5013)||hasHundred(p,5014)){
    const target=p.hundred_borrow??p.hand_cards?.at(-1);
    if(target&&hasHundred(p,5013)&&isNormal(id)&&strategyOnce(p,'首张普攻替换')){p.cards[idx]=target;g.reportSchool?.(p,5013);}
    if(target&&hasHundred(p,5014)&&grid(p,5014)===idx&&p.strategy_counts.hand_slot===1)p.cards[idx]=p.replay1810?target:thirdLevel(target);
  }
  if(!p.replay1810&&p.hundred_upgrade_count>0){p.hundred_upgrade_count--;g.try_upgrade_card(0,idx);}
  if(!p.replay1810&&p.hundred_upgrade_first){p.hundred_upgrade_first=false;g.try_upgrade_card(0,idx);}
  if(p.hundred_downgrade&&g.try_downgrade_card(0,idx))p.hundred_downgrade=false;
  if(hasHundred(p,13003)&&grid(p,13003)===idx&&regular(id)&&strategyOnce(p,'刻纹13003'))g.try_upgrade_card(0,idx);
  if(hasHundred(p,5005)&&idx>=1&&isNormal(id)&&strategyOnce(p,'hundred_copy')){
    // 梦牌的末位代表境界。只对真正的三级牌应用二级上限。
    const source=p.cards[g.get_prev_idx(idx)];
    const copy=cards.get(source)?.stage==='等级 3'?source.slice(0,-1)+'2':source;
    if(swogi[copy]?.card_actions){
      p.cards[idx]=copy;g.reportSchool?.(p,5005);
      if(p.replay1810)p.hundred_copy_free=idx;
    }
  }
}
export function beforeHundred(g,id,idx){
  const p=g.players[0],has=n=>hasHundred(p,n);
  if(p.hundred_next_cloud_double&&swogi[id].is_cloud_sword){p.hundred_next_cloud_double=false;p.hundred_repeat_cloud=id;}
  if(isNormal(id)&&has(5004)){g.add_c_of_x(14,'agility');g.reportSchool?.(p,5004);}
  if(isNormal(id)&&has(5011)&&!p.is_temporary_card&&strategyOnce(p,'逍遥点穴手')){
    p.can_play[idx]=false;p.hundred_replace_normal=!p.replay1810;g.reportSchool?.(p,5011);g.add_enemy_c_of_x(3,'weaken');g.add_enemy_c_of_x(1,'decrease_atk');
  }
  if(isNormal(id))for(const [sid,key]of [[5007,'guard_up'],[5008,'increase_atk']])if(has(sid)&&strategyOnce(p,'hundred_normal_'+sid)){p.can_play[idx]=false;p.hundred_replace_normal=!p.replay1810;g.add_c_of_x(3,key);g.reportSchool?.(p,sid);}
  if(has(7097)&&swogi[id].is_earth_spirit)g.add_c_of_x(2,'penetrate');
  if(has(7130)&&name(id)==='澄心剑胚'){p.cloud_sword_chain_count+=2;p.cloud_sword_used_count+=2;}
  if(!p.is_temporary_card){
    const card=swogi[id],row=cards.get(id),special=card.is_consumption||card.is_continuous;
    // 拆招只给予拳的半伤状态，不改变架势，也不附赠卡牌本体的防或棍反击。
    if(p.hundred_forge_next){p.hundred_forge_next=false;g.chase();}
    if(has(30005)&&grid(p,30005)===idx&&regular(id)&&row?.realm==='炼气'){
      const effect=p.hundred_choices.get(30005).forgeEffect;
      if(effect===1)g.qi(4);
      if(effect===2){g.def(12);g.add_c_of_x(2,'moon_water_sword_formation_stacks');}
      if(effect===3)g.add_c_of_x(2,'increase_atk');
      if(effect===5)p.hundred_forge_next=true;
      if(effect===6)g.def(3*p.qi);
    }
    if(has(30025)&&grid(p,30025)===idx&&strategyOnce(p,'李㵘拆招'))p.hundred_fist_cover=true;
    const life=v=>{g.add_c_of_x(v,'max_hp');g.heal(v);};
    p.star_post_slot=null;
    if(has(5014)&&grid(p,5014)===idx)p.strategy_counts.hand_slot=(p.strategy_counts.hand_slot||0)+1;
    if(has(2015)&&special)life(3);
    if(has(7143)&&name(id)==='澄心剑胚'){g.def(8);g.add_c_of_x(2,'moon_water_sword_formation_stacks');}
    if(has(7152)&&name(id).includes('印'))g.qi(1);
    if(has(7155)){if(idx===0)g.add_c_of_x(5,'hexagram');else if(g.random_int(100)!==0)g.reduce_idx_hp(0,8,false);}
    if(has(31007)&&name(id).includes('猫'))g.add_enemy_c_of_x(p.round_number>=14?2:1,'wound');
    if(has(31018)&&row?.realm==='化神')g.qi(1);
    if(!p.replay1810&&has(31013)&&['炼气','筑基'].includes(row?.realm))g.add_enemy_c_of_x(1,'snake_shadow');
    if(!p.replay1810&&has(31044)&&canHeal.has(id))g.add_c_of_x(1,'regen');
    if(has(31023)&&row?.effect.includes('后招')&&!p.post_injury){p.post_injury=true;g.do_internal_injury(1,false);}
    if(has(31025)&&grid(p,31025)===idx)g.activate_element_of_card(id);
    if(has(31028)){
      const next=p.cards[g.get_next_idx(idx)];
      if(g.cards_have_overcoming_interaction(id,next)){g.activate_element_of_card(id);g.activate_element_of_card(next);g.def(1);}
    }
    if(has(31033)&&['火灵印','火灵秘印'].includes(name(id))){const v=p.qi+p.def;g.reduce_idx_hp(1,v,false);g.reduce_idx_max_hp(1,v);}
    if(has(31034)&&/^[木火土金水]灵秘印$/.test(name(id))&&(p.elements_united||g.get_n_different_five_elements(0)===1))g.chase();
    if(has(31037)&&card.qi_cost>0)g.add_c_of_x(2,'force');
    if(has(31047)&&name(id)==='灵羽'&&Number(id.at(-1))>=2){g.physique(3);g.add_c_of_x(1,'increase_atk');}
    if(has(33001)&&idx===(p.replay1810?3:2)){g.def(5);g.heal(5);}
    if(has(33008)&&special&&strategyOnce(p,'心法疗愈'))life(12);
    if(p.star_abyss&&p.is_star_point[idx]&&strategyOnce(p,'星渊',3))g.add_enemy_c_of_x(1,'internal_injury');
    if(p.spirit_seal_bonus&&name(id).includes('灵印')){
      g.qi(1);g.heal(1);g.def(1);g.add_c_of_x(1,'penetrate');g.reduce_idx_max_hp(1,1);
    }
    if(p.swift_talent&&name(id)==='算无遗策'&&strategyOnce(p,'兵贵神速'))g.add_c_of_x(10,'agility');
  }
  for(const sid of p.hundred_schools||[]){
    if(p.is_temporary_card||sid<13001||sid>13023||grid(p,sid)!==idx||!strategyOnce(p,'刻纹'+sid))continue;
    if(sid===13001)p.hundred_poison=3;
    if(sid===13002){const before=g.get_debuff_count(0);g.reduce_random_debuff_by_c_n_times(1,4);g.heal(2*Math.max(0,4-before+g.get_debuff_count(0)));}
    if(sid===13003&&regular(id))g.try_upgrade_card(0,idx);
    if(sid===13004){const n=Math.floor(p.hp_lost*.20);g.add_c_of_x(n,'max_hp');g.heal(n);}
    if(sid===13005)g.def(5*g.get_n_different_five_elements(0));
    if(sid===13007)g.players[1].hundred_downgrade=true;
    if(sid===13008){g.add_c_of_x(2,'guard_up');p.strategy_counts.temporary_guard=(p.strategy_counts.temporary_guard||0)+2;}
    if(sid===13009){g.def(6);g.add_c_of_x(2,'moon_water_sword_formation_stacks');}
    if(sid===13010){
      if(p.replay1810)g.become_star_point(4);
      else{let i=idx;for(let n=0;n<4;n++){i=g.get_next_idx(i);p.is_star_point[i]=true;}}
    }
    if(sid===13011){if(swogi[id].is_metal_spirit)g.add_c_of_x(4,'penetrate');if(swogi[id].is_water_spirit||swogi[id].is_wood_spirit)g.qi(2);if(swogi[id].is_earth_spirit||swogi[id].is_fire_spirit)g.def(8);}
    if(sid===13012){g.add_c_of_x(1,'max_force');g.add_c_of_x(3,'majestic_qi_stacks');}
    if(sid===13013){g.add_c_of_x(2,'hexagram');g.add_c_of_x(p.hexagram,'max_hp');g.heal(p.hexagram);}
    if(sid===13014){g.physique(2);g.def(Math.floor(p.physique/6));}
    if(sid===13015){g.reduce_idx_hp(1,6,false);g.reduce_idx_max_hp(1,6);g.players[1].consume_next_card_played_stacks++;}
    if(sid===13016){g.add_c_of_x(2,'sword_intent');g.deal_damage(Math.floor(p.sword_intent/2));}
    if(sid===13017){g.add_enemy_c_of_x(1,'internal_injury');g.def(g.get_debuff_count(1));}
    if(sid===13018){
      if(swogi[id].is_water_spirit)p.hundred_extra_water=true;
      if(swogi[id].is_wood_spirit&&p.increase_atk>0){
        const n=Math.min(p.increase_atk,p.replay1810?2:1);
        g.reduce_c_of_x(n,'increase_atk');g.add_c_of_x(n,'wood_thorn');
      }
    }
    if(sid===13019)g.heal(6+g.get_debuff_count(0));
    if(sid===13020)p.drain_turn=true;
    if(sid===13021){g.heal(4);g.players[1].skip_next_card_stacks++;}
    if(sid===13022)g.add_c_of_x(1,'metal_spirit_iron_bone_stacks');
    if(sid===13023)g.add_c_of_x(1,'water_spirit_dive_stacks');
  }
}
export function afterHundred(g,id,idx){
  const p=g.players[0];
  if(!p.is_temporary_card){
    const has=n=>hasHundred(p,n),label=name(id);
    if(label.startsWith('魔剑·'))p.demon_count=(p.demon_count||0)+1;
    else if(p.chasing_swords)for(const atk of p.chasing_swords){g.atk(atk,true);if(p.damage_dealt_to_hp_by_atk>0)g.heal(p.damage_dealt_to_hp_by_atk);}
    if(swogi[id].is_water_spirit)p.used_water=true;
    if(has(30005)&&grid(p,30005)===idx&&regular(id)&&cards.get(id)?.realm==='炼气'&&
        p.hundred_choices.get(30005).forgeEffect===4){g.atk(5,true);g.atk(5,true);}
    if(has(5012)&&grid(p,5012)===idx&&strategyOnce(p,'回撤')){g.reduce_idx_hp(0,8,false);p.skip_to_previous_card_stacks+=2;}
    if(has(7139)&&label==='澄心剑胚')g.atk(6,true);
    if(has(7147)&&idx===p.cards.length-1)g.atk((p.replay1810?1:5)+3*(g.exhaust_x('qi')+g.exhaust_x('hexagram')),true);
    if(has(7148)&&label==='拆招')p.extended_counter=true;
    if(has(7151)&&label.includes('掌'))g.atk(3,true);
    if(has(30014)&&swogi[id].is_continuous&&strategyOnce(p,'灵阵回响')){
      g.add_c_of_x(10,'max_hp');g.heal(10);g.trigger_card(id,idx);p.cannot_act_stacks++;
    }
    if(has(31002)&&label==='云剑·汇灵'){g.def(p.qi);if(p.round_number>=13)g.deal_damage(p.qi);}
    if(has(31009)&&label==='澄心剑胚'){g.add_c_of_x(Math.floor(p.qi/2),'sword_qi');if(p.sword_qi)g.deal_damage(p.sword_qi);}
    if(has(31042)&&label==='疯魔'){const v=2*g.get_debuff_count(0);g.add_c_of_x(v,'max_hp');g.heal(v);}
    for(const sid of [35001,35002,35003]){
      if(!has(sid)||grid(p,sid)!==idx||!strategyOnce(p,'刻纹'+sid))continue;
      if(sid===35002)g.trigger_card(id,idx);
      else if(sid===35003){
        if(p.hundred_borrow)g.trigger_card(p.hundred_borrow,idx);
        else if(p.hand_cards.length)g.trigger_card(p.hand_cards[g.random_int(p.hand_cards.length)],idx);
      }
      else{
        const realm=cards.get(id)?.realm,choices=Array.from(cards.values()).filter(s=>regular(s.engine_id)&&/^1[1-4]/.test(s.engine_id)&&s.realm===realm&&s.engine_id.endsWith('1'));
        if(choices.length)g.trigger_card(choices[g.random_int(choices.length)].engine_id,idx);
      }
    }
  }
  if(p.hundred_repeat_cloud===id&&!p.hundred_repeating_cloud){p.hundred_repeat_cloud=null;p.hundred_repeating_cloud=true;try{g.trigger_card(id,idx);}finally{p.hundred_repeating_cloud=false;}}
  if(p.hundred_counter_chase&&g.get_n_different_five_elements(0)===2&&
    (g.cards_have_overcoming_interaction(p.last_card_id,id)||p.replay1810&&g.cards_have_overcoming_interaction(id,p.last_card_id)))g.chase();
  if(p.hundred_spirit_attack&&p.trigger_depth<=1)g.atk(p.hundred_spirit_attack+Math.floor(g.get_debuff_count(0)/2),true);
  if(!p.is_temporary_card&&hasHundred(p,5001)&&grid(p,5001)===idx&&regular(id)&&cards.get(id)?.realm==='炼气')g.chase();
  if(!p.is_temporary_card&&hasHundred(p,5009)&&grid(p,5009)===idx&&regular(id)&&['炼气','筑基'].includes(cards.get(id)?.realm)&&!p.hundred_doubling){
    // 1.8.10 的双生只重复一级效果。保留槽内原牌，避免重复触发临时复制。
    const first=id.slice(0,-1)+'1';
    const copy=p.replay1810&&cards.get(first)?.stage==='等级 1'&&name(first)===name(id)?first:id;
    p.hundred_doubling=true;try{g.trigger_card(copy,idx);}finally{p.hundred_doubling=false;}
  }
  if(!p.is_temporary_card&&hasHundred(p,13006)&&grid(p,13006)===idx&&p.strategy_counts['刻纹13006']&&!p.strategy_counts['追击刻纹已用']){p.strategy_counts['追击刻纹已用']=true;g.atk(6,true);}
}
export function hundredAttack(g,idx){
  const p=g.players[idx],q=g.players[1-idx];
  if(hasHundred(q,3004)&&strategyOnce(q,'龙影潜遁')){q.water_spirit_dive_stacks++;q.hundred_dive=true;}
  if(p.hundred_poison){g.increase_idx_debuff(1-idx,'internal_injury',p.hundred_poison);p.hundred_poison=0;}
  if(p.hundred_attack_cost)g.reduce_idx_hp(idx,p.hundred_attack_cost,false);
}
export function hundredTurn(g){
  const p=g.players[0];
  p.previous_injury=p.round_injury||0;p.round_injury=0;p.drain_turn=false;p.post_injury=false;
  p.hundred_fist_cover=false;
  if(hasHundred(p,31024)&&p.hp*2<p.max_hp&&strategyOnce(p,'孤处生奇'))g.heal(4*p.qi);
  if(hasHundred(p,33007)&&p.hundred_turn===3){g.reduce_idx_hp(0,p.replay1810?8:12,false);g.add_c_of_x(2,'guard_up');}
  if(p.hundred_extra_chases){p.max_chases-=p.hundred_extra_chases;p.hundred_extra_chases=0;}
  if(p.hundred_regen_injury){g.add_c_of_x(p.hundred_regen_injury,'internal_injury');g.add_c_of_x(p.hundred_regen_injury,'regen');}
  if(p.hundred_dive){g.reduce_idx_x_by_c(0,'water_spirit_dive_stacks',1);p.hundred_dive=false;}
}
export function hundredAfterTurn(g){
  const p=g.players[0];if(p.hundred_extra_water){p.hundred_extra_water=false;g.do_force_of_water();}
  if(hasHundred(p,7138))g.def(Math.floor(p.force_of_water/2));
  const has=n=>hasHundred(p,n),life=n=>{g.add_c_of_x(n,'max_hp');g.heal(n);};
  if(has(31020)&&p.hexagram===7&&strategyOnce(p,'定魂卦术')){g.reduce_idx_hp(0,5,false);g.players[1].cannot_act_stacks++;}
  if(has(31035)&&p.def){const v=Math.min(12,p.def);g.reduce_c_of_x(v,'def');life(v);}
  if(has(31041)&&g.get_debuff_count(0)>0){
    const before=p.styx;g.reduce_random_debuff_by_c_n_times(1,1);g.add_c_of_x(1,'max_force');if(p.styx<before)g.qi(1);
  }
  if(has(31050)&&p.hexagram>=8)g.heal(2*p.hexagram);
  if(has(33002)&&p.qi>=2){g.reduce_c_of_x(1,'qi');life(6);}
  if(has(33005)&&!p.this_turn_attacked)life(3);
  if(has(33009)&&p.this_turn_attacked)g.def(4);
  if(p.hundred_sand_divisor)g.deal_damage(Math.floor(p.def/p.hundred_sand_divisor));
}
export function hundredQi(g,idx,amount){const p=g.players[idx];return amount+(amount>0&&p.hundred_qi_ready&&strategyOnce(p,'龙吟聚灵')?2:0);}
export function hundredAttackBonus(p,slot){return hasHundred(p,3003)&&slot>=4?1:0;}
