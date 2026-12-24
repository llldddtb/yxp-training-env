// 季中新增牌直接读取当前客户端各等级参数。准备道具不进入战斗注册表。
import {snapshot} from './database.js';
import {swogi} from './card_info.js';

const effects={
  '守株待兔':({g,s})=>{g.def(s.def);g.consumption();},
  '金灵·悠然':({g,p,s,n})=>{
    g.qi(s.qi);g.add_c_of_x(Math.floor(p.penetrate*n[0]/100),'penetrate');
    if(['wood','fire','earth','metal','water'].some(e=>p['activate_'+e+'_spirit_stacks']>0))g.chase();
  },
  '崩拳·合气':({g,p,s,n})=>{g.atk(s.attack);g.add_c_of_x(n[0],'agility');p.later_crash_fist_poke_stacks+=Math.floor(p.agility/2);},
  '调虎离山':({g,n})=>{if(g.if_post_action()){g.atk(n[1]);g.chase();}},
  '极·阴符玉简':({g,q,n})=>{g.add_enemy_c_of_x(n[0],'weaken');g.add_enemy_c_of_x(n[1],'flaw');g.chase();g.continuous();q.jade_scroll_of_yin_symbol_stacks++;},
  '逍遥心法':({g,p,n})=>{g.continuous();p.free_normal_gain=(p.free_normal_gain||0)+n[0];},
  '魔剑·灵斩':({g,p,s,n})=>{g.qi(s.qi);g.atk(s.attack+p.total_qi_gained*n[0]);},
  '魔剑·盘蛇':({g,p,s})=>{for(let i=0;i<s.attackCount;i++){g.atk(s.attack);g.add_enemy_c_of_x(p.damage_dealt_to_hp_by_atk,'internal_injury');}},
  '魔剑·铸锋':({g,p,s,n})=>g.atk(s.attack+p.played_card_count*n[0]),
  '魔剑·千锋':({g,p,s,n})=>g.atk(s.attack+p.attack_count*n[0]),
  '魔剑·泣血':({g,p,s,n,life})=>{life(n[1]);g.atk(s.attack+Math.floor(p.hp_lost/n[0]));},
  '魔剑·养战':({g,p,s,n})=>{g.def(s.def);g.heal(n[0]);g.atk(s.attack+Math.floor(p.total_def_gained/n[1])+Math.floor(p.hp_gained/n[1]));},
  '魔剑·攻守':({g,p,s,n})=>{const gain=p.played_card_count*n[0];g.atk(s.attack+gain);g.def(s.def+gain);},
  '魔剑·狂舞':({g,p,s})=>{p.dream_revitalized_doublings=p.demon_count||0;g.atk(s.attack);g.chase();},
  '魔剑·炼魄':({g,p,s,n})=>{g.atk(s.attack);const gain=p.played_card_count*n[1];g.def(s.def+gain);g.heal(n[0]+gain);},
  '魔剑·汲魂':({g,q,s,n,hits})=>{hits();const lost=g.reduce_idx_hp(1,(q.loss_events||0)*n[0],false);if(lost>0)g.heal(lost);},
  '魔剑·七伤':({g,s})=>{g.atk(s.attack+g.get_debuff_count(0));g.atk(s.attack+g.get_debuff_count(1));},
  '魔剑·飞闪':({g,p,s,hits})=>{hits();if(p.total_qi_gained>0)g.chase();g.qi(s.qi);},
  '魔剑·枯荣':({g,p,n,idx})=>{const v=n[0]+p.played_card_count*n[1];if(idx%2)g.heal(v);else g.def(v);g.add_c_of_x(n[2],'agility');},
  '星落山河':({g,n,life,hits})=>{life(n[0]);g.chase();if(g.if_post_action())hits();},
  '旋灯卦转':({g,p,s,n,idx})=>{g.add_c_of_x(s.hexagram,'hexagram');const v=p.hexagram;if(idx%2){g.qi(v*n[1]);g.heal(v*n[2]);}else g.add_c_of_x(v*n[0],'star_power');},
  '云剑·百鸟':({g,p,s,n})=>{g.qi(s.qi);g.continuous();p.birds_damage=(p.birds_damage||0)+n[0];},
  '霜华剑阵':({g,p,s,n})=>{g.def(s.def+p.played_sword_formation_count*n[0]);g.chase();},
  '水灵·忘忧':({g,p,n,life})=>{
    if(g.if_water_spirit())life(n[0]+p.force_of_water);
    for(const i of [0,1]){
      for(const key of ['internal_injury','decrease_atk','weaken','flaw','entangle','wound','styx'])
        g.reduce_idx_x_by_c(i,key,n[1]);
      g.increase_idx_x_by_c(i,'cannot_act_stacks',1);
    }
  },
  '破军攻势':({g,p,hits})=>{g.add_c_of_x(p.hp_cost_card_count,'increase_atk');hits();},
  '冥威':({g,p,n})=>{g.add_c_of_x(n[0],'styx');const v=p.styx;g.reduce_c_of_x(v,'styx');g.add_c_of_x(v,'max_force');g.add_c_of_x(v,'force');},
  '金水秘印':({g,p,n,idx})=>{g.activate_metal_spirit();g.add_c_of_x(n[0]+p.force_of_water,'penetrate');if(p.used_water||swogi[p.cards[g.get_next_idx(idx)]].is_water_spirit)g.chase();},
  '魔剑·凝气':({g,p,s,n})=>{g.atk(s.attack);g.qi(s.qi);g.add_c_of_x(Math.floor(p.qi/n[0]),'increase_atk');},
  '魔剑·屠灭':({g,q,s,n})=>g.atk(s.attack+Math.floor((q.initial_battle_hp??q.max_hp)/n[0]),false,true),
  '魔剑·气刃':({g,p,n,hits})=>{hits();const qi=p.qi;g.reduce_c_of_x(qi,'qi');for(let i=0;i<Math.floor(qi/n[0]);i++)g.atk(n[1]);},
  '魔剑·吞岳':({g,p,q,s,n,life})=>{const v=g.if_post_action()?q.largest_loss||0:0;g.atk((p.replay1810?1:s.attack)+v);life(n[0]+(p.replay1810?6:0)+v);},
  '魔剑·须臾':({g,s,n})=>{g.def(s.def);g.deal_damage(n[0]);g.add_c_of_x(n[1],'agility');if(!g.players[0].can_post_action[g.players[0].currently_playing_card_idx])g.players[0].skip_next_card_stacks+=n[2];
    if(g.if_post_action())g.players[0].hundred_upgrade_count=(g.players[0].hundred_upgrade_count||0)+n[3];},
  '魔剑·回锋':({g,p,s,n})=>{
    // 基础攻和按上回合击伤追加的攻击分别消耗护体，本动巡林的击伤不计入追加量。
    const extra=(p.previous_injury||0)*n[0];
    g.atk(s.attack);
    if(extra>0)g.atk(extra,true);
  },
  '魔剑·追魂':({g,p,s,n})=>{g.atk(s.attack);(p.chasing_swords??=[]).push(n[0]);},
  '极·剑挡':({g,s})=>{g.def(s.def);g.add_c_of_x(s.swordIntent,'sword_intent');
    if(!g.players[0].can_post_action[g.players[0].currently_playing_card_idx])g.set_x_up_to_c('guard_up',s.params[0]);},
  '极·百鸟灵剑诀':({g,s,n})=>{g.qi(s.qi);g.chase();g.continuous();g.add_c_of_x(n[0],'centibird_spirit_sword_rhythm_stacks');},
  '极·星弈虎':({g,p,s,n,idx})=>{g.atk(s.attack);g.add_enemy_c_of_x(n[0],'weaken');if(p.is_star_point[idx])g.chase();},
  '极·反震心法':({g,n,life})=>{life(n[1]);g.continuous();g.add_c_of_x(n[0],'repel_citta_dharma_stacks');g.chase();},
  '极·木灵疏影':({g,n,hits})=>{hits();if(g.if_wood_spirit())g.add_c_of_x(n[0],'increase_atk');},
  '极·崩拳撼':({g,s,n})=>{g.atk(s.attack);g.add_c_of_x(n[0],'crash_fist_shake_stacks');g.add_c_of_x(n[1],'agility');}
};
export function registerMidseason(actions){
  for(const s of snapshot.clientUpdate.cards){
    const run=effects[s.name];if(!run)continue;
    actions[s.engineId]=g=>{
      const [p,q]=g.players;
      run({g,p,q,s,n:s.params,idx:p.currently_triggering_card_idx,
        life:v=>{g.add_c_of_x(v,'max_hp');g.heal(v);},
        hits:()=>{for(let i=0;i<s.attackCount;i++)g.atk(s.attack);}});
    };
  }
}
