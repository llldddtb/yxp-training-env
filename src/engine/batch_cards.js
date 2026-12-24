// 本批新增牌的执行规则；名称、阶段和费用仍以SQLite为唯一资料来源。
import { stagesByName } from './database.js';

export const batchNames = [
    '极·迎风掌','极·云剑柔心','极·暗鸦灵剑','极·狂剑一式','极·灵犀剑阵',
    '定风波','定风波·解封','木灵斩','火灵斩','土灵斩','金灵斩','水灵斩',
    '极·静气心法','极·两仪阵','极·六爻绝阵','极·螳螂捕蝉','极·水灵阵',
    '极·木灵巡林','极·五行灵击','极·金灵阵','冥淬匕首','幻羽鹦','玄灵附身',
    '崩拳·伏虎','瞬影击','逍遥无影拳','百鸟曳影诀','星弈·治孤','五行忘忧梦',
    '闪转腾挪','冯虚御风','云剑·狂炎','云剑·猫影','雷闪二度','火灵·焚花印',
    '疯魔架势','万玄锻灵','紫芒星爆','水灵·劲浪','阴符绝阵','云剑·潜龙',
    '玲珑剑阵','极·盛气凌人','极·云剑猫爪','极·飞鸿踏雪','极·锟铻金环','极·水灵春雨',
];
export const batchStageByEngine = new Map();
for (const name of batchNames) for (const s of stagesByName.get(name) ?? []) {
    if (s.engine_id) batchStageByEngine.set(s.engine_id, s);
}
export const batchName = id => batchStageByEngine.get(id)?.name;
const normalAttackIds = new Set((stagesByName.get('普通攻击') ?? []).map(s=>s.engine_id));
export function createBatchState() {
    return { hp_gains:0, def_gains:0, penetrate_gains:0, qi_water_gains:0, activations:0,
        activation_damage:[], dodge:false, madness:false, water_qi:0, metal_penetrate:0,
        agility_damage:0, qi_to_sword:0, star_payment:false, debuff_damage:0,
        cloud_extra:0, tiger:0, skip_hp:0, dual_remaining:0, dual_active:null,
        thunder_twice:0, parrot_copy:false, vase_copy:false, billows_active:false };
}
const me = g => g.players[0];
const rep = (n, fn) => { for (let i=0;i<n;i++) fn(); };
const life = (g,n) => { g.increase_idx_max_hp(0,n); g.heal(n); };
const damage = (g,n) => { if (n>0) g.deal_damage(n); };
const attacks = (g,n,d) => rep(n,()=>g.atk(d));
const sustain = (g,key,n) => { g.continuous(); g.add_c_of_x(n,key); };
const batchSustain = (g,key,n) => { g.continuous(); me(g).batch[key]+=n; };

