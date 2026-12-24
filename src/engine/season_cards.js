// 百家之道轮换牌：编号、费用与牌文来自本次固定的客户端配置和百科快照。
import {snapshot} from './database.js';
import {swogi} from './card_info.js';

export const seasonState=p=>p.season_state??={starLinks:0,scatter:0,scatterPower:0,overflow:0,earthReturn:0,elbow:0};
const cardRows=new Map(snapshot.stages.filter(s=>s.engine_id).map(s=>[s.engine_id,s]));
const levelOf=id=>Number(id.slice(-1));
const flagElements=[['wood','木'],['fire','火'],['earth','土'],['metal','金'],['water','水']];
const flagHands=new Map(flagElements.map(([element,label])=>[element,['阵','印'].map(kind=>
  snapshot.stages.find(s=>s.name===label+'灵'+kind&&s.stage==='等级 3').engine_id)]));
export function inferFlagHand(selected,estimate=null) {
  const counts=Object.fromEntries(flagElements.map(([e])=>[e,0])),first={};
  for(const [i,s] of selected.entries()){
    if(s.ignored)continue;
    for(const [e]of flagElements)if(swogi[s.engine_id]?.['is_'+e+'_spirit']){counts[e]++;first[e]??=i;}
  }
  const multi=selected.some(s=>!s.ignored&&/\d+攻[×x]\d+|每击伤/.test(s.effect.replace(/\s/g,'')));
  const woodFire=selected.some(s=>!s.ignored&&s.name==='木灵·暗香')&&counts.wood>0&&counts.fire>0&&multi;
  const candidates=flagElements.filter(([e])=>counts[e]>0).sort(([a],[b])=>counts[b]-counts[a]||first[a]-first[b]);
  const element=woodFire?'water':candidates[0]?.[0]||'water';
  const cards=flagHands.get(element).slice();
  if(estimate){
    const flags=selected.map((s,i)=>({s,i})).filter(({s})=>!s.ignored&&s.name==='五行阵旗');
    const cap=Math.max(1,...flags.map(({s})=>levelOf(s.engine_id)));
    // 多张阵旗共用同一组假设，实际触发时逐张受自身等级限制。仅偶数格会用到印。
    const targets=[estimate.flag(element,cap,false),flags.some(({i})=>i%2)?
      estimate.flag(element,3,true):{element,level:3}];
    const adjusted=targets.flatMap((t,k)=>t?[flagHands.get(t.element)[k].slice(0,-1)+t.level]:[]);
    if(adjusted.join()!==cards.join()){
      return {cards:adjusted,assumption:{kind:'五行阵旗手牌推测',name:'五行阵旗',corrected:true,counts,
        cards:adjusted.map(id=>({name:cardRows.get(id).name,level:levelOf(id)})),
        description:'在五行搭配规则上按天梯估计可触发的灵阵、灵印及等级，只作用于阵旗'}};
    }
  }
  return {cards,assumption:{kind:'五行阵旗手牌推测',name:'五行阵旗',element,counts,
    cards:cards.map(id=>({name:cardRows.get(id).name,level:3})),
    description:(woodFire?'木火暗香多段体系优先水灵阵、水灵印':candidates.length?'按上阵五行数量最多者推断，并列取最先出现的五行':'无五行证据，暂按水灵阵、水灵印估算')+
      '；未知手牌等级按3级估算，灵阵仍受阵旗等级限制；不改写手牌数量或其它手牌效果'}};
}
export function registerSeasonCards(actions) {
  const register=(name,fn)=>{
    for(const row of snapshot.stages.filter(s=>s.name===name&&s.engine_id)) actions[row.engine_id]=g=>fn(g,levelOf(row.engine_id));
  };
  const healMax=(g,n)=>{g.add_c_of_x(n,'max_hp');g.heal(n);};
  // 这五组只接受实际持牌。开局激活与使用时的供气、回血分别结算。
  register('五行花钿',(g,l)=>{g.qi(l+1);healMax(g,(l+1)*g.get_n_different_five_elements(0));});
  register('灵猫踏云',(g,l)=>{g.qi(2*l-1);g.continuous();g.add_c_of_x(1,'lithe_as_cat_stacks');});
  register('符刀·斩怨',(g,l)=>{
    const p=g.players[0];g.atk(6+4*l);g.continuous();
    p.talisman_activation_damage=2+2*l+(p.talisman_activation_damage||0);
  });
  register('逆境不弃',(g,l)=>{
    const [p,enemy]=g.players,n=5+3*l;
    const behind=p.hp<enemy.hp;
    g.atk(p.destiny<enemy.destiny?2*n:n);
    if(behind)g.heal(n);
    if(p.cultivation<enemy.cultivation)g.add_c_of_x(n,'agility');
  });
  register('疾驰不休',(g,l)=>{g.atk(8+2*l);g.add_c_of_x(5+5*l,'agility');});
  register('飞燕灵剑',(g,l)=>{for(let i=0;i<2;i++)g.atk(3+2*l);});
  register('狂剑·赤霄',(g,l)=>{g.add_c_of_x(Math.min(l,g.players[0].unrestrained_sword_count),'increase_atk');g.atk(6);});
  register('巨象灵剑',(g,l)=>{for(let i=0;i<3;i++)g.atk(3);g.add_c_of_x(l+1,'increase_atk');});
  register('云剑·灵海',(g,l)=>{g.atk(1);g.qi(l+2);g.add_c_of_x(2,'cloud_sea');if(g.if_cloud_hit()){g.players[0].cloud_sword_chain_count+=l;g.players[0].cloud_sword_used_count+=l;}});
  register('浮云飘零步',(g,l)=>{g.qi(1);g.add_c_of_x(l+2,'cloud_sea');if(g.players[0].currently_triggering_card_idx%2===0){const p=g.players[0],n=12+p.qi*l;p.season_heal_def=true;try{g.heal(n);}finally{p.season_heal_def=false;}}else g.add_c_of_x(7+3*l,'agility');});
  register('云剑·月华',(g,l)=>{const p=g.players[0];healMax(g,3+5*l+Math.min(100*l,2*(p.increase_atk+p.sword_intent)));if(g.if_cloud_hit())for(let i=0;i<l+2;i++)g.atk(1);});
  register('剑影流光',(g,l)=>{g.add_c_of_x(l,'sword_intent');g.def(Math.min([0,8,13,18][l],g.players[0].qi+g.players[0].sword_intent));g.chase();});
  register('千刃剑阵',(g,l)=>{const attack=1+Math.floor(g.players[0].def/5);for(let i=0;i<l+3;i++)g.atk(attack);});
  register('雷震金莲',(g,l)=>{g.atk(g.rand_range(1,9+2*l));if(g.if_c_pct(1))g.atk(3+2*l,true);g.add_c_of_x(2,'hexproof');});
  register('神龙摆尾',(g,l)=>{
    g.heal(3+4*l);
    // 下一动的指针已前进到后继牌，从那里回退两格才是本牌的前一张。
    if(!g.if_post_action())g.add_c_of_x(g.players[0].replay1810?2:1,'skip_to_previous_card_stacks');
    else g.def(Math.floor(g.players[0].hp_gained_this_turn/2));
  });
  register('星弈·连',(g,l)=>{g.atk(1);g.qi(l+1);seasonState(g.players[0]).starLinks+=l+1;});
  register('拨草寻蛇',(g,l)=>{if(l>1)g.add_enemy_c_of_x(l-1,'internal_injury');g.add_enemy_c_of_x(1,'snake_shadow');g.chase();});
  register('灵元外放',(g,l)=>{seasonState(g.players[0]).overflow=Math.max(seasonState(g.players[0]).overflow,l+2);g.qi(l+1);g.heal(4+g.players[0].qi);});
  register('星弈·尖',(g,l)=>{for(let i=0;i<l+1;i++)g.atk(5);if(g.players[0].currently_triggering_card_idx%2===0)g.add_c_of_x(3,'star_power');else{const n=Math.min(2,g.players[0].star_power);g.reduce_c_of_x(n,'star_power');g.add_c_of_x(n,'guard_up');}});
  register('风雷涌动',(g,l)=>{g.qi(1);const p=g.players[0],idx=p.currently_triggering_card_idx,near=[g.get_prev_idx(idx),g.get_next_idx(idx)],n=g.rand_range(1,6+5*l);if(near.some(i=>swogi[p.cards[i]].is_thunder))g.atk(n);else g.def(n);if(g.if_c_pct(10))g.chase();});
  register('魂咒卦诀',(g,l)=>{
    const p=g.players[0],odd=p.currently_triggering_card_idx%2===0;
    g.add_c_of_x(l+1+(g.get_debuff_count(1)>0?2:0),'hexagram');
    g.add_enemy_c_of_x(!odd&&p.replay1810?Math.ceil(l/2):l,odd?'internal_injury':'wound');
  });
  register('双生印',(g,l)=>{for(let i=0;i<2;i++)g.atk(l+3);const p=g.players[0],a=g.get_next_idx(p.currently_triggering_card_idx),b=g.get_next_idx(a);g.activate_element_of_card(p.cards[a]);g.activate_element_of_card(p.cards[b]);if(g.cards_have_generating_interaction(p.cards[a],p.cards[b]))g.def(3*l);});
  register('五行阵旗',(g,l)=>{const p=g.players[0],hand=p.five_elements_flag_hand_cards??p.hand_cards;const use=(kind,max)=>{const id=hand.find(id=>new RegExp('^(木|火|土|金|水)灵'+kind+'$').test(cardRows.get(id)?.name||''));if(id)g.trigger_card(id.slice(0,-1)+Math.min(max,levelOf(id)),p.currently_triggering_card_idx);};use('阵',l);if(p.currently_triggering_card_idx%2===0){g.reduce_idx_hp(0,10,false);g.chase();}else use('印',3);});
  register('木灵·散枝叶',(g,l)=>{g.qi(l+2);if(g.if_wood_spirit()){const p=g.players[0];seasonState(p).scatter+=l+(p.replay1810?2:1);}});
  register('火灵·燃烬灭',(g,l)=>{const p=g.players[0];let n=6+3*l;if(g.if_fire_spirit())n+=(l+1)*p.increase_atk;if(g.if_earth_spirit())n+=Math.floor(p.def/3);if(g.if_metal_spirit())n+=Math.floor(p.penetrate/2);g.reduce_idx_hp(1,n,false);g.reduce_idx_max_hp(1,n);});
  register('土灵·逐尘步',(g,l)=>{g.def(5*(l-1));seasonState(g.players[0]).earthReturn++;if(g.if_earth_spirit())g.add_c_of_x(10,'agility');});
  register('水灵·雨纷纷',(g,l)=>{g.add_c_of_x(l,'force_of_water');healMax(g,7+3*l);if(g.if_water_spirit())g.atk(1+g.players[0].force_of_water);if(g.if_wood_spirit())g.atk(1+g.players[0].qi);});
  register('金灵·浪淘沙',(g,l)=>{g.qi(l);g.add_c_of_x(2*l,'penetrate');if(g.if_metal_spirit()||g.if_water_spirit())g.chase();});
  register('霸王举鼎',(g,l)=>{g.qi(l);g.physique(l+1);g.add_c_of_x(1,'increase_atk');});
  register('意气风发',(g,l)=>{g.add_c_of_x(1,'max_force');g.add_c_of_x(1,'force');g.atk(5+3*l+Math.min(2+2*l,g.players[0].qi+g.players[0].force));});
  register('镇岳掌',(g,l)=>{if(g.players[0].currently_triggering_card_idx%2===0)g.physique(4);else g.add_c_of_x(3,'force');g.atk(1+5*l+Math.floor(g.players[0].physique/10));});
  register('崩拳·飞肘',(g,l)=>{g.atk(3+3*l);g.add_c_of_x(l+4,'agility');seasonState(g.players[0]).elbow++;});
  register('闪身侧袭',(g,l)=>{g.atk([0,8,13,14][l]);g.add_c_of_x(l===3?2:1,'increase_atk');const p=g.players[0],qi=Math.min(2,p.qi),force=Math.min(2-qi,p.force);g.reduce_c_of_x(qi,'qi');g.reduce_c_of_x(force,'force');g.add_c_of_x(5*(qi+force),'agility');});
  register('百愈散手',(g,l)=>{const p=g.players[0];g.heal(Math.floor((4+2*l+p.increase_atk)*(1+p.force/10)));const n=2+Math.floor(p.hp_gained/15);for(let i=0;i<l+2;i++)g.atk(n);});
  register('冥灵血影步',(g,l)=>{g.qi(l+1);g.heal(5);g.add_c_of_x(l,'internal_injury');g.add_c_of_x(Math.min(9+2*l,g.players[0].qi+g.get_debuff_count(0)),'agility');});
  register('修罗玄气斩',(g,l)=>{
    const p=g.players[0],start=p.damage_dealt_to_hp_by_this_card_atk;
    for(const n of [p.qi,g.get_debuff_count(0)]){
      const before=p.damage_dealt_to_hp_by_this_card_atk;
      g.atk(2+3*l+n);
      if(!p.replay1810)g.heal(Math.floor((p.damage_dealt_to_hp_by_this_card_atk-before)/3));
    }
    // 历史牌文按整张牌的击伤合计，每满三点回复一点。
    if(p.replay1810)g.heal(Math.floor((p.damage_dealt_to_hp_by_this_card_atk-start)/3));
  });
  // 本轮平衡调整：保留已有复杂流程，只在原效果之前补明确新增项。
  const prepend=(name,fn)=>{for(const row of snapshot.stages.filter(s=>s.name===name&&s.engine_id)){const old=actions[row.engine_id],l=levelOf(row.engine_id);actions[row.engine_id]=g=>{fn(g,l);old(g);};}};
  prepend('阴符玉简',g=>healMax(g,3));
  prepend('无极卦盘',g=>g.add_c_of_x(1,'hexagram'));
  prepend('狂雷电闪',(g,l)=>g.qi(l===3?2:1));
  prepend('回响阵纹',(g,l)=>healMax(g,3*l-1));
  prepend('须弥阵纹',(g,l)=>g.def(4*l-2));
  register('弱体符',(g,l)=>{g.add_enemy_c_of_x(l+2,'weaken');g.consumption();});
  register('落纸云烟',(g,l)=>{const n=g.rand_range(0,2);if(n===0)g.def(12+8*l);if(n===1)g.heal(12+8*l);if(n===2)g.add_c_of_x(l,'guard_up');});
  register('诸事不宜',(g,l)=>{g.def(6);g.add_enemy_c_of_x(l+1,'nothing_is_appropriate_stacks');});
  register('命运轮回',(g,l)=>{healMax(g,5+5*l);g.continuous();g.add_c_of_x(2+2*l,'fate_reincarnates_stacks');});
  register('灵羽',(g,l)=>{for(let i=0;i<l+1;i++)g.atk(2);g.qi(l===3?3:1);g.physique(1);g.add_c_of_x(l+4,'agility');});
  register('气旋掌',(g,l)=>{g.qi(Math.floor(g.players[0].physique/15));for(let i=0;i<2;i++)g.atk([0,1,3,6][l]+g.players[0].qi);});
  // 客户端按真实境界判化神，先整除身法再加倍；体魄上限不能代表境界。
  register('御风飞闪',(g,l)=>{g.physique(2);g.add_c_of_x(6+2*l,'agility');g.deal_damage(Math.floor(g.players[0].agility/2)*(g.players[0].realm>=5?2:1));});
  register('浑天运笔',(g,l)=>{g.qi(2*l);g.def(2);const p=g.players[0],id=p.cards[g.get_next_idx(p.currently_triggering_card_idx)];if(['wood','fire','earth','metal','water'].some(e=>swogi[id]['is_'+e+'_spirit'])){g.activate_element_of_card(id);g.chase();}});
  prepend('幻·岿然不动',g=>g.add_c_of_x(2,'max_force'));
  register('幻·暗鸦灵剑',(g,l)=>{g.atk(2+2*l);g.def(l*g.players[0].qi);g.chase();});
  register('百草神炼鼎',g=>{g.qi(4);healMax(g,24);});
  register('幻·斩草除根',(g,l)=>g.do_fire_spirit_blazing_praerie([0,8,10,12][l]+(l===1?3:4)*g.exhaust_x('qi')+(l===3?4:3)*g.exhaust_x('hexagram')));
  prepend('幻·锻骨',(g,l)=>{g.heal(5*l);});
  register('幻·气沉丹田',(g,l)=>{g.qi(l+1);g.heal(5+l);g.add_c_of_x(3,'m_sinking_qi_stacks');});
  register('幻·飞星刺',(g,l)=>{g.atk(5);g.add_c_of_x(l,'star_power');if(!g.if_star_point())g.chase();});
  register('幻·浑天印',(g,l)=>{g.atk(5);g.qi(2*l);g.activate_next_slots(1);});
  register('幻·坤卦',(g,l)=>{g.def(1+3*l);g.add_c_of_x([0,3,4,5][l],'hexagram');g.add_c_of_x(1+Math.floor(g.players[0].hexagram/3),'finishing_touch_stacks');});
  register('幻·灵犀剑阵',(g,l)=>{g.def(4+4*l);g.qi(Math.floor(g.players[0].def/4));});
  register('幻·罗刹扑',(g,l)=>{
    g.qi(1);const q=g.players[1];let wound=0;
    for(const key of ['internal_injury','decrease_atk','weaken','flaw','entangle','styx','indigestion']){wound+=q[key];g.reduce_idx_x_by_c(1,key,q[key]);}
    g.increase_idx_debuff(1,'wound',wound);for(let n=0;n<2;n++)g.atk(3+3*l);
  });
  register('幻·藕断丝连',(g,l)=>{g.atk(6);g.add_c_of_x(l+2,'regen');const n=6+3*l+g.players[0].regen;g.add_c_of_x(n,'max_hp');if(g.if_post_action())g.heal(n);});
  register('幻·生机绽放',(g,l)=>{g.qi(1);healMax(g,5+5*l);g.continuous();g.add_c_of_x(5+5*l,'m_vitality_blossom_stacks');});
  register('幻·死缠烂打',(g,l)=>{g.physique(2*l+1);for(const idx of [0,1]){g.increase_idx_debuff(idx,'internal_injury',2*l+1);g.players[idx].m_endless_entanglement_stacks+=Math.floor(g.players[0].physique/30);}});
  register('幻·星罗棋布',(g,l)=>{g.qi(2);g.add_c_of_x(l+1,'star_power');g.add_c_of_x(2+2*l,'m_dotted_around_stacks');});
  register('幻·流水无情',(g,l)=>{g.add_enemy_c_of_x(l===1?2:3,'internal_injury');g.continuous();g.add_enemy_c_of_x(1,'m_ruthless_water_stacks');});
  register('幻·斗转星移',(g,l)=>{g.become_star_point(l);g.continuous();g.add_c_of_x(2*l,'m_shifting_stars_stacks');});
  register('幻·土灵阵',(g,l)=>{g.add_c_of_x(1,'force_of_water');g.activate_earth_spirit();g.activate_water_spirit();g.continuous();g.add_c_of_x(l===3?Number.MAX_SAFE_INTEGER:l===2?10:4,'m_earth_spirit_formation_stacks');});
  // 百家修道者授予的专属牌，不加入普通随机牌池。
  for(const c of snapshot.hundredSchools.grantCards)for(const s of c.stages){
    const row=snapshot.stages.find(r=>r.gameId===s.gameId),n=s.params;
    actions[row.engine_id]=g=>{
      const p=g.players[0],idx=p.currently_triggering_card_idx;
      switch(c.name){
        case '逍遥游':g.atk(s.attack);g.chase();p.max_chases++;p.hundred_extra_chases=(p.hundred_extra_chases||0)+1;break;
        case '獾之力':g.deal_damage(n[0]);g.consumption();break;
        case '龟之力':
          g.def(s.def);
          if(p.replay1810)g.increase_idx_max_hp(0,n[0]);
          g.consumption();break;
        case '鼠之力':
          if(g.tableSettlement)p.tableAnimalCost=(p.tableAnimalCost||0)+1+Math.floor(s.gameId/10000);
          g.qi(s.qi);g.def(s.def);g.consumption();break;
        case '狸之力':g.heal(n[0]);g.add_c_of_x(n[1],'destiny');g.consumption();break;
        case '鹦之力':
          if(g.tableSettlement)p.tableAnimalCost=(p.tableAnimalCost||0)+1+Math.floor(s.gameId/10000);
          g.heal(n[0]);g.consumption();break;
        case '极·画龙点睛':p.hundred_upgrade_count=(p.hundred_upgrade_count||0)+n[0];g.chase();g.consumption();break;
        case '狂剑·云寂':healMax(g,n[0]);g.continuous();p.hundred_cloud_silence=true;break;
        case '极·灯焰飞舞':g.atk(s.attack);for(let i=0;i<n[0];i++)g.add_enemy_c_of_x(g.rand_range(n[1],n[2]),'internal_injury');break;
        case '极·锻体不息':g.atk(s.attack);g.physique(s.physique+Math.floor(p.hp_lost/n[0]));break;
        case '极·双鸳逆克':g.qi(s.qi);g.def(s.def);g.add_c_of_x(n[0],'agility');{const a=p.cards[g.get_prev_idx(idx)],b=p.cards[g.get_next_idx(idx)];if(g.cards_have_overcoming_interaction(a,b))g.activate_element_of_card(b);}break;
        case '极·镇印心法':g.chase();g.continuous();p.hundred_activate_damage=(p.hundred_activate_damage||0)+n[0];break;
        case '极·灵羽':for(let i=0;i<s.attackCount;i++)g.atk(s.attack);g.qi(s.qi);g.physique(s.physique);g.add_c_of_x(n[0],'agility');break;
        case '流沙秘印':g.def(s.def);g.activate_earth_spirit();g.chase();break;
        case '灵玄不息':g.qi(s.qi);g.add_c_of_x(4,'agility');g.continuous();p.hundred_spirit_attack=(p.hundred_spirit_attack||0)+n[0];break;
        case '极·霸王举鼎':g.qi(s.qi);g.physique(s.physique);g.add_c_of_x(n[0],'increase_atk');break;
        case '极·火灵轰爆':g.qi(s.qi);g.add_c_of_x(n[0],'increase_atk');if(g.if_fire_spirit()){const a=n[1]+p.increase_atk;g.reduce_idx_hp(1,a,false);g.reduce_idx_max_hp(1,a);}break;
        case '极·冥心入玄':g.physique(s.physique);g.add_c_of_x(n[1],'agility');g.continuous();p.hundred_regen_injury=(p.hundred_regen_injury||0)+n[0];break;
        case '修罗玄龙棍':for(const who of [0,1]){g.increase_idx_debuff(who,'internal_injury',n[0]);g.increase_idx_debuff(who,'weaken',n[1]);}if(g.if_fist_stance())g.heal(n[2]*g.get_debuff_count(0));if(g.if_stick_stance())g.deal_damage(n[2]*g.get_debuff_count(0));g.switch_stance();break;
        case '云剑·月旋':{const a=p.sword_intent;g.reduce_c_of_x(a,'sword_intent');g.add_c_of_x(a,'increase_atk');for(let i=0;i<s.attackCount;i++)g.atk(s.attack);}break;
        case '天髓逆克诀':g.qi(s.qi);for(const card of p.cards)g.activate_element_of_card(card);g.continuous();p.hundred_counter_chase=true;break;
        case '浮云连环步':g.qi(p.replay1810?s.qi-1:s.qi);g.add_c_of_x(n[0],'cloud_sea');if(idx%2===0)p.hundred_next_cloud_double=true;else g.add_c_of_x(n[1],'agility');break;
        case '云剑·追影':g.atk(s.attack);g.add_c_of_x(n[0],'increase_atk');if(p.hundred_has_chased)g.chase();break;
        case '星弈·渡':g.qi(s.qi);g.add_c_of_x(n[0],'max_hp');g.heal(p.qi+p.star_power);if(p.is_star_point[idx]||g.if_post_action())g.chase();break;
        case '星弈·镇':for(let i=0;i<s.attackCount+(g.get_debuff_count(1)>0?1:0);i++)g.atk(s.attack);if(p.is_star_point[idx])g.add_enemy_c_of_x(n[0],'entangle');break;
        default:throw Error('百家之道专属牌未接入：'+c.name);
      }
    };
  }
}

export function beforeSeasonCard(g,id,idx) {
  const p=g.players[0],s=seasonState(p),name=cardRows.get(id)?.name||'';
  if(s.starLinks>0&&name.startsWith('星弈')){s.starLinks--;if(p.is_star_point[idx])g.add_c_of_x(1,'star_power');else{p.is_star_point[idx]=true;g.heal(5);}}
  if(s.scatter>0){s.scatter--;const n=1+p.increase_atk,before=g.players[1].hp;g.reduce_idx_hp(1,n,false);g.heal(Math.max(0,before-g.players[1].hp));}
  // 崩天步使其它牌也视作崩拳；连崩只触发、不清除这次增益。
  if(s.elbow>0&&g.is_crash_fist(id)){g.add_enemy_c_of_x(s.elbow,'flaw');if(!swogi[id].is_crash_fist_continue)s.elbow=0;}
}
export function afterSeasonTurn(g) {const s=seasonState(g.players[0]);s.overflow=Math.max(0,s.overflow-1);}