const actions = {
    '极·迎风掌': (g,l) => { g.physique(3*(l-1)); attacks(g,2,4+Math.floor(me(g).physique/7)); },
    '极·云剑柔心': (g,l) => { g.increase_idx_max_hp(0,10+10*l); g.chase(); sustain(g,'cloud_sword_softheart_stacks',l+1); },
    '极·暗鸦灵剑': (g,l) => { g.atk(6); g.qi(l); g.def(4*me(g).qi); },
    '极·狂剑一式': (g,l) => { g.atk(1+l*me(g).unrestrained_sword_count); g.chase(); },
    '极·灵犀剑阵': (g,l) => { g.def(1+5*l); const n=Math.min(4+4*l,me(g).sword_intent); g.reduce_c_of_x(n,'sword_intent'); g.qi(n); g.chase(); },
    '定风波': (g,l) => attacks(g,2+me(g).batch.activations,2+l),
    '定风波·解封': (g,l) => actions['定风波'](g,l),
    '极·静气心法': (g,l) => { g.increase_idx_max_hp(0,20); g.chase(); sustain(g,'stillness_citta_dharma_stacks',l); },
    '极·两仪阵': (g,l) => { g.qi(2); g.add_c_of_x(l+1,'hexagram'); const n=2*me(g).hexagram; g.def(n); g.heal(n); },
    '极·六爻绝阵': (g,l) => { g.chase(); sustain(g,'hexagram_formacide_stacks',l); },
    '极·螳螂捕蝉': (g,l) => {
        // 旧天梯为每段 3 攻、共两段，后招重复时已经获得加攻。
        const hit=()=>me(g).replay1810?attacks(g,2,3):attacks(g,3,2);
        hit(); g.add_c_of_x(l+1,'increase_atk'); if(g.if_post_action()) hit();
    },
    '极·水灵阵': (g,l) => { g.qi(2*(l-1)); g.chase(); batchSustain(g,'water_qi',1); },
    '极·木灵巡林': (g,l) => { g.add_c_of_x(1,'wood_thorn'); attacks(g,l+1,1); if(g.if_wood_spirit()&&me(g).hp_gained>0) g.chase(); },
    '极·五行灵击': (g,l) => g.atk(15+(l+2)*me(g).qi),
    '极·金灵阵': (g,l) => { g.activate_metal_spirit(); g.chase(); batchSustain(g,'metal_penetrate',l); },
    '冥淬匕首': (g,l) => { g.add_c_of_x(1,'internal_injury'); g.atk(4*l-2); if(g.if_injured()) g.add_enemy_c_of_x(2+me(g).internal_injury,'internal_injury'); },
    '幻羽鹦': (g,l) => {
        g.heal(4*l-2);
        const p=me(g), target=g.players[1].cards[p.currently_triggering_card_idx];
        if(p.batch.parrot_copy || !target) return;
        p.batch.parrot_copy=true;
        try { g.trigger_card(target,p.currently_triggering_card_idx); }
        finally { p.batch.parrot_copy=false; }
    },
    '玄灵附身': (g,l) => { g.qi(l+1); g.add_c_of_x(l+2,'increase_atk'); g.add_c_of_x(l+2,'decrease_atk'); g.add_c_of_x(g.get_debuff_count(0),'agility'); },
    '崩拳·伏虎': (g,l) => { g.atk(5+2*l); g.def(5+2*l); damage(g,me(g).def); me(g).batch.tiger++; },
    '瞬影击': (g,l) => { g.add_c_of_x(8,'agility'); me(g).batch.skip_hp+=l+1; },
    '逍遥无影拳': (g,l) => {
        const n=l+3+me(g).cards.filter(id=>normalAttackIds.has(id)).length;
        // 客户端每段攻击结算后才增加体魄和身法；这会影响锻骨与后续攻击。
        rep(n,()=>{ g.atk(2); g.physique(1); g.add_c_of_x(1,'agility'); });
    },
    '百鸟曳影诀': (g,l) => { g.qi([3,4,6][l-1]); batchSustain(g,'qi_to_sword',1); },
    '星弈·治孤': (g,l) => { g.qi(4); if(g.if_star_point()){ g.add_enemy_c_of_x(l+1,'weaken'); g.add_enemy_c_of_x(l+1,'flaw'); } },
    '五行忘忧梦': (g,l) => {
        life(g,6*l);
        const p=me(g), id=p.five_elements_pure_vase_cards[0];
        if(!id || p.batch.vase_copy) return;
        p.batch.vase_copy=true;
        try { g.trigger_card(id,p.currently_triggering_card_idx); }
        finally { p.batch.vase_copy=false; }
    },
    '闪转腾挪': (g,l) => g.add_c_of_x(6+3*l,'agility'),
    '冯虚御风': (g,l) => { g.heal(5*l); g.add_c_of_x(5,'agility'); batchSustain(g,'agility_damage',1); },
    '云剑·狂炎': (g,l) => { g.atk(6*l-2); if(g.if_injured()){ g.add_enemy_c_of_x(1,'wound'); g.chase(); } },
    '云剑·猫影': (g,l) => { life(g,4*l); batchSustain(g,'cloud_extra',2+2*l); },
    '雷闪二度': (g,l) => { g.add_c_of_x(2*l,'hexagram'); me(g).batch.thunder_twice++; },
    '火灵·焚花印': (g,l) => { g.activate_fire_spirit(); g.atk(4+4*l+Math.floor(me(g).qi/2)); g.reduce_idx_max_hp(1,3*me(g).damage_dealt_to_hp_by_atk); },
    '疯魔架势': (g,l) => g.add_c_of_x(l+2,'styx'),
    '万玄锻灵': (g,l) => {
        g.qi(2+2*l);
        const n=Math.min(g.get_debuff_count(0),Math.floor(me(g).physique/[25,22,20][l-1]));
        // 随机类型沿用引擎规则；先固定转换数，避免获得体魄又扩大本次转换。
        rep(n,()=>{ g.reduce_idx_random_debuff_by_c_n_times(0,1,1); g.qi(2); });
        g.physique(me(g).qi);
    },
    '紫芒星爆': (g,l) => { g.add_c_of_x(l+(me(g).replay1810?1:2),'star_power'); g.continuous(); me(g).batch.star_payment=true; },
    '水灵·劲浪': (g,l) => {
        const p=me(g), previous=p.batch.billows_active; p.batch.billows_active=g.if_water_spirit();
        try { g.atk(6+3*l); } finally { p.batch.billows_active=previous; }
        g.qi(l);
    },
    '阴符绝阵': (g,l) => { g.add_enemy_c_of_x(2,'weaken'); batchSustain(g,'debuff_damage',l+1); },
    '云剑·潜龙': (g,l) => { const n=g.if_cloud_hit()?l+1:1; g.atk(3+4*l); me(g).batch.dual_remaining+=n;
        if(me(g).dragon_ascent?.has(218)&&me(g).unrestrained_sword_count>0)g.chase(); },
    '玲珑剑阵': (g,l) => { g.qi(l+1); const n=me(g).qi; damage(g,2*n); g.add_c_of_x(n,'next_turn_def');
        if(me(g).dragon_ascent?.has(219)){g.add_c_of_x(n,'max_hp');g.heal(n);} },
    '极·盛气凌人': (g,l) => { g.add_c_of_x(7+3*l,'agility'); sustain(g,'overwhelming_power_stacks',2); },
    '极·云剑猫爪': (g,l) => { rep(l+1,()=>{g.add_c_of_x(1,'ignore_def');g.atk(4);}); g.add_c_of_x(10,'agility'); },
    '极·飞鸿踏雪': (g,l) => { g.qi(l+2); g.add_c_of_x(10,'agility'); if(g.if_post_action()) g.heal(3+3*l); },
    '极·锟铻金环': (g,l) => { g.activate_earth_spirit();g.activate_metal_spirit();g.chase();sustain(g,'kun_wu_metal_ring_stacks',l); },
    '极·水灵春雨': (g,l) => { g.add_c_of_x(2*l,'force_of_water');g.chase();sustain(g,'water_spirit_spring_rain_stacks',1); },
};
for (const [name,element,counter,divisor,stat] of [
    ['木灵斩','wood','hp_gains',3,'hp'], ['火灵斩','fire',null,5,null],
    ['土灵斩','earth','def_gains',3,'def'], ['金灵斩','metal','penetrate_gains',4,'penetrate'],
    ['水灵斩','water','qi_water_gains',5,'force_of_water'],
]) actions[name]=(g,l)=>{
    const count=counter?me(g).batch[counter]:g.players[1].times_max_hp_reduced;
    g.atk(4+6*l+3*count);
    if(!g[`if_${element}_spirit`]()) return;
    const n=Math.floor(me(g).damage_dealt_to_hp_by_atk/divisor);
    if(stat) g.add_c_of_x(n,stat);
    else { g.reduce_idx_hp(1,n); g.reduce_idx_max_hp(1,n); }
};

export function registerBatchCards(target) {
    for(const [id,s] of batchStageByEngine) target[id]=g=>actions[s.name](g,Number(s.stage.slice(-1)));
}
export function setupBatchPassives(g,index) {
    const p=g.players[index];
    p.batch.activation_damage=p.cards.filter(id=>batchName(id)==='定风波·解封').map(id=>4+Number(id.slice(-1)));
    p.batch.dodge=p.cards.some(id=>batchName(id)==='闪转腾挪');
    p.batch.madness=p.cards.some(id=>batchName(id)==='疯魔架势');
}
export function runBatchOpening(g,kind) {
    const p=me(g), idx=p.currently_triggering_card_idx;
    if(kind==='unseal') for(const e of ['wood','fire','earth','metal','water']) g[`activate_${e}_spirit`]();
    if(kind==='rescue') for(const i of new Set([(idx+p.cards.length-1)%p.cards.length,(idx+1)%p.cards.length])) {
        p.is_star_point[i]=true;
        if(p.empty_slots?.[i]) { p.cards[i]='124011';p.empty_slots[i]=false;p.can_play[i]=true; }
    }
}
export function beforeBatchCard(g,cardId,card) {
    const p=me(g), b=p.batch, context={dual:b.dual_active,tiger:0};
    b.dual_active=b.dual_remaining>0?cardId:null;
    if(b.dual_remaining>0) b.dual_remaining--;
    if(g.is_crash_fist(cardId)) { context.tiger=b.tiger; if(!card.is_crash_fist_continue) b.tiger=0; }
    if(card.is_water_spirit && b.water_qi) g.qi(b.water_qi);
    if(card.is_metal_spirit && b.metal_penetrate) g.add_c_of_x(b.metal_penetrate,'penetrate');
    return context;
}
export function afterBatchCard(g,cardId,context) {
    const p=me(g);
    rep(context.tiger,()=>damage(g,p.def));
    if(p.batch.cloud_extra && g.is_cloud_sword(cardId)) g.atk(p.batch.cloud_extra,true);
}
export function finishBatchCard(g,context) { me(g).batch.dual_active=context.dual; }
