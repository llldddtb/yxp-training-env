import { swogi, SECTS, format_card, CRASH_FIST_CARDS, NO_STANCE, FIST_STANCE, STICK_STANCE, ready } from './card_info.js';
import { createBatchState, setupBatchPassives, runBatchOpening, beforeBatchCard, afterBatchCard, finishBatchCard } from './batch_cards.js';
import { stages } from './database.js';
import {seasonState,beforeSeasonCard,afterSeasonTurn} from './season_cards.js';
import {mostLikelyDebuffRemoval} from './debuff_mode.js';
import {hasHundred,prepareHundred,setupHundred,beforeHundred,afterHundred,hundredAttack,hundredTurn,hundredAfterTurn,hundredQi,hundredAttackBonus,prepareHundredCard,prepareHundredUse} from './hundred_schools.js';
const regularBattleCards = new Set(stages.filter(s => !s.retiredSeason && s.status !== '仅准备阶段' && /^[13]/.test(s.engine_id ?? '')).map(s => s.engine_id));
import { applyRefinements } from './refinements.js';
import {hasStrategy,setupStrategies,prepareStrategyDeck,beforeStrategyCard,afterStrategyCard,strategyTurnStart,
    strategyCard,strategyOnce,strategyAfterHeal,strategyCloudSeaUsed,strategyCosts,strategyAfterPayment,strategyAttackBonus,strategyAfterEffect,battleHpCost} from './fate_strategies.js';
export { ready };
let keys = Object.keys(swogi);
keys.sort();
export const CHARACTER_ID_TO_NAME = {
    "sw1": "Mu Yifeng",
    "sw2": "Yan Xue",
    "sw3": "Long Yao",
    "sw4": "Lin Xiaoyue",
    "sw5": "Lu Jianxin",
    "sw6": "Li Chengyun",
    "he1": "Tan Shuyan",
    "he2": "Yan Chen",
    "he3": "Yao Ling",
    "he4": "Jiang Ximing",
    "he5": "Wu Ce",
    "he6": "Feng Xu",
    "fe1": "Wu Xingzhi",
    "fe2": "Du Lingyuan",
    "fe3": "Hua Qinrui",
    "fe4": "Mu Hu",
    "fe5": "Nangong Sheng",
    "fe6": "Qi Wangyou",
    "dx1": "Xiao Bu",
    "dx2": "Tu Kui",
    "dx3": "Ye Mingming",
    "dx4": "Ji Fangsheng",
    "dx5": "Li Man",
}
const is_unrestrained_sword = function(card_id) {
    return swogi[card_id].is_unrestrained_sword;
}
const is_cloud_sword = function(card_id) {
    return swogi[card_id].is_cloud_sword;
}
const is_sword_formation = function(card_id) {
    return swogi[card_id].is_sword_formation;
}
const is_crash_fist = function(card_id) {
    return swogi[card_id].is_crash_fist;
}
const is_wood_spirit = function(card_id) {
    return swogi[card_id].is_wood_spirit;
}
const is_fire_spirit = function(card_id) {
    return swogi[card_id].is_fire_spirit;
}
const is_earth_spirit = function(card_id) {
    return swogi[card_id].is_earth_spirit;
}
const is_metal_spirit = function(card_id) {
    return swogi[card_id].is_metal_spirit;
}
const is_water_spirit = function(card_id) {
    return swogi[card_id].is_water_spirit;
}
const is_add_physique = function(card_id) {
    return swogi[card_id].is_add_physique;
}
const is_astral_move = function(card_id) {
    return swogi[card_id].is_astral_move;
}
const is_post_action = function(card_id) {
    return swogi[card_id].is_post_action;
}
const is_thunder = function(card_id) {
    return swogi[card_id].is_thunder;
}
const is_seal = function(card_id) {
    return swogi[card_id].is_seal;
}
const is_spirit_sword = function(card_id) {
    return swogi[card_id].is_spirit_sword;
}
const DEBUFF_NAMES = [
    "internal_injury",
    "decrease_atk",
    "weaken",
    "flaw",
    "entangle",
    "wound",
    "styx",
    "indigestion",
];
function is_debuff(attr_name) {
    if (attr_name === "internal_injury") return true;
    if (attr_name === "decrease_atk") return true;
    if (attr_name === "weaken") return true;
    if (attr_name === "flaw") return true;
    if (attr_name === "entangle") return true;
    if (attr_name === "wound") return true;
    if (attr_name === "styx") return true;
    if (attr_name === "indigestion") return true;
    return false;
}
const ACTIVATE_NAMES = [
    "activate_wood_spirit_stacks",
    "activate_fire_spirit_stacks",
    "activate_earth_spirit_stacks",
    "activate_metal_spirit_stacks",
    "activate_water_spirit_stacks",
];
function is_activate(attr_name) {
    if (attr_name === "activate_wood_spirit_stacks") return true;
    if (attr_name === "activate_fire_spirit_stacks") return true;
    if (attr_name === "activate_earth_spirit_stacks") return true;
    if (attr_name === "activate_metal_spirit_stacks") return true;
    if (attr_name === "activate_water_spirit_stacks") return true;
}
export class Player {
    constructor() {
        this.cards = [];
        this.hand_cards = [];
        this.refinements = [];
        this.can_play = []; // used for consumption/continuous cards
        this.is_star_point = [];
        this.can_post_action = [];
        this.skip_one_play = [];
        this.reset();
    }
    reset() {
        this.batch = createBatchState();
        this.realm = null;
        // 已收录卡牌用到的计数必须显式初始化，不能让缺失字段传播NaN。
        this.direct_destiny_lost = 0;
        this.branch_break_acupressure_turns = 0;
        this.spirit_command_citta_dharma_qi_gain_def_stacks = 0;
        this.spirit_command_citta_dharma_qi_loss_def_stacks = 0;
        this.swordsmith_stacks = 0;
        this.guxu_golden_book_stacks = 0;
        this.soul_wound_curse_formation_stacks = 0;
        this.seal_suppression_citta_dharma_stacks = 0;
        this.wood_spirit_spring_breeze_stacks = 0;
        this.crash_fist_shatter_stacks = 0;
        this.hp_cost_card_count = 0;
        this.loss_events=this.largest_loss=this.previous_injury=this.round_injury=0;
        this.demon_count=this.free_normal_gain=this.birds_damage=0;
        this.used_water=this.drain_turn=this.post_injury=this.extended_counter=false;
        this.star_abyss=this.swift_talent=this.ancient_knowledge=this.steadfast_attack=false;
        this.sword_flow=this.chasing_swords=this.star_post_slot=null;
        this.blood_shadow_escape_stacks = 0;
        this.drunken_fist_stance_stacks = 0;
        this.triggering_cursed_merpeople_pearl = 0;
        this.triggering_fuxi_guqin = 0;
        this.dream_unrestrained_sword_two_stacks = 0;
        this.hp_gained_this_turn = 0;
        this.dream_spiritage_sword_sword_qi_stacks = 0;
        this.dream_lost_hexagram_count = 0;
        this.dream_thunder_hexagram_rhythm_stacks = 0;
        this.dream_thunder_hexagram_rhythm_triggered = 0;
        this.consume_next_card_played_stacks = 0;
        this.played_five_elements_count = 0;
        this.total_force_gained = 0;
        this.dream_crash_fist_continue_count = 0;
        this.this_card_dream_crash_fist_continue_count = 0;
        this.later_dream_exercise_fist_physique_stacks = 0;
        this.dream_exercise_fist_physique_stacks = 0;
        this.later_dream_exercise_fist_atk_physique_pct = 0;
        this.dream_exercise_fist_atk_physique_pct = 0;
        this.dream_standing_firm_def_damage = 0;
        this.dream_standing_firm_def_hp_damage_pct = 0;
        this.dream_standing_firm_triggering = 0;
        this.dream_cloud_elixir_stacks = 0;
        this.dream_great_recover_elixir_stacks = 0;
        this.prevent_gain_hp_stacks = 0;
        this.prevent_gain_def_stacks = 0;
        this.dream_motionless_tutelary_formation_stacks = 0;
        this.dream_craze_dance_tune_stacks = 0;
        this.dream_craze_dance_tune_pending_stacks = 0;
        this.dream_predicament_for_immortals_stacks = 0;
        this.dream_nine_evil_ruptsprite_stacks = 0;
        this.m_diligent_sword_stacks = 0;
        this.prevent_next_auto_advance = false;
        this.debuffs_count_as_force = false;

        this.vase_second_element_stacks = 0;
        this.vase_count_elements_stacks = 0;
        this.next_card_index = 0;
        this.cards.length = 0;
        this.can_play.length = 0; // used for consumption/continuous cards
        this.is_star_point.length = 0;
        this.can_post_action.length = 0;
        this.skip_one_play.length = 0;
        this.exchange_card_chance = 0;
        this.round_number = 15;
        this.destiny = 30;
        this.cultivation = 70;
        this.speed = 0;
        this.qi = 0;
        this.hp = 400;
        this.max_hp = 400;
        this.def = 0;
        this.this_card_attacked = false; // whether the player has attacked with this card
        this.this_card_directly_attacked = false; // whether this card attacked, excluding attacks by triggering other cards
        this.this_trigger_directly_attacked = false; // whether this card (the triggering one) attacked, excluding attacks by triggering other cards
        this.this_turn_attacked = false; // whether the player has attacked this turn
        this.this_atk_injured = false; // whether the enemy hp has been injured by this atk
        this.damage_dealt_to_hp_by_atk = 0; // for stuff that keys off how much damage went through to hp
        this.damage_dealt_to_hp_by_this_card_atk = 0; // for stuff that keys off how much damage went through to hp for all attacks by this card
        this.ignore_def = 0;
        this.smash_def = 0;
        this.guard_up = 0;
        this.bonus_atk_amt = 0; // card-specific bonus atk
        this.bonus_rep_amt = 0; // card-specific bonus rep
        this.bonus_force_amt = 0;
        this.next_turn_def = 0;
        // for situations where multiple chases are allowed (Loong),
        // I'm not sure whether a single card chasing two times works the same as two cards chasing once.
        // So cards record their chases in `this_card_chases`, and then we can change how we apply that to
        // `chases` later. Also, what's the interaction of 2 chase on 1 card with entangle?
        // we can check irl i guess...
        this.this_card_chases = 0;
        this.chases = 0;
        this.max_chases = 1;
        this.currently_playing_card_idx = undefined;
        this.currently_triggering_card_idx = undefined;
        this.currently_triggering_card_id = undefined;
        this.trigger_depth = 0; // used to decide whether "continuous" and "consumption" deactivate a card
        this.increase_atk = 0;
        this.regen = 0;
        this.hexproof = 0;


        // debuffs
        this.internal_injury = 0;
        this.decrease_atk = 0;
        this.weaken = 0;
        this.flaw = 0;
        this.entangle = 0;
        this.wound = 0;


        // cloud sword sect normal cards
        this.sword_intent_to_lose = 0;
        this.sword_intent = 0;
        this.ignore_sword_intent = false;
        this.wind_spirit_forging_stacks = 0;
        this.wind_spirit_forging_gained = 0;
        this.sword_intent_to_regain = 0;
        this.unrestrained_sword_count = 0;
        this.cloud_sword_softheart_stacks = 0;
        this.cloud_sword_chain_count = 0;
        this.centibird_spirit_sword_rhythm_stacks = 0;
        this.moon_water_sword_formation_stacks = 0;
        this.spirit_gather_citta_dharma_stacks = 0;
        this.spirit_gather_citta_dharma_odd_gives_qi = true;
        this.unrestrained_sword_zero_stacks = 0;


        // cloud sword sect secret enchantment cards
        this.ignore_weaken = false;
        this.sword_intent_flow_stacks = 0;
        this.emptiness_sword_formation_stacks = 0;
        this.apex_sword_citta_dharma_stacks = 0;
        this.step_moon_into_cloud_stacks = 0;
        this.unrestrained_sword_twin_dragons_stacks = 0;
        this.cloud_sword_hand_count = 17;


        // cloud sword sect character-specific cards
        this.hand_count = 17;
        this.unrestrained_sword_clear_heart_stacks = 0;
        this.cloud_sword_clear_heart_stacks = 0;


        // cloud sword sect legendary cards
        this.dragon_devours_clouds_stacks = 0;
        this.beast_spirit_sword_formation_stacks = 0;
        this.triggered_beast_spirit_sword_formation = false;


        // heptastar sect normal cards
        this.hexagram = 0;
        this.star_power = 0;
        this.strike_twice_stacks = 0;
        this.hp_gained = 0;
        this.stillness_citta_dharma_stacks = 0;
        this.triggered_hexagram_count = 0;
        this.hexagram_formacide_stacks = 0;
        this.repel_citta_dharma_stacks = 0;
        this.card_play_direction = 1;
        this.hunter_hunting_hunter_stacks = 0;


        // heptastar sect secret enchantment cards
        this.vitality_blossom_stacks = 0;
        this.bonus_star_power_multiplier = 0;
        this.thunder_citta_dharma_stacks = 0;
        this.preemptive_strike_stacks = 0;
        this.covert_shift_stacks = 0;


        // heptastar sect character-specific cards
        this.cannot_act_stacks = 0;
        this.reduce_qi_cost_on_star_point_stacks = 0;
        this.jade_scroll_of_yin_symbol_stacks = 0;
        this.face_isolation_stacks = 0;
        this.strike_vacuity_stacks = 0;


        // heptastar sect legendary cards
        this.spiritual_divination_stacks = 0;
        this.throw_petals_stacks = 0;


        // five elements sect normal cards
        this.last_card_id = "601011";
        this.has_used_water_spirit = false;
        this.mark_of_wood_spirit_stacks = 0;
        this.activate_wood_spirit_stacks = 0;
        this.activate_fire_spirit_stacks = 0;
        this.activate_earth_spirit_stacks = 0;
        this.activate_metal_spirit_stacks = 0;
        this.activate_water_spirit_stacks = 0;
        this.penetrate = 0;
        this.disable_penetrate_stacks = 0;
        this.force_of_water = 0;
        this.cosmos_seal_stacks = 0;
        this.wood_spirit_formation_stacks = 0;
        this.fire_spirit_formation_stacks = 0;
        this.earth_spirit_formation_stacks = 0;
        this.metal_spirit_formation_stacks = 0;
        this.water_spirit_formation_stacks = 0;
        this.earth_spirit_cliff_stacks = 0;
        this.metal_spirit_iron_bone_stacks = 0;
        this.water_spirit_dive_stacks = 0;
        this.earth_spirit_combine_world_stacks = 0;
        this.def_lost = 0;
        this.metal_spirit_giant_tripod_stacks = 0;
        this.ultimate_world_formation_stacks = 0;
        this.five_elements_heavenly_marrow_rhythm_stacks = 0;
        this.water_spirit_spring_stacks = 0;


        // five elements sect secret enchantment cards
        this.metal_spirit_chokehold_stacks = 0;
        this.max_hp_lost = 0;


        // five elements sect character-specific cards
        this.kun_wu_metal_ring_stacks = 0;
        this.water_spirit_spring_rain_stacks = 0;


        // five elements sect legendary cards
        this.wild_crossing_seal_stacks = 0;
        this.played_card_count = 0;


        // duan xuan sect normal cards
        this.agility = 0;
        this.physique = 0;
        this.strategy_counts = {};
        this.water_blade_attack = false;
        this.max_physique = 0;
        this.force = 0;
        this.max_force = 6;
        this.later_crash_fist_poke_stacks = 0;
        this.crash_fist_poke_stacks = 0;
        this.crash_fist_block_stacks = 0;
        this.crash_fist_bounce_stacks = 0;
        this.crash_fist_shake_stacks = 0;
        this.crash_fist_entangle_stacks = 0;
        this.crash_fist_blitz_stacks = 0;
        this.this_card_crash_fist_blitz_stacks = 0;
        this.crash_footwork_stacks = 0;
        this.crash_fist_truncate_stacks = 0;
        this.crash_fist_blink_stacks = 0;
        this.crash_fist_inch_force_stacks = 0;
        this.this_card_crash_fist_inch_force_stacks = 0;
        this.crash_fist_shocked_stacks = 0;
        this.this_card_crash_fist_shocked_stacks = 0;
        this.elusive_footwork_triggered = false;
        this.elusive_footwork_stacks = 0;
        this.crash_citta_dharma_stacks = 0;
        this.hp_lost = 0;
        this.physique_gained = 0;
        this.exercise_bones_stacks = 0;
        this.majestic_qi_stacks = 0;
        this.ignore_decrease_atk = false;


        // duan xuan sect secret enchantment cards
        this.endless_force_stacks = 0;
        this.toxin_immunity_stacks = 0;
        this.lying_drunk_stacks = 0;
        this.crash_fist_double_stacks = 0;
        this.return_to_simplicity_stacks = 0;
        this.heavenly_swordsmith_stacks = 0;
        this.earth_fire_sword_heart_stacks = 0;
        this.temper_sword_qi_stacks = 0;
        this.temper_sword_sword_qi_stacks = 0;
        this.temper_sword_cleanse_stacks = 0;
        this.temper_sword_water_moon_stacks = 0;
        this.temper_sword_cloud_sea_stacks = 0;
        this.sword_qi_mastery_stacks = 0;


        // duan xuan sect character-specific cards
        this.overwhelming_power_stacks = 0;
        this.styx = 0;
        this.crash_fist_stygian_night_stacks = 0;
        this.meditation_of_xuan_stacks = 0;


        // musician side job cards
        this.carefree_tune_stacks = 0;
        this.kindness_tune_stacks = 0;
        this.illusion_tune_stacks = 0;
        this.heartbroken_tune_stacks = 0;
        this.craze_dance_tune_stacks = 0;
        this.regen_tune_stacks = 0;
        this.predicament_for_immortals_stacks = 0;
        this.apparition_confusion_stacks = 0;
        this.has_played_musician_card = 0;


        // painter side job cards
        this.inspiration_stacks = 0;
        this.flying_brush_stacks = 0;
        this.finishing_touch_stacks = 0;


        // formation master side job cards
        this.thunderphilia_formation_stacks = 0;
        this.fraccide_formation_stacks = 0;
        this.scutturtle_formation_stacks = 0;
        this.cacopoisonous_formation_stacks = 0;
        this.spiritage_formation_stacks = 0;
        this.endless_sword_formation_stacks = 0;
        this.heavenly_spirit_forceage_formation_stacks = 0;
        this.octgates_lock_formation_stacks = 0;
        this.motionless_tutelary_formation_stacks = 0;
        this.skip_next_card_stacks = 0;
        this.has_played_continuous_card = false;
        this.anthomania_formation_stacks = 0;


        // plant master side job cards
        this.hard_bamboo_stacks = 0;
        this.leaf_blade_flower_stacks = 0;
        this.leaf_shield_flower_stacks = 0;
        this.frozen_snow_lotus_stacks = 0;
        this.entangling_ancient_vine_stacks = 0;
        this.devouring_ancient_vine_stacks = 0;
        // TODO: implement most of the below plants
        // divine_power_grass_stacks -> increase_atk
        // lose_power_grass_stacks -> decrease_atk
        // healing_chamomile_stacks -> regen
        // clear_chamomile_stacks -> hexproof
        // flying_owl_reishi_stacks -> speed
        // shadow_owl_reishi_stacks -> flying_brush_stacks
        // toxic_purple_fern_stacks -> internal_injury
        this.divine_power_grass_stacks = 0;;
        this.lose_power_grass_stacks = 0;
        this.healing_chamomile_stacks = 0;
        this.clear_chamomile_stacks = 0;
        this.flying_owl_reishi_stacks = 0;
        this.shadow_owl_reishi_stacks = 0;
        this.toxic_purple_fern_stacks = 0;


        // fortune teller side job cards
        this.observe_body_stacks = 0;
        this.god_luck_approach_stacks = 0;
        this.god_luck_avoid_stacks = 0;
        this.bad_omen_stacks = 0;
        this.skip_to_previous_card_stacks = 0;
        this.everything_goes_way_stacks = 0;
        this.nothing_is_appropriate_stacks = 0;
        this.fate_reincarnates_stacks = 0;
        this.god_opportunity_conform_stacks = 0;
        this.god_opportunity_reversal_stacks = 0;


        // talisman cards
        this.carefree_guqin_stacks = 0;
        this.got_void_split_speared = false;


        // spiritual pet cards
        this.break_sky_eagle_stacks = 0;
        this.fat_immortal_raccoon_stacks = 0;
        this.dark_star_bat_stacks = 0;
        this.lonely_night_wolf_stacks = 0;
        this.black_earth_turtle_stacks = 0;
        this.brocade_rat_stacks = 0;
        this.scarlet_eye_the_sky_consumer_stacks = 0;
        this.ashes_phoenix_stacks = 0;
        this.can_last_stand = 0;
        this.not_dead_yet = 0;
        this.three_tailed_cat_stacks = 0;
        this.colorful_spirit_crane_stacks = 0;
        this.shadow_owl_rabbit_stacks = 0;
        this.void_the_spirit_consumer_stacks = 0;
        this.nether_void_canine_stacks = 0;


        // general immortal fates
        this.p2_store_qi_stacks = 0;
        this.p3_store_qi_stacks = 0;
        this.p4_store_qi_stacks = 0;
        this.p5_store_qi_stacks = 0;


        // cloud sword sect immortal fates
        this.sword_in_sheathed_stacks = 0;
        this.endurance_as_cloud_sea_stacks = 0;
        this.fire_flame_blade_stacks = 0;
        this.drift_ice_blade_stacks = 0;
        this.coral_sword_stacks = 0;
        this.lithe_as_cat_stacks = 0;
        this.blade_forging_sharpness_stacks = 0;
        this.clear_heart_sword_growth = null;
        this.blade_forging_stable_stacks = 0;
        this.sword_pattern_carving_chain_attack_stacks = 0;
        this.sword_pattern_carving_charge_stacks = 0;
        this.sword_pattern_carving_intense_stacks = 0;
        this.qi_forging_spiritage_stacks = 0;
        this.qi_forging_spiritstat_stacks = 0;
        this.qi_forging_spiritual_power_stacks = 0;
        this.quench_of_sword_heart_unrestrained_stacks = 0;
        this.quench_of_sword_heart_cloud_stacks = 0;
        this.quench_of_sword_heart_ultimate_stacks = 0;
        this.p4_mad_obsession_stacks = 0;
        this.p5_mad_obsession_stacks = 0;
        this.p2_rule_of_the_cloud_stacks = 0;
        this.p3_rule_of_the_cloud_stacks = 0;
        this.p4_rule_of_the_cloud_stacks = 0;
        this.p5_rule_of_the_cloud_stacks = 0;
        this.p2_sword_rhyme_cultivate_stacks = 0;
        this.p3_sword_rhyme_cultivate_stacks = 0;
        this.p4_sword_rhyme_cultivate_stacks = 0;
        this.p5_sword_rhyme_cultivate_stacks = 0;
        this.p2_sword_formation_guard_stacks = 0;
        this.p3_sword_formation_guard_stacks = 0;
        this.p4_sword_formation_guard_stacks = 0;
        this.p5_sword_formation_guard_stacks = 0;
        this.chengyuns_fusion_style_stacks = 0;
        this.swordplay_talent_cards = [];


        // heptastar sect immortal fates
        this.birdie_wind_stacks = 0;
        this.astrology_stacks = 0;
        this.heptastar_soulstat_stacks = 0;
        this.astral_divination_hexagram_stacks = 0;
        this.star_moon_folding_fan_stacks = 0;
        this.act_underhand_stacks = 0;
        this.rest_and_outwit_stacks = 0;
        this.ultimate_hexagram_base_stacks = 0;
        this.p2_divination_stacks = 0;
        this.p3_divination_stacks = 0;
        this.p4_divination_stacks = 0;
        this.p5_divination_stacks = 0;
        this.p2_stargaze_stacks = 0;
        this.p3_stargaze_stacks = 0;
        this.p4_stargaze_stacks = 0;
        this.p5_stargaze_stacks = 0;
        this.p2_astral_eclipse_stacks = 0;
        this.p3_astral_eclipse_stacks = 0;
        this.p4_astral_eclipse_stacks = 0;
        this.p5_astral_eclipse_stacks = 0;
        this.gain_extra_debuff = 0;
        this.p2_post_strike_stacks = 0;
        this.p3_post_strike_stacks = 0;
        this.p4_post_strike_stacks = 0;
        this.p5_post_strike_stacks = 0;
        this.p2_rejuvenation_stacks = 0;
        this.p3_rejuvenation_stacks = 0;
        this.p4_rejuvenation_stacks = 0;
        this.p5_rejuvenation_stacks = 0;
        this.spirit_hexagram_evolves_stacks = 0;
        this.spirit_hexagram_evolves_triggered = false;
        this.hexagrams_explain_stacks = 0;

        // five elements sect immortal fates
        this.fire_spirit_generation_stacks = 0;
        this.flame_soul_rebirth_stacks = 0;
        this.five_elements_explosion_stacks = 0;
        this.swift_burning_seal_stacks = 0;
        this.mark_of_five_elements_stacks = 0;
        this.innate_wood_stacks = 0;
        this.innate_fire_stacks = 0;
        this.innate_earth_stacks = 0;
        this.innate_metal_stacks = 0;
        this.innate_water_stacks = 0;
        this.innate_mark_stacks = 0;
        this.five_elements_anima_stacks = 0;
        this.peach_branch_ruyi_stacks = 0;
        this.mark_of_water_spirit_stacks = 0;
        this.blossom_dance_stacks = 0;
        this.the_body_of_fierce_tiger_stacks = 0;
        this.p2_cycle_of_five_elements_stacks = 0;
        this.p3_cycle_of_five_elements_stacks = 0;
        this.p4_cycle_of_five_elements_stacks = 0;
        this.p5_cycle_of_five_elements_stacks = 0;
        this.p2_mutual_growth_stacks = 0;
        this.p3_mutual_growth_stacks = 0;
        this.p4_mutual_growth_stacks = 0;
        this.p5_mutual_growth_stacks = 0;
        this.mutual_growth_stacks = 0;
        this.p2_concentrated_element_stacks = 0;
        this.p3_concentrated_element_stacks = 0;
        this.p4_concentrated_element_stacks = 0;
        this.p5_concentrated_element_stacks = 0;
        this.just_revived = false;
        this.five_elements_pure_vase_stacks = 0;
        this.five_elements_pure_vase_cards = [];
        this.herbs_flourish_stacks = 0;
        this.five_elements_gather_qi_stacks = 0;
        this.forget_worries_fate_stacks = 0;
        this.five_elements_gather_qi_wood = 1;
        this.five_elements_gather_qi_fire = 1;
        this.five_elements_gather_qi_earth = 1;
        this.five_elements_gather_qi_metal = 1;
        this.five_elements_gather_qi_water = 1;


        // duan xuan sect immortal fates
        this.unbounded_qi_stacks = 0;
        this.unwavering_soul_stacks = 0;
        this.courage_to_fight_stacks = 0;
        this.cracking_fist_stacks = 0;
        this.stance_of_fierce_attack_stacks = 0;
        this.p2_firmness_body_stacks = 0;
        this.p3_firmness_body_stacks = 0;
        this.p4_firmness_body_stacks = 0;
        this.p5_firmness_body_stacks = 0;
        this.p2_regenerating_body_stacks = 0;
        this.p3_regenerating_body_stacks = 0;
        this.p4_regenerating_body_stacks = 0;
        this.p5_regenerating_body_stacks = 0;
        this.p2_full_of_force_stacks = 0;
        this.p3_full_of_force_stacks = 0;
        this.p4_full_of_force_stacks = 0;
        this.p5_full_of_force_stacks = 0;
        this.p2_mark_of_dark_heart_stacks = 0;
        this.p3_mark_of_dark_heart_stacks = 0;
        this.p4_mark_of_dark_heart_stacks = 0;
        this.p5_mark_of_dark_heart_stacks = 0;
        this.entering_styx_stacks = 0;
        this.zen_mind_forging_body_stacks = 0;
        this.mind_body_resonance_stacks = 0;
        this.surge_of_qi_stacks = 0;
        this.surge_of_qi_gain_agility_triggered = false;
        this.stance = NO_STANCE;
        this.mortal_body_stacks = 0;
        this.indomitable_will_stacks = 0;
        this.counter_move_stacks = 0;


        // life shop buffs
        this.pact_of_adversity_reinforcement_stacks = 0;
        this.pact_of_equilibrium_stacks = 0;


        // super serious event buffs
        this.alkaline_water_zongzi_stacks = 0;
        this.fresh_fruit_zongzi_stacks = 0;
        this.salted_egg_yolk_zongzi_stacks = 0;
        this.mixed_grain_zongzi_stacks = 0;
        this.sweet_zongzi_count = 0;
        this.appetite = 0;
        this.indigestion = 0;


        // immortal relics fusion cards
        this.ultimate_polaris_hexagram_base_stacks = 0;
        this.star_moon_hexagram_fan_stacks = 0;
        this.kun_wu_molten_ring_stacks = 0;
        this.heavenly_marrow_gourd_stacks = 0;
        this.ultimate_overcome_formation_stacks = 0;
        this.wood_spirit_all_things_grow_stacks = 0;
        this.styx_night_footwork_triggered = false;
        this.styx_night_footwork_stacks = 0;
        this.crash_fist_return_to_xuan_stacks = 0;
        this.star_sky_forge_bone_stacks = 0;
        this.crash_fist_star_seizing_stacks = 0;
        this.this_card_crash_fist_star_seizing_stacks = 0;
        this.chase_if_hp_gained = 0;
        this.nuwa_stone_stacks = 0;
        this.is_triggering_donghuang_zhong = 0;
        this.is_triggering_kunlun_mirror = 0;
        this.pangu_axe_stacks = 0;
        this.kongtong_seal_stacks = 0;
        this.spirit_fusion_pot_stacks = 0;
        this.yin_yang_tutelary_formation_stacks = 0;
        this.spiritual_hunter_stacks = 0;
        this.ignore_guard_up = 0;
        this.heavenly_maiden_white_jade_ring_stacks = 0;
        this.prevent_anti_chase = 0;
        this.xuanming_forceage_formation_stacks = 0;
        this.wood_spirit_forceage_formation_stacks = 0;
        this.xuanming_regen_tune_heal_stacks = 0;
        this.xuanming_regen_tune_hurt_stacks = 0;
        this.xuanming_recurring_hp = 0;
        this.next_xuanming_recurring_hp = 0;
        this.thunderbolt_tune_stacks = 0;
        this.astral_move_jump_stacks = 0;
        this.heavenly_marrow_dance_tune_stacks = 0;
        this.spiritstat_tune_stacks = 0;
        this.cloud_sword_endless_stacks = 0;
        this.heavenly_will_earth_evil_stacks = 0;
        this.force_spiritage_formation_stacks = 0;
        this.mystic_snowdrop_stacks = 0;
        this.continuous_tune_stacks = 0;
        this.heavenly_will_seizing_stacks = 0;


        // spacetime mirage mirage/future cards
        this.m_light_sword_stacks = 0;
        this.attack_count = 0;
        this.played_sword_formation_count = 0;
        this.m_ruthless_water_stacks = 0;
        this.m_shifting_stars_stacks = 0;
        this.m_fire_spirit_flame_eater_stacks = 0;
        this.m_metal_spirit_needle_stacks = 0;
        this.m_water_spirit_billows_stacks = 0;
        this.m_exercise_bones_damage_stacks = 0;
        this.m_exercise_bones_heal_stacks = 0;
        this.m_sinking_qi_stacks = 0;
        this.m_dotted_around_stacks = 0;
        this.m_flower_sentient_stacks = 0;
        this.m_vitality_blossom_stacks = 0;
        this.m_fire_spirit_seal_stacks = 0;
        this.m_metal_spirit_seal_stacks = 0;
        this.m_earth_spirit_formation_stacks = 0;
        this.m_endless_entanglement_stacks = 0;
        this.m_crash_fist_entangle_stacks = 0;
        this.this_card_m_crash_fist_entangle_stacks = 0;


        // merpeople pearls
        this.qi_gathering_merpeople_pearl_stacks = 0;
        this.crystallized_merpeople_pearl_stacks = 0;


        // general resonance immortal fates
        this.resonance_store_qi_stacks = 0;


        // cloud sword sect resonance immortal fates
        // this.resonance_sword_rhyme_cultivate_stacks = 0;
        this.resonance_inheritance_of_spirit_sword_stacks = 0;
        this.resonance_sword_formation_guard_stacks = 0;
        // this.resonance_rule_of_the_cloud_stacks = 0;
        // this.resonance_sword_pool_the_heart_ask_stacks = 0;
        // this.resonance_sword_in_sheathed_stacks = 0;
        // this.resonance_endurance_as_cloud_sea_stacks = 0;
        // this.resonance_fire_flame_blade_stacks = 0;
        // this.resonance_drift_ice_blade_stacks = 0;
        this.gain_ignore_def_on_chase_stacks = 0;
        this.resonance_coral_sword_stacks = 0;
        // this.resonance_dragon_scale_stacks = 0;
        // this.resonance_pray_rain_stacks = 0;
        this.resonance_sky_delicate_bracelet_stacks = 0;
        this.resonance_cat_paw_stacks = 0;
        this.can_trigger_resonance_cat_paw = true;
        // this.resonance_spirit_cat_chaos_sword_stacks = 0;
        // this.resonance_lithe_as_cat_stacks = 0;
        // this.resonance_blade_forging_stacks = 0;
        // this.resonance_sword_pattern_carving_stacks = 0;
        // this.resonance_qi_forging_stacks = 0;
        // this.resonance_wind_rose_stacks = 0;
        // this.resonance_yeying_sword_formation_stacks = 0;
        // this.can_trigger_resonance_yeying_sword_formation = true;


        // heptastar sect resonance immortal fates
        // this.resonance_divination_stacks = 0;
        // this.resonance_stargaze_stacks = 0;
        // this.resonance_post_strike_stacks = 0;
        // this.resonance_astral_eclipse_stacks = 0;
        // this.resonance_inheritance_of_thunder_stacks = 0;
        this.resonance_rejuvenation_stacks = 0;
        // this.resonance_birdie_wind_stacks = 0;
        // this.resonance_avatar_of_bird_shade_stacks = 0;
        // this.resonance_bloodline_power_stacks = 0;
        this.resonance_within_reach_stacks = 0;
        // this.resonance_fury_thunder_stacks = 0;
        // this.resonance_innate_spirit_body_stacks = 0;
        // this.resonance_flame_flutter_stacks = 0;
        // this.resonance_rotary_divination_hexagram_stacks = 0;
        // this.resonance_astrology_stacks = 0;
        // this.resonance_starburst_stacks = 0;
        // this.resonance_heptastar_soulstat_stacks = 0;
        // this.resonance_astral_divination_hexagram_stacks = 0;
        // this.resonance_perfectly_planned_stacks = 0;
        // this.resonance_rest_and_outwit_stacks = 0;
        // this.resonance_act_underhand_stacks = 0;
        // this.resonance_star_moon_folding_fan_stacks = 0;


        // five elements sect resonance immortal fates
        this.resonance_landslide_stacks = 0;
        this.resonance_swift_burning_seal_stacks = 0;


        // duan xuan sect resonance immortal fates
        this.resonance_indomitable_will_stacks = 0;
        this.resonance_full_of_force_stacks = 0;
        this.resonance_firmness_body_stacks = 0;


        // sword sect dream cards
        this.next_attack_deals_extra = 0;
        this.dream_qi_perfusion_guarantee_injured = 0;
        this.cloud_sea = 0;
        this.cloud_sword_used_count = 0;
        this.sword_qi = 0;
        this.total_qi_gained = 0;
        this.dream_unrestrained_sword_zero_stacks = 0;
        this.dream_consonance_qi_gives_def_stacks = 0;
        this.dream_consonance_sword_intent_gives_def_stacks = 0;
        this.played_sword_count = 0;
        this.dream_cloud_sword_softheart_gain_def = 0;
        this.dream_cloud_sword_softheart_sword_formation_gives_cloud_sea = 0;
        this.next_attack_double_sword_intent_and_increase_atk = 0;


        // heptastar sect dream cards
        this.dream_yin_yang_formation_def_stacks = 0;
        this.dream_yin_yang_formation_hp_stacks = 0;
        this.played_post_action_count = 0;
        this.dream_repel_citta_dharma_stacks = 0;
        this.can_dream_repel_citta_dharma = 0;
        this.snake_card_used = 0;
        this.snake_shadow = 0;
        this.dream_dotted_around_countdown = 0;
        this.dream_dotted_around_per_turn = 0;
        this.can_trigger_dream_dotted_around = true;
        this.dream_revitalized_played_count = 0;
        this.dream_revitalized_doublings = 0;


        // five elements sect dream cards
        this.gain_penetrate_on_chase_stacks = 0;
        this.dream_water_spirit_billows_double = 0;
        this.total_amount_injured = 0;
        this.wood_thorn = 0;
        this.dream_wood_spirit_formation_attack_steal_hp_stacks = 0;
        this.convert_increase_atk_to_wood_thorn = 0;
        this.times_max_hp_reduced = 0;
        this.total_def_gained = 0;
        this.total_penetrate_gained = 0;
        this.total_force_of_water_gained = 0;
        this.dream_earth_spirit_steep_stacks = 0;
        this.dream_heavenly_marrow_limited_stacks = 0;
        this.dream_heavenly_marrow_unlimited_stacks = 0;
        this.dream_fire_formation_stacks = 0;

        // duan xuan sect dream cards
        this.dream_elusive_footwork_stacks = 0;
        this.dream_elusive_footwork_reflect_cap = 1;
        this.dream_elusive_footwork_trigger_count = 0;
        this.dream_crash_fist_bounce_stacks = 0;
        this.dream_crash_fist_bounce_permanent = 0;
        this.total_force_lost = 0;
        this.total_debuff_lost = 0;
        this.dream_crash_footwork_fake_crash_fist = 0;
        this.dream_crash_fist_continue_bonus_atk = 0;
        this.dream_majestic_qi_permanent = 0;

    }
    reset_can_play() {
        this.cards = this.cards.slice();
        this.can_play.length = 0;
        this.is_star_point.length = 0;
        this.can_post_action.length = 0;
        this.skip_one_play.length = 0;
        const n_cards = this.cards.length;
        for (let i=0; i<n_cards; i++) {
            this.can_play.push(true);
            this.is_star_point.push(false);
            this.can_post_action.push(false);
            this.skip_one_play.push(false);
        }
        if (2 < n_cards) {
            this.is_star_point[2] = true;
        }
        if (5 < n_cards) {
            this.is_star_point[5] = true;
        }
        for (let i = 0; i < n_cards; i++) {
            if (this.cards[i][0] === 'D' && this.cards[i].slice(0, 5) === "D1210") {
                const prev = (i - 1 + n_cards) % n_cards;
                const next = (i + 1) % n_cards;
                this.is_star_point[prev] = true;
                this.is_star_point[next] = true;
            }
        }
        if (swogi[this.cards[n_cards - 1]].name === "Space Spiritual Field" || this.cards[n_cards - 1] === 'D26035') {
            this.skip_one_play[n_cards - 1] = true;
        }
        if (n_cards >= 2 && (swogi[this.cards[n_cards - 2]].name === "Space Spiritual Field" || this.cards[n_cards - 2] === 'D26035')) {
            this.skip_one_play[n_cards - 2] = true;
        }
        if (n_cards === 8 && this.empty_slots?.[7] && this.heptastar_soulstat_stacks > 0) {
            this.cards[7] = "624011";
            this.empty_slots[7] = false;
        }
        if (this.star_moon_folding_fan_stacks > 0 && this.cards.length > 6) {
            this.is_star_point[6] = true;
        }
        for (const idx of this.input_star_points ?? []) this.is_star_point[idx] = true;
        this.cosmos_seal_stacks = this.mark_of_five_elements_stacks;
    }
    post_deck_setup() {
        if (this.hexagrams_explain_stacks > 0) {
            let count = 0;
            for (let i = 0; i < this.cards.length; i++) {
                if (swogi[this.cards[i]].is_explanatory_hexagram) {
                    count++;
                }
            }
            if (count !== 2) {
                this.hexagrams_explain_stacks = 0;
            }
        }
        this.xuanming_recurring_hp = this.hp;
        this.next_xuanming_recurring_hp = this.hp;
        if (this.mortal_body_stacks > 0) {
            this.stance = FIST_STANCE;
        }
        if (this.surge_of_qi_stacks > 0) {
            this.stance = FIST_STANCE;
        }
        // 普通仙命的拳架势初始化不能覆盖无尽棍势的锁定。
        if (this.replay1810 && hasHundred(this,7111)) this.stance = STICK_STANCE;
        this.reset_can_play();
        if (this.ignored_slots?.some(Boolean)) {
            for(let i=0;i<this.cards.length;i++) if(this.ignored_slots[i]) this.can_play[i]=false;
            this.next_card_index=this.can_play.findIndex(Boolean);
        }
    }
}
// 搜索中每个候选都要重新开局。只继承标量，首次写入时在玩家自身创建字段。
const searchDefaults = Object.create(Player.prototype);
const emptyArrays = [];
for (const [key, value] of Object.entries(new Player())) {
    if (key === 'batch' || key === 'strategy_counts') continue;
    if (Array.isArray(value) && value.length === 0) {
        emptyArrays.push(key);
    } else if (value !== null && typeof value === 'object') {
        throw Error('缺少独立初始化规则：' + key);
    } else {
        searchDefaults[key] = value;
    }
}
// 原型数据属性必须可写，才能在实例上覆盖默认值。
Object.preventExtensions(searchDefaults);

export function hasPlayerCounter(player, key) {
    return (Object.hasOwn(player, key) ||
        (Object.getPrototypeOf(player) === searchDefaults && Object.hasOwn(searchDefaults, key))) &&
        typeof player[key] === 'number';
}

function searchPlayer() {
    const player = Object.create(searchDefaults);
    for (const key of emptyArrays) player[key] = [];
    player.batch = createBatchState();
    player.strategy_counts = {};
    return player;
}

export class GameState {
    constructor(a, b, searchOnly = false) {
        this.indentation = "";
        if (a === undefined) {
            a = searchOnly ? searchPlayer() : new Player();
        } else {
            a.reset();
        }
        if (b === undefined) {
            b = searchOnly ? searchPlayer() : new Player();
        } else {
            b.reset();
        }
        this.players = [a, b];
        this.output = [];
        this.used_randomness = false;
        this.random = Math.random;
    }
    crash() {
        this.dump();
        console.trace();
        throw new Error("战斗引擎状态异常，请检查结算日志");
    }
    dump() {
        console.log(this.output.join("\n"));
    }
    log(str) {
        this.output.push(this.indentation + str);
        //console.log(this.indentation + str);
    }
    indent() {
        this.indentation += "  ";
    }
    unindent() {
        this.indentation = this.indentation.substring(2);
    }
    do_coral_sword(idx) {
        for (let i=0; i<this.players[idx].coral_sword_stacks; i++) {
            this.increase_idx_x_by_c(idx, "ignore_def", this.players[idx].dragon_ascent?.has(25)?9:2);
        }
    }
    do_store_qi(idx) {
        const me = this.players[idx];
        for (let i=0; i<me.p2_store_qi_stacks; i++) {
            this.increase_idx_qi(idx, 1);
        }
        for (let i=0; i<me.p3_store_qi_stacks; i++) {
            this.increase_idx_qi(idx, 1);
        }
        for (let i=0; i<me.p4_store_qi_stacks; i++) {
            this.increase_idx_qi(idx, 2);
        }
        for (let i=0; i<me.p5_store_qi_stacks; i++) {
            this.increase_idx_qi(idx, 3);
        }
    }
    do_mad_obsession(idx) {
        const me = this.players[idx];
        this.increase_idx_x_by_c(idx, "unrestrained_sword_count", me.p4_mad_obsession_stacks);
        this.increase_idx_x_by_c(idx, "unrestrained_sword_count", me.p5_mad_obsession_stacks);
    }
    do_sword_rhyme_cultivate(idx) {
        const me = this.players[idx];
        for (let i=0; i<me.p2_sword_rhyme_cultivate_stacks; i++) {
            this.increase_idx_x_by_c(idx, "sword_intent", 1);
        }
        for (let i=0; i<me.p3_sword_rhyme_cultivate_stacks; i++) {
            this.increase_idx_x_by_c(idx, "sword_intent", 1);
        }
        for (let i=0; i<me.p4_sword_rhyme_cultivate_stacks; i++) {
            this.increase_idx_x_by_c(idx, "sword_intent", 1);
        }
        for (let i=0; i<me.p5_sword_rhyme_cultivate_stacks; i++) {
            this.increase_idx_x_by_c(idx, "sword_intent", 2);
        }
    }
    do_divination(idx) {
        const me = this.players[idx];
        for (let i=0; i<me.p2_divination_stacks; i++) {
            this.increase_idx_hexagram(idx, 1);
        }
        for (let i=0; i<me.p3_divination_stacks; i++) {
            this.increase_idx_hexagram(idx, 1);
        }
        for (let i=0; i<me.p4_divination_stacks; i++) {
            this.increase_idx_hexagram(idx, 2);
        }
        for (let i=0; i<me.p5_divination_stacks; i++) {
            this.increase_idx_hexagram(idx, 3);
        }
    }
    do_stargaze(idx) {
        const me = this.players[idx];
        for (let i=0; i<me.p2_stargaze_stacks; i++) {
            this.increase_idx_star_power(idx, 1);
        }
        for (let i=0; i<me.p3_stargaze_stacks; i++) {
            this.increase_idx_star_power(idx, 1);
        }
        for (let i=0; i<me.p4_stargaze_stacks; i++) {
            this.increase_idx_star_power(idx, 1);
        }
        for (let i=0; i<me.p5_stargaze_stacks; i++) {
            this.increase_idx_star_power(idx, 1);
        }
    }
    do_astral_eclipse(idx) {
        const enemy_idx = 1 - idx;
        const enemy = this.players[enemy_idx];
        const me = this.players[idx];
        enemy.gain_extra_debuff += me.p2_astral_eclipse_stacks;
        enemy.gain_extra_debuff += me.p3_astral_eclipse_stacks;
        enemy.gain_extra_debuff += 2 * me.p4_astral_eclipse_stacks;
        enemy.gain_extra_debuff += 3 * me.p5_astral_eclipse_stacks;
    }
    do_mutual_growth_setup(idx) {
        const me = this.players[idx];
        me.mutual_growth_stacks += me.p2_mutual_growth_stacks;
        me.mutual_growth_stacks += (me.replay1810?2:1) * me.p3_mutual_growth_stacks;
        me.mutual_growth_stacks += 2 * me.p4_mutual_growth_stacks;
        me.mutual_growth_stacks += 3 * me.p5_mutual_growth_stacks;
    }
    get_n_different_five_elements(idx) {
        if(this.players[idx].elements_united||hasHundred(this.players[idx],31027))return 5;
        const cards = this.players[idx].cards;
        let has_wood = false;
        let has_fire = false;
        let has_earth = false;
        let has_metal = false;
        let has_water = false;
        let has_m_cosmos_seal = false;
        let different_elements = 0;
        for (let i=0; i<cards.length; i++) {
            let card_id = cards[i];
            let card = swogi[card_id];
            // 混元化灵的被动按每张卡计算；网页基础值为一、二级加一，三级加二。
            if (card_id.startsWith("13512")) {
                different_elements += card_id.endsWith("3") ? 2 : 1;
            }
            if (card.is_wood_spirit && !has_wood) {
                has_wood = true;
                different_elements += 1;
            }
            if (card.is_fire_spirit && !has_fire) {
                has_fire = true;
                different_elements += 1;
            }
            if (card.is_earth_spirit && !has_earth) {
                has_earth = true;
                different_elements += 1;
            }
            if (card.is_metal_spirit && !has_metal) {
                has_metal = true;
                different_elements += 1;
            }
            if (card.is_water_spirit && !has_water) {
                has_water = true;
                different_elements += 1;
            }
            if (card.name === "M - Cosmos Seal" && !has_m_cosmos_seal) {
                has_m_cosmos_seal = true;
                different_elements += 2;
            }
        }
        if (this.players[idx].vase_count_elements_stacks > 0) {
            for (const id of this.players[idx].five_elements_pure_vase_cards) {
                if (!id) continue;
                const c = swogi[id];
                // 玉瓶只加入实际五行，不触发化灵等卡组被动。
                if(c.is_wood_spirit&&!has_wood){has_wood=true;different_elements++;}
                if(c.is_fire_spirit&&!has_fire){has_fire=true;different_elements++;}
                if(c.is_earth_spirit&&!has_earth){has_earth=true;different_elements++;}
                if(c.is_metal_spirit&&!has_metal){has_metal=true;different_elements++;}
                if(c.is_water_spirit&&!has_water){has_water=true;different_elements++;}
            }
        }
        if (has_fire && hasStrategy(this.players[idx],147)) different_elements++;
        return Math.min(5, different_elements);
    }
    do_concentrated_element(idx) {
        if (!this.players[idx].elements_united&&this.get_n_different_five_elements(idx) !== 1) {
            return;
        }
        const me = this.players[idx];
        me.speed += 3 * me.p2_concentrated_element_stacks;
        me.speed += 4 * me.p3_concentrated_element_stacks;
        me.speed += 5 * me.p4_concentrated_element_stacks;
        me.speed += 6 * me.p5_concentrated_element_stacks;
    }
    do_innate_mark(idx) {
        const me = this.players[idx];
        if (me.innate_mark_stacks === 0) {
            return;
        }
        if (me.innate_wood_stacks > 0) {
            this.increase_idx_activate(idx, "activate_wood_spirit_stacks", 1);
        }
        if (me.innate_fire_stacks > 0) {
            this.increase_idx_activate(idx, "activate_fire_spirit_stacks", 1);
        }
        if (me.innate_earth_stacks > 0) {
            this.increase_idx_activate(idx, "activate_earth_spirit_stacks", 1);
        }
        if (me.innate_metal_stacks > 0) {
            this.increase_idx_activate(idx, "activate_metal_spirit_stacks", 1);
        }
        if (me.innate_water_stacks > 0) {
            this.increase_idx_activate(idx, "activate_water_spirit_stacks", 1);
        }
    }
    do_peach_branch_ruyi(idx) {
        for (let i=0; i<this.players[idx].peach_branch_ruyi_stacks; i++) {
            this.increase_idx_x_by_c(idx, "guard_up", 1);
        }
    }
    do_mark_of_water_spirit(idx) {
        for (let i=0; i<this.players[idx].mark_of_water_spirit_stacks; i++) {
            this.increase_idx_activate(idx, "activate_water_spirit_stacks", 1);
            this.increase_idx_qi(idx, 1);
        }
    }
    do_courage_to_fight(idx) {
        for (let i=0; i<this.players[idx].courage_to_fight_stacks; i++) {
            this.increase_idx_x_by_c(idx, "increase_atk", 1);
            this.increase_idx_debuff(idx, "wound", 1);
        }
    }
    do_firmness_body(idx) {
        const me = this.players[idx];
        for (let i=0; i<me.p2_firmness_body_stacks; i++) {
            this.for_each_idx_x_add_idx_c_pct_y(idx, "physique", idx, 10, "hp");
        }
        for (let i=0; i<me.p3_firmness_body_stacks; i++) {
            this.for_each_idx_x_add_idx_c_pct_y(idx, "physique", idx, 11.111112, "hp");
        }
        for (let i=0; i<me.p4_firmness_body_stacks; i++) {
            this.for_each_idx_x_add_idx_c_pct_y(idx, "physique", idx, 14.285715, "hp");
        }
        for (let i=0; i<me.p5_firmness_body_stacks; i++) {
            this.for_each_idx_x_add_idx_c_pct_y(idx, "physique", idx, 16.666667, "hp");
        }
    }
    do_full_of_force(idx) {
        const me = this.players[idx];
        for (let i=0; i<me.p2_full_of_force_stacks; i++) {
            this.increase_idx_force(idx, 1);
        }
        for (let i=0; i<me.p3_full_of_force_stacks; i++) {
            this.increase_idx_x_by_c(idx, "max_force", 1);
            this.increase_idx_force(idx, 1);
        }
        for (let i=0; i<me.p4_full_of_force_stacks; i++) {
            this.increase_idx_x_by_c(idx, "max_force", 2);
            this.increase_idx_force(idx, 1);
        }
        for (let i=0; i<me.p5_full_of_force_stacks; i++) {
            this.increase_idx_x_by_c(idx, "max_force", 3);
            this.increase_idx_force(idx, 1);
        }
    }
    do_mark_of_dark_heart(idx) {
        const me = this.players[idx];
        for (let i=0; i<me.p2_mark_of_dark_heart_stacks; i++) {
            this.increase_idx_debuff(idx, "internal_injury", 1);
            this.increase_idx_x_by_c(idx, "regen", 1);
        }
        for (let i=0; i<me.p3_mark_of_dark_heart_stacks; i++) {
            this.increase_idx_debuff(idx, "internal_injury", 2);
            this.increase_idx_x_by_c(idx, "regen", 2);
        }
        for (let i=0; i<me.p4_mark_of_dark_heart_stacks; i++) {
            this.increase_idx_debuff(idx, "internal_injury", 2);
            this.increase_idx_x_by_c(idx, "regen", 2);
        }
        for (let i=0; i<me.p5_mark_of_dark_heart_stacks; i++) {
            this.increase_idx_debuff(idx, "internal_injury", 3);
            this.increase_idx_x_by_c(idx, "regen", 3);
        }
    }
    do_entering_styx(idx) {
        const me = this.players[idx];
        if (me.entering_styx_stacks === 0) {
            return;
        }
        this.increase_idx_debuff(idx, "styx", me.entering_styx_stacks);
    }
    do_zen_mind_forging_body(idx) {
        const me = this.players[idx];
        if (me.zen_mind_forging_body_stacks === 0) {
            return;
        }
        this.increase_idx_physique(idx, me.zen_mind_forging_body_stacks);
    }
    try_upgrade_card(player_idx, card_idx) {
        const card_id = this.players[player_idx].cards[card_idx];
        if (card_id.startsWith("D")) {
            return false;
        }
        const upgrade_level = card_id.substring(card_id.length - 1);
        if (upgrade_level === "3") {
            return false;
        }
        const new_level = parseInt(upgrade_level) + 1;
        const new_card_id = card_id.substring(0, card_id.length - 1) + new_level;
        if (swogi[new_card_id].does_not_exist) {
            return false;
        }
        this.players[player_idx].cards[card_idx] = new_card_id;
        this.log("player " + player_idx + " upgrades " + format_card(card_id) + " to " + format_card(new_card_id));
        return true;
    }
    try_downgrade_card(player_idx, card_idx) {
        const card_id = this.players[player_idx].cards[card_idx];
        if (card_id.startsWith("D")) {
            return false;
        }
        const upgrade_level = card_id.substring(card_id.length - 1);
        if (upgrade_level === "1") {
            return false;
        }
        const new_level = parseInt(upgrade_level) - 1;
        const new_card_id = card_id.substring(0, card_id.length - 1) + new_level;
        if (swogi[new_card_id].does_not_exist) {
            return false;
        }
        this.players[player_idx].cards[card_idx] = new_card_id;
        this.log("player " + player_idx + " downgrades " + format_card(card_id) + " to " + format_card(new_card_id));
        return true;
    }
    do_pact_of_equilibrium(idx) {
        const me = this.players[idx];
        for (let i=0; i<me.pact_of_equilibrium_stacks; i++) {
            let upgrades = Math.floor(me.hand_count / 2);
            for (let card_idx = 0; card_idx < me.cards.length && upgrades > 0; card_idx++) {
                const card_id = me.cards[card_idx];
                const upgrade_level = card_id.substring(card_id.length - 1);
                if (upgrade_level === "1" && this.try_upgrade_card(idx, card_idx)) {
                    upgrades -= 1;
                }
            }
        }
    }
    do_the_body_of_fierce_tiger(idx) {
        const me = this.players[idx];
        if (me.the_body_of_fierce_tiger_stacks === 0) {
            return;
        }
        if (me.hp < 120) {
            return;
        }
        let upgrades = me.the_body_of_fierce_tiger_stacks;
        for (let card_idx = 0; card_idx < me.cards.length && upgrades > 0; card_idx++) {
            const card_id = me.cards[card_idx];
            const upgrade_level = card_id.substring(card_id.length - 1);
            const name = swogi[card_id].name;
            const is_innate = name === "Kun Wu Metal Ring" ||
                            name === "Metal Spirit - Vigorous" ||
                            name === "Earth Spirit - Landslide";
            if (upgrade_level === "1" && is_innate && this.try_upgrade_card(idx, card_idx)) {
                upgrades -= 1;
            }
        }
        for (let card_idx = 0; card_idx < me.cards.length && upgrades > 0; card_idx++) {
            const card_id = me.cards[card_idx];
            const upgrade_level = card_id.substring(card_id.length - 1);
            if (upgrade_level === "1" && this.try_upgrade_card(idx, card_idx)) {
                upgrades -= 1;
            }
        }
    }
    do_pact_of_adversity_reinforcement(idx) {
        const me = this.players[idx];
        for (let i=0; i<me.pact_of_adversity_reinforcement_stacks; i++) {
            for (let card_idx = 0; card_idx < me.cards.length; card_idx++) {
                if (this.try_upgrade_card(idx, card_idx)) {
                    break;
                }
            }
        }
    }
    activate_flower_neighbors() {
        const p=this.players[0],slot=p.currently_triggering_card_idx;
        for(const i of new Set([this.get_prev_idx(slot),this.get_next_idx(slot)])){
            if(i!==slot&&!p.empty_slots?.[i]&&!p.ignored_slots?.[i])this.activate_element_of_card(p.cards[i]);
        }
    }
    do_opening(card_idx, trigger_idx) {
        const me = this.players[0];
        const card_id = me.cards[card_idx];
        const card = swogi[card_id];
        const action = card.opening;
        if (action === undefined) {
            return;
        }
        if (trigger_idx === undefined) {
            trigger_idx = card_idx;
        }
        const prev_triggering_idx = me.currently_triggering_card_idx;
        const prev_triggering_id = me.currently_triggering_card_id;
        const prev_bonus_atk_amt = me.bonus_atk_amt;
        me.bonus_atk_amt = 0;
        const prev_bonus_rep_amt = me.bonus_rep_amt;
        const prev_this_trigger_directly_attacked = me.this_trigger_directly_attacked;
        me.currently_triggering_card_idx = trigger_idx;
        me.currently_triggering_card_id = card_id;
        me.bonus_rep_amt = 0;
        me.damage_dealt_to_hp_by_this_card_atk = 0;
        me.this_trigger_directly_attacked = false;
        this.do_action(action);
        me.currently_triggering_card_idx = prev_triggering_idx;
        me.currently_triggering_card_id = prev_triggering_id;
        me.bonus_atk_amt = prev_bonus_atk_amt;
        me.bonus_rep_amt = prev_bonus_rep_amt;
        me.this_trigger_directly_attacked = prev_this_trigger_directly_attacked;
    }
    hundred_opening() {
        if (this.players[0].qi === 0) this.qi(1);
    }
    start_of_game_setup() {
        for(const p of this.players)p.initial_battle_hp=p.hp;
        for (let idx=0;idx<2;idx++) {prepareStrategyDeck(this,idx);prepareHundred(this,idx);}
        for (let idx = 0; idx < 2; idx++) {
            this.players[idx].post_deck_setup();
            this.do_guxu_golden_book(idx);
            setupBatchPassives(this, idx);
        }
        const lockChase = this.players.some(p => p.cards.includes('D23035'));
        const halfQi = this.players.some(p => p.cards.includes('D23045'));
        for (const p of this.players) {
            if (lockChase) p.dream_predicament_for_immortals_stacks = 3;
            if (halfQi) p.dream_nine_evil_ruptsprite_stacks = 1;
        }
        for (let idx = 0; idx < 2; idx++) {
            this.do_the_body_of_fierce_tiger(idx);
            this.do_pact_of_equilibrium(idx);
            this.do_pact_of_adversity_reinforcement(idx);
            this.do_coral_sword(idx);
            this.do_store_qi(idx);
            this.do_mad_obsession(idx);
            this.do_sword_rhyme_cultivate(idx);
            this.do_divination(idx);
            this.do_stargaze(idx);
            this.do_astral_eclipse(idx);
            this.do_mutual_growth_setup(idx);
            this.do_concentrated_element(idx);
            this.do_firmness_body(idx);
            this.do_peach_branch_ruyi(idx);
            this.do_mark_of_water_spirit(idx);
            for (let i = 0; i < this.players[idx].mark_of_wood_spirit_stacks; i++) {
                this.increase_idx_activate(idx, "activate_wood_spirit_stacks", 1);
                this.increase_idx_qi(idx, 1);
            }
            this.do_shadow_owl_reishi(idx);
            this.do_full_of_force(idx);
            this.do_innate_mark(idx);
            this.do_courage_to_fight(idx);
            this.do_mark_of_dark_heart(idx);
            this.do_entering_styx(idx);
            this.do_zen_mind_forging_body(idx);
            this.do_resonance_setup(idx);
            // 化神仙命忘忧的准备授牌已由输入体现，战斗仍需单独激活木灵。
            for (let i=0; i<this.players[idx].forget_worries_fate_stacks; i++) {
                this.increase_idx_activate(idx, "activate_wood_spirit_stacks", 1);
            }
            const player=this.players[idx];
            // 角色与赛季同名效果按一次处理，不能把角色编号直接当成赛季编号。
            if(player.spirit_tree&&!hasStrategy(player,409)&&!hasHundred(player,7083)){
                const n=3*this.get_n_different_five_elements(idx);
                if(n){this.increase_idx_max_hp(idx,n);this.increase_idx_hp(idx,n);}
            }
            if(player.cloud_rain&&!hasStrategy(player,384)&&!hasHundred(player,7069)){
                const count=player.cards.concat(player.hand_cards).filter(id=>swogi[id].is_cloud_sword).length;
                this.increase_idx_qi(idx,Math.min(player.dragon_ascent?5:3,Math.floor(count/2)));
            }
            if (this.players[idx].hundred_schools) setupHundred(this, idx);
            else setupStrategies(this, idx);
            applyRefinements(this, idx);
            if (idx === 1) {
                this.swap_players();
            }
            const nc = this.players[0].cards.length;
            for (let card_idx = 0; card_idx < nc; card_idx++) {
                this.do_opening(card_idx);
            }
            this.do_five_elements_pure_vase();
            this.do_dream_unrestrained_sword_zero_setup();
            if (idx === 1) {
                this.swap_players();
            }
        }
    }
    do_guxu_golden_book(idx) {
        const p = this.players[idx], count = p.cards.length;
        // 按数据库原文环形取相邻格；只有明确空格可生成，普通攻击牌不能覆盖。
        for (let repeat = 0; repeat < p.guxu_golden_book_stacks; repeat++) {
            for (let i = 0; i < count; i++) {
                if (!/^62503[123]$/.test(p.cards[i])) continue;
                let upgrades = 0;
                for (const [slot, generated] of [[(i + count - 1) % count, '625041'], [(i + 1) % count, '625051']]) {
                    if (p.empty_slots?.[slot]) {
                        p.cards[slot] = generated;
                        p.empty_slots[slot] = false;
                        p.can_play[slot] = true;
                    } else upgrades++;
                }
                p.cards[i] = `62503${Math.min(3, Number(p.cards[i].slice(-1)) + upgrades)}`;
            }
        }
    }
    swap_players() {
        const players = this.players;
        const temp = players[0];
        players[0] = players[1];
        players[1] = temp;
    }
    sim_n_turns(n) {
        this.start_of_game_setup();
        let i = 0;
        for (; i<n; i++) {
            this.log("turn " + i + " begins");
            this.indent();
            if (i % 2 === 1) {
                this.swap_players();
            }
            this.sim_turn();
            if (i % 2 === 1) {
                this.swap_players();
            }
            this.unindent();
            this.log("turn " + i + " ends");
            if (this.game_over) {
                break;
            }
        }
        const alive = this.players.map(p => p.hp > 0);
        this.winner = this.game_over && alive[0] !== alive[1] ? (alive[0] ? 0 : 1) : null;
        this.result_status = !this.game_over ? "timeout" : this.winner === null ? "draw" : "win";
        this.turns_taken = Math.min(i + 1, n);
        this.log("result: " + this.result_status + "; winner: " + this.winner);
    }
    sim_n_turns_zongzi(n) {
        this.start_of_game_setup();
        let i = 0;
        for (; i<n; i++) {
            this.log("turn " + i + " begins");
            this.indent();
            this.sim_turn();
            this.unindent();
            this.log("turn " + i + " ends");
            if (this.game_over) {
                break;
            }
        }
        const alive = this.players.map(p => p.hp > 0);
        this.winner = this.game_over && alive[0] !== alive[1] ? (alive[0] ? 0 : 1) : null;
        this.result_status = !this.game_over ? "timeout" : this.winner === null ? "draw" : "win";
        this.turns_taken = Math.min(i + 1, n);
        this.log("result: " + this.result_status + "; winner: " + this.winner);
    }
    do_action(arr) {
        // the actions list is like this: [["atk", 14], ["injured", ["regain_sword_intent"]]]
        // so we need to call this[arr[0]] passing in the rest of the array as arguments
        let ret = undefined;
        if (arr.length === 0) {
            this.log("empty action list");
            return ret;
        }
        // if arr[0] is actually an array, then try calling do_action on all the elements of arr
        if (Array.isArray(arr[0])) {
            for (let i=0; i<arr.length; i++) {
                ret = this.do_action(arr[i]);
            }
            return ret;
        }
        let action_name = arr[0];
        let args = arr.slice(1);
        if (this[action_name] === undefined) {
            this.log("action " + action_name + " is not defined");
            this.crash();
        }
        return this[action_name](...args);
    }
    do_cloud_sword_softheart_and_friends(card_id) {
        if (this.is_cloud_sword(card_id)) {
            const me = this.players[0];
            if (me.cloud_sword_softheart_stacks > 0) {
                this.heal(me.cloud_sword_softheart_stacks);
            }
            for (let i=0; i<me.lithe_as_cat_stacks; i++) {
                this.increase_idx_qi(0, 1);
            }
            for (let i=0; i<me.p2_rule_of_the_cloud_stacks; i++) {
                this.increase_idx_def(0, 1);
            }
            for (let i=0; i<me.p3_rule_of_the_cloud_stacks; i++) {
                this.increase_idx_def(0, 2);
            }
            for (let i=0; i<me.p4_rule_of_the_cloud_stacks; i++) {
                this.increase_idx_def(0, 2);
            }
            for (let i=0; i<me.p5_rule_of_the_cloud_stacks; i++) {
                this.increase_idx_def(0, 3);
            }
            if (me.cloud_sword_clear_heart_stacks > 0) {
                this.chase();
                me.cloud_sword_clear_heart_stacks -= 1;
            }
        }
    }
    do_unrestrained_sword_count(card_id) {
        // if this card has "Unrestrained Sword" in the name, increment unrestrained_sword_count
        const me = this.players[0];
        if (this.is_unrestrained_sword(card_id)) {
            this.players[0].unrestrained_sword_count += 1;
            this.log("incremented unrestrained_sword_count to " + this.players[0].unrestrained_sword_count);
            this.reduce_idx_x_by_c(0, "unrestrained_sword_clear_heart_stacks", 1);
        }
    }
    do_sweet_zongzi_count(card_id) {
        const card = swogi[card_id];
        if (card.is_sweet) {
            this.players[0].sweet_zongzi_count += 1;
            this.log("incremented sweet_zongzi_count to " + this.players[0].sweet_zongzi_count);
        }
    }
    do_alkaline_water_zongzi(card_id) {
        if (this.players[0].alkaline_water_zongzi_stacks === 0) {
            return;
        }
        const card = swogi[card_id];
        if (card.is_sweet) {
            this.increase_idx_qi(0, this.players[0].alkaline_water_zongzi_stacks);
        }
        if (card.is_salty) {
            this.heal(this.players[0].alkaline_water_zongzi_stacks * 2);
        }
    }
    do_salted_egg_yolk_zongzi(card_idx) {
        if (this.players[0].salted_egg_yolk_zongzi_stacks > 0) {
            this.reduce_idx_x_by_c(0, "salted_egg_yolk_zongzi_stacks", 1);
            if (!this.try_upgrade_card(0, card_idx)) {
                this.add_c_of_x(2, "appetite");
            }
        }
    }
    do_cloud_sword_chain_count(card_id) {
        const me = this.players[0];
        // if this card has "Cloud Sword" in the name, increment cloud_sword_chain_count
        if (this.is_cloud_sword(card_id)) {
            me.cloud_sword_chain_count += 1;
            this.log("incremented cloud_sword_chain_count to " + me.cloud_sword_chain_count);
            me.cloud_sword_used_count += 1;
            this.do_step_moon_into_cloud(card_id);
        } else {
            if (me.cloud_sea > 0) {
                me.cloud_sea -= 1;
                strategyCloudSeaUsed(this);
                me.cloud_sword_chain_count += 1;
                this.log("consumed 1 cloud_sea, incremented cloud_sword_chain_count to " + me.cloud_sword_chain_count);
                me.cloud_sword_used_count += 1;
            } else
            if (me.endurance_as_cloud_sea_stacks > 0) {
            } else
            if (me.cloud_sword_chain_count > 0) {
                me.cloud_sword_chain_count = 0;
                this.log("reset cloud_sword_chain_count to 0");
            }
        }
    }
    do_elemental_spirit_stuff(card_id) {
        this.players[0].last_card_id = card_id;
    }
    do_step_moon_into_cloud(card_id) {
        if (this.players[0].step_moon_into_cloud_stacks === 0) {
            return;
        }
        if (this.is_cloud_sword(card_id)) {
            this.for_each_x_add_y("step_moon_into_cloud_stacks", "increase_atk");
        }
    }
    do_emptiness_sword_formation(card_id) {
        const atk = this.players[0].emptiness_sword_formation_stacks;
        if (atk === 0) {
            return;
        }
        if (this.is_sword_formation(card_id)) {
            this.log("Attacking for " + atk + " from emptiness sword formation.");
            this.atk(atk, true);
        }
    }
    do_beast_spirit_sword_formation(card_id) {
        const stacks = this.players[0].beast_spirit_sword_formation_stacks;
        if (stacks === 0) {
            return;
        }
        if (this.players[0].triggered_beast_spirit_sword_formation) {
            return;
        }
        if (this.is_sword_formation(card_id) || this.is_spirit_sword(card_id)) {
            this.players[0].triggered_beast_spirit_sword_formation = true;
            const dmg = stacks * this.players[0].qi;
            if (dmg > 0) {
                this.log("Dealing " + dmg + " damage from beast spirit sword formation.");
                this.deal_damage(dmg);
            }
        }
    }
    has_dharma_spirit_sword_in_deck() {
        const me = this.players[0];
        for (let i = 0; i < me.cards.length; i++) {
            if (swogi[me.cards[i]].name === "Dream - Dharma Spirit Sword") {
                return true;
            }
        }
        return false;
    }
    has_dream_bearing_load_in_deck() {
        const me = this.players[0];
        for (let i = 0; i < me.cards.length; i++) {
            if (swogi[me.cards[i]].name === "Dream - Bearing the Load") {
                return true;
            }
        }
        return false;
    }
    do_sword_qi(card_id) {
        const me = this.players[0];
        if (me.sword_qi <= 0) {
            return;
        }
        let triggers = false;
        triggers |= this.is_sword(card_id) && this.has_dharma_spirit_sword_in_deck();
        triggers |= this.is_spirit_sword(card_id);
        triggers |= hasStrategy(me,379) && this.is_cloud_sword(card_id);
        triggers |= hasStrategy(me,387) && /^61103[123]$/.test(card_id);
        if (triggers) {
            this.log("Dealing " + me.sword_qi + " damage from sword qi.");
            this.deal_damage(me.sword_qi);
        }
    }
    do_dream_cloud_sword_softheart_sword_formation_gives_cloud_sea(card_id) {
        const stacks = this.players[0].dream_cloud_sword_softheart_sword_formation_gives_cloud_sea;
        if (stacks <= 0) return;
        if (this.is_sword_formation(card_id)) {
            this.add_c_of_x(stacks, "cloud_sea");
        }
    }
    do_dream_unrestrained_sword_zero_setup() {
        const me = this.players[0];
        let count = 0;
        for (let i = 0; i < me.cards.length; i++) {
            const cid = me.cards[i];
            if (cid === "D11094" || cid === "D11095") {
                count++;
            }
        }
        if (count > 0) {
            this.increase_idx_x_by_c(0, "dream_unrestrained_sword_zero_stacks", me.replay1810 ? count : count * 2);
        }
    }
    do_dream_unrestrained_sword_zero_upgrade(card_idx) {
        const me = this.players[0];
        if (me.dream_unrestrained_sword_zero_stacks <= 0) {
            return;
        }
        const card_id = me.cards[card_idx];
        if (!this.is_unrestrained_sword(card_id) || (me.replay1810 && !card_id.endsWith('1'))) {
            return;
        }
        if (me.hp <= 8) {
            return;
        }
        if (this.try_upgrade_card(0, card_idx)) {
            this.reduce_idx_x_by_c(0, "dream_unrestrained_sword_zero_stacks", 1);
            this.reduce_idx_hp(0, 8, false);
        }
    }
    do_stance_of_fierce_attack(card_id) {
        const me = this.players[0];
        const reps = me.stance_of_fierce_attack_stacks;
        if (reps > 0 ) {
            const atk = 3;
            // 赛季注册牌没有旧动作数组。镇岳掌按牌类触发，奇偶格只改变本牌自身效果。
            if (is_add_physique(card_id)||me.replay1810&&/^(14280|14482|94505|64201|24602)[123]$/.test(card_id)) {
                for (let i=0; i<reps; i++) {
                    this.log("Attacking for " + atk + " from stance of fierce attack.");
                    this.atk(atk, true);
                }
            }
        }
    }
    do_hunter_hunting_hunter(card_id) {
        const me = this.players[0];
        const atk = me.hunter_hunting_hunter_stacks;
        if (atk > 0) {
            if (is_post_action(card_id)) {
                this.log("Attacking for " + atk + " from hunter hunting hunter.");
                this.atk(atk, true);
            }
        }
    }
    do_endless_sword_formation() {
        const me = this.players[0];
        if (me.endless_sword_formation_stacks > 0 && me.this_card_directly_attacked) {
            this.reduce_idx_x_by_c(0, "endless_sword_formation_stacks", 1);
            this.log("Attacking for 5 from endless sword formation.");
            this.atk(5, true);
        }
    }
    do_observe_body() {
        const me = this.players[0];
        if (me.observe_body_stacks > 0 && me.this_card_directly_attacked) {
            const amt = me.observe_body_stacks;
            this.reduce_idx_x_by_c(0, "observe_body_stacks", amt);
            this.log("Attacking for " + amt + " from observe body.");
            this.atk(amt, true);
        }
    }
    do_cloud_sword_endless(card_id) {
        const me = this.players[0];
        if (this.is_cloud_sword(card_id) &&
            me.cloud_sword_endless_stacks > 0 &&
            me.this_card_directly_attacked) {
            const amt = me.cloud_sword_endless_stacks;
            this.log("Attacking for " + amt + " from cloud sword - endless.");
            this.atk(amt, true);
        }
    }
    do_m_shifting_stars(card_id) {
        const me = this.players[0];
        if (is_astral_move(card_id) &&
            me.m_shifting_stars_stacks > 0) {
            this.become_star_point(1);
            this.atk(me.m_shifting_stars_stacks);
        }
    }
    do_sword_formation_guard(idx) {
        const me = this.players[0];
        if (me.trigger_depth > 1) {
            return;
        }
        if (idx !== 0) {
            return;
        }
        for (let i=0; i<me.p2_sword_formation_guard_stacks; i++) {
            this.increase_idx_def(0, 1);
            this.add_c_of_x(1, "moon_water_sword_formation_stacks");
        }
        for (let i=0; i<me.p3_sword_formation_guard_stacks; i++) {
            this.increase_idx_def(0, 3);
            this.add_c_of_x(1, "moon_water_sword_formation_stacks");
        }
        for (let i=0; i<me.p4_sword_formation_guard_stacks; i++) {
            this.increase_idx_def(0, 6);
            this.add_c_of_x(1, "moon_water_sword_formation_stacks");
        }
        for (let i=0; i<me.p5_sword_formation_guard_stacks; i++) {
            this.increase_idx_def(0, 9);
            this.add_c_of_x(1, "moon_water_sword_formation_stacks");
        }
    }
    do_regenerating_body(idx) {
        if (idx !== 0) {
            return;
        }
        const me = this.players[0];
        if (me.trigger_depth > 1) {
            return;
        }
        for (let i=0; i<me.p2_regenerating_body_stacks; i++) {
            this.increase_idx_physique(0, 1);
            this.increase_idx_hp(0, 1);
        }
        for (let i=0; i<me.p3_regenerating_body_stacks; i++) {
            this.increase_idx_physique(0, 1);
            this.increase_idx_hp(0, 2);
        }
        for (let i=0; i<me.p4_regenerating_body_stacks; i++) {
            this.increase_idx_physique(0, 2);
            this.increase_idx_hp(0, 4);
        }
        for (let i=0; i<me.p5_regenerating_body_stacks; i++) {
            this.increase_idx_physique(0, 2);
            this.increase_idx_hp(0, 6);
        }
    }
    do_resonance_store_qi(idx) {
        if (idx !== 0) {
            return;
        }
        const me = this.players[0];
        if (me.resonance_store_qi_stacks > 0) {
            this.increase_idx_qi(0, 1);
        }
    }
    do_resonance_inheritance_of_spirit_sword(card_id) {
        const me = this.players[0];
        if (me.resonance_inheritance_of_spirit_sword_stacks === 0) {
            return;
        }
        if (!this.is_spirit_sword(card_id)) {
            return;
        }
        this.increase_idx_qi(0, 2);
        me.resonance_inheritance_of_spirit_sword_stacks = 0;
    }
    do_record_musician_card_played_for_chord_in_tune(card_id) {
        if (swogi[card_id].marking === "mu") {
            this.players[0].has_played_musician_card = 1;
        }
    }
    do_crash_citta_dharma(card_id) {
        if (battleHpCost(this.players[0],card_id) > 0) {
            this.for_each_x_add_y("crash_citta_dharma_stacks", "force");
        }
    }
    is_crash_fist(card_id) {
        return (
            this.players[0].crash_footwork_stacks > 0 ||
            this.players[0].dream_crash_footwork_fake_crash_fist > 0 ||
        is_crash_fist(card_id));
    }
    get_debuff_count(idx) {
        const me = this.players[idx];
        let ret = 0;
        ret += me.decrease_atk;
        ret += me.internal_injury;
        ret += me.wound;
        ret += me.styx;
        ret += me.entangle;
        ret += me.flaw;
        ret += me.weaken;
        return ret;
    }
    do_pre_crash_fist(card_id) {
        if (!this.is_crash_fist(card_id)) {
            return;
        }
        const me = this.players[0];
        if (me.replay1810 && me.crash_fist_stygian_night_stacks > 0) {
            // 冥转移等效果可在两击之间改变自身负面，历史回放逐击取值。
            me.stygianPerHit = true;
        } else if (me.crash_fist_stygian_night_stacks > 0) {
            const debuff_amt = this.get_debuff_count(0);
            const bonus_atk = Math.min(debuff_amt, me.crash_fist_stygian_night_stacks);
            this.increase_idx_x_by_c(0, "bonus_atk_amt", bonus_atk);
        }
        this.for_each_x_add_y("crash_fist_poke_stacks", "bonus_atk_amt");
        this.for_each_x_add_y("crash_fist_block_stacks", "def");
        this.for_each_x_add_y("crash_fist_shake_stacks", "force");
        const wound_amt = me.crash_fist_entangle_stacks;
        this.increase_idx_debuff(1, "wound", wound_amt);
        this.for_each_x_add_y("crash_fist_blitz_stacks", "this_card_crash_fist_blitz_stacks");
        if (me.crash_fist_truncate_stacks > 0) {
            this.transfer_random_debuff();
        }
        this.for_each_x_add_y("crash_fist_inch_force_stacks", "this_card_crash_fist_inch_force_stacks");
        this.for_each_x_add_y("crash_fist_star_seizing_stacks", "this_card_crash_fist_star_seizing_stacks");
        this.for_each_x_add_y("crash_fist_blink_stacks", "agility");
        this.for_each_x_add_y("crash_fist_shocked_stacks", "this_card_crash_fist_shocked_stacks");
        this.for_each_x_add_y("m_crash_fist_entangle_stacks", "this_card_m_crash_fist_entangle_stacks");
        me.this_card_dream_crash_fist_continue_count += me.dream_crash_fist_continue_count;
        if (!swogi[card_id].is_crash_fist_continue)
        {
            me.crash_fist_block_stacks = 0;
            me.crash_fist_shake_stacks = 0;
            me.crash_fist_entangle_stacks = 0;
            me.crash_fist_blitz_stacks = 0;
            me.crash_fist_truncate_stacks = 0;
            me.crash_fist_inch_force_stacks = 0;
            me.crash_fist_blink_stacks = 0;
            me.crash_fist_shocked_stacks = 0;
            me.m_crash_fist_entangle_stacks = 0;
            me.crash_fist_star_seizing_stacks = 0;
            me.dream_crash_fist_continue_count = 0;
        }
    }
    do_post_crash_fist(card_id) {
        if (!this.is_crash_fist(card_id)) {
            return;
        }
        const me = this.players[0];
        me.this_card_crash_fist_blitz_stacks = 0;
        me.this_card_crash_fist_inch_force_stacks = 0;
        if (me.this_card_crash_fist_star_seizing_stacks > 0) {
            me.this_card_crash_fist_star_seizing_stacks = 0;
            this.for_each_x_add_c_pct_y("damage_dealt_to_hp_by_this_card_atk", 60, "hp");
        }
        if (me.this_trigger_directly_attacked
            && !swogi[card_id].is_crash_fist_continue
        ) {
            me.crash_fist_poke_stacks = 0;
        }
        me.crash_fist_poke_stacks += me.later_crash_fist_poke_stacks;
        me.later_crash_fist_poke_stacks = 0;
        if (me.this_card_dream_crash_fist_continue_count > 0) {
            const count = me.this_card_dream_crash_fist_continue_count;
            me.this_card_dream_crash_fist_continue_count = 0;
            for (let i = 0; i < count; i++) this.atk(2, true);
        }
    }
    do_crash_fist_shocked(card_id) {
        const me = this.players[0];
        if (me.this_card_crash_fist_shocked_stacks === 0) {
            return;
        }
        if (!this.is_crash_fist(card_id)) {
            return;
        }
        if (this.players[0].this_card_crash_fist_shocked_stacks > 0) {
            let atk_amt = 1;
            atk_amt += Math.floor(0.2 * this.players[0].hp_lost);
            this.log("Attacking for " + atk_amt + " from crash fist - shocked effect.");
            this.atk(atk_amt, true);
        }
        this.players[0].this_card_crash_fist_shocked_stacks = 0;
    }
    do_m_crash_fist_entangle(card_id) {
        const me = this.players[0];
        if (me.this_card_m_crash_fist_entangle_stacks === 0) {
            return;
        }
        if (!this.is_crash_fist(card_id)) {
            return;
        }
        // 幻·崩拳缠的追加攻击与牌面上的两段攻击分别结算。
        for (let s = 0; s < me.this_card_m_crash_fist_entangle_stacks; s++) {
            for (let i = 0; i < 2; i++) {
                this.atk(me.replay1810 ? 4 : 3, true);
            }
        }
        me.this_card_m_crash_fist_entangle_stacks = 0;
    }
    do_wood_spirit_formation(card_id) {
        const card = swogi[card_id];
        if (card.is_wood_spirit || hasStrategy(this.players[0],133) && card.is_fire_spirit) {
            this.for_each_x_add_y("wood_spirit_formation_stacks", "hp");
        }
    }
    do_wood_spirit_forceage_formation(card_id) {
        const card = swogi[card_id];
        if (card.is_wood_spirit) {
            const me = this.players[0];
            if (me.wood_spirit_forceage_formation_stacks > 0) {
                this.increase_idx_hp(0, me.increase_atk);
            }
        }
    }
    do_fire_spirit_formation(card_id) {
        const card = swogi[card_id];
        if (card.is_fire_spirit || hasStrategy(this.players[0],133) && card.is_earth_spirit) {
            const amt = this.players[0].fire_spirit_formation_stacks;
            this.reduce_idx_hp(1, amt);
            this.reduce_idx_max_hp(1, amt);
        }
    }
    do_earth_spirit_formation(card_id) {
        const card = swogi[card_id];
        if (card.is_earth_spirit || hasStrategy(this.players[0],133) && card.is_metal_spirit) {
            this.for_each_x_add_y("earth_spirit_formation_stacks", "def");
        }
    }
    do_metal_spirit_formation(card_id) {
        const card = swogi[card_id];
        if (card.is_metal_spirit || hasStrategy(this.players[0],133) && card.is_water_spirit) {
            this.for_each_x_add_y("metal_spirit_formation_stacks", "penetrate");
        }
    }
    do_water_spirit_formation(card_id) {
        const card = swogi[card_id];
        if (card.is_water_spirit || hasStrategy(this.players[0],133) && card.is_wood_spirit) {
            this.for_each_x_add_y("water_spirit_formation_stacks", "qi");
        }
    }
    do_cycle_of_five_elements_and_friends(card_id) {
        const me = this.players[0];
        let bail = true;
        if (me.p2_cycle_of_five_elements_stacks > 0) bail = false;
        if (me.p3_cycle_of_five_elements_stacks > 0) bail = false;
        if (me.p4_cycle_of_five_elements_stacks > 0) bail = false;
        if (me.p5_cycle_of_five_elements_stacks > 0) bail = false;
        if (me.blossom_dance_stacks > 0) {
            bail = false;
            if (me.has_used_water_spirit && swogi[card_id].name === "Wood Spirit - Peach Blossom Seal") {
                this.chase();
            }
        }
        if (bail) return;
        if (!this.cards_have_generating_interaction(me.last_card_id, card_id)) {
            return;
        }
        const def_amt = 3 * me.p2_cycle_of_five_elements_stacks;
        if (def_amt > 0) {
            this.increase_idx_def(0, def_amt);
        }
        const qi_amt = me.p3_cycle_of_five_elements_stacks;
        if (qi_amt > 0) {
            this.increase_idx_qi(0, qi_amt);
        }
        const hp_amt = 4 * me.p4_cycle_of_five_elements_stacks;
        if (hp_amt > 0) {
            this.add_c_of_x(hp_amt, "max_hp");
            this.heal(hp_amt);
        }
        const pen_amt = 4 * me.p5_cycle_of_five_elements_stacks;
        if (pen_amt > 0) {
            this.add_c_of_x(pen_amt, "penetrate");
        }
        if (me.blossom_dance_stacks > 0) {
            this.increase_idx_qi(0, 1);
            this.add_c_of_x(1, "max_hp");
            this.heal(1);

        }
    }
    do_swift_burning_seal(card_id, idx) {
        if (this.players[0].swift_burning_seal_stacks > 0) {
            if (is_seal(card_id)) {
                this.players[0].swift_burning_seal_stacks -= 1;
                this.players[0].can_play[idx] = false;
                this.chase();
            }
        }
    }
    do_astral_divination_hexagram(card_id) {
        if (this.players[0].astral_divination_hexagram_stacks === 0) {
            return;
        }
        if (is_astral_move(card_id)) {
            this.increase_idx_hexagram(0, 1);
        }
    }
    do_cosmos_seal(card_id) {
        if (this.players[0].cosmos_seal_stacks > 0) {
            const card = swogi[card_id];
            if (card.is_wood_spirit) {
                this.activate_wood_spirit();
                this.players[0].cosmos_seal_stacks -= 1;
                return;
            }
            if (card.is_fire_spirit) {
                this.activate_fire_spirit();
                this.players[0].cosmos_seal_stacks -= 1;
                return;
            }
            if (card.is_earth_spirit) {
                this.activate_earth_spirit();
                this.players[0].cosmos_seal_stacks -= 1;
                return;
            }
            if (card.is_metal_spirit) {
                this.activate_metal_spirit();
                this.players[0].cosmos_seal_stacks -= 1;
                return;
            }
            if (card.is_water_spirit) {
                this.activate_water_spirit();
                this.players[0].cosmos_seal_stacks -= 1;
                return;
            }
        }
    }
    do_post_strike(card_id, idx) {
        const me = this.players[0];
        if (me.can_post_action[idx]) {
            return;
        }
        if (!is_post_action(card_id)) {
            return;
        }
        for (let i=0; i<me.p2_post_strike_stacks; i++) {
            this.increase_idx_def(0, 2);
            this.add_c_of_x(2, "max_hp");
            this.heal(2);
        }
        for (let i=0; i<me.p3_post_strike_stacks; i++) {
            this.increase_idx_def(0, 3);
            this.add_c_of_x(3, "max_hp");
            this.heal(3);
        }
        for (let i=0; i<me.p4_post_strike_stacks; i++) {
            this.increase_idx_def(0, 4);
            this.add_c_of_x(4, "max_hp");
            this.heal(4);
        }
        for (let i=0; i<me.p5_post_strike_stacks; i++) {
            this.increase_idx_def(0, 5);
            this.add_c_of_x(5, "max_hp");
            this.heal(5);
        }
    }
    do_god_luck_approach(card_id) {
        const me = this.players[0];
        if (me.god_luck_approach_stacks > 0) {
            const card = swogi[card_id];
            const opening = card.opening;
            if (opening !== undefined) {
                this.do_action(opening);
                this.deal_damage(3);
                this.reduce_c_of_x(1, "god_luck_approach_stacks");
            }
        }
    }
    do_god_luck_avoid(card_id) {
        const me = this.players[0];
        if (me.trigger_depth > 1) {
            return;
        }
        if (me.god_luck_avoid_stacks > 0) {
            const card = swogi[card_id];
            const opening = card.opening;
            if (opening === undefined) {
                this.increase_idx_def(0, 3);
                this.heal(2);
                this.reduce_c_of_x(1, "god_luck_avoid_stacks");
            }
        }
    }
    just_do_the_card_and_nothing_else(card) {
        if (this.players[0].hundred_replace_normal) {this.players[0].hundred_replace_normal=false;return;}
        if (typeof card.card_actions !== 'function')
            throw new Error(`触发牌缺少执行代码：${this.players[0].currently_triggering_card_id} ${card.name}`);
        card.card_actions(this);
    }
    add_enemy_random_debuff_from_pool(c, pool) {
      const debuff = this.random_debuff_from_pool(pool);
      if (debuff !== undefined) {
        this.add_enemy_c_of_x(c, debuff);
      }
    }
    add_random_debuff(c) {
      // 用户确认：随机施加负面不包含冥；清除和统计负面仍包含冥。
      const pool = ["internal_injury", "decrease_atk", "weaken", "flaw", "entangle", "wound"];
      if (pool.length === 0) {
        return;
      }
      this.used_randomness = true;
      this.add_c_of_x(c, pool[Math.floor(this.random() * pool.length)]);
    }
    random_debuff_from_pool(pool) {
      this.used_randomness = true;
      return pool[Math.floor(this.random() * pool.length)];
    }
    convert_random_debuffs_to_increase_atk(n) {
      const converted = this.reduce_idx_random_debuff_by_c_n_times(0, 1, n);
      if (converted > 0) {
        this.increase_idx_x_by_c(0, "increase_atk", converted);
      }
    }
    do_dream_ultimate_world_formation(wood_id, fire_id, earth_id, metal_id, water_id, activate_next) {
      const me = this.players[0];
      const next_idx = this.get_next_idx(me.currently_playing_card_idx);
      const next_id = me.cards[next_idx];
      const card = swogi[next_id];
      if (activate_next) {
        this.activate_element_of_card(next_id);
      }
      if (card.is_wood_spirit) {
        this.trigger_card_by_id(wood_id);
      }
      if (card.is_fire_spirit) {
        this.trigger_card_by_id(fire_id);
      }
      if (card.is_earth_spirit) {
        this.trigger_card_by_id(earth_id);
      }
      if (card.is_metal_spirit) {
        this.trigger_card_by_id(metal_id);
      }
      if (card.is_water_spirit) {
        this.trigger_card_by_id(water_id);
      }
    }
    do_dream_cloud_elixir() {
      const amt = this.players[0].dream_cloud_elixir_stacks;
      if (amt > 0) {
        if (this.players[1].def > 0) {
          this.increase_idx_x_by_c(0, "ignore_def", amt);
        } else {
          this.increase_idx_qi(0, amt);
        }
      }
    }
    do_dream_great_recover_elixir() {
      const me = this.players[0];
      const enemy = this.players[1];
      const amt = me.dream_great_recover_elixir_stacks;
      if (amt > 0) {
        if (me.max_hp < enemy.max_hp) {
          this.increase_idx_max_hp(0, amt);
        }
        if (me.hp < enemy.hp) {
          this.increase_idx_hp(0, amt);
        }
      }
    }
    do_dream_heavenly_marrow_agility(card_id) {
      const me = this.players[0];
      const card = swogi[card_id];
      if (card.is_spirit_seal_or_formation) {
        if (me.dream_heavenly_marrow_limited_stacks > 0) {
          this.increase_idx_x_by_c(0, "agility", 10);
          this.reduce_idx_x_by_c(0, "dream_heavenly_marrow_limited_stacks", 1);
        }
        if (me.dream_heavenly_marrow_unlimited_stacks > 0) {
          this.increase_idx_x_by_c(0, "agility", 10);
        }
      }
    }
    do_dream_unrestrained_sword_two() {
      const me = this.players[0];
      if (me.dream_unrestrained_sword_two_stacks <= 0) {
        return;
      }
      if (me.hp_gained_this_turn >= 3) {
        this.reduce_idx_hp(0, 3 * me.dream_unrestrained_sword_two_stacks, false);
        this.increase_idx_x_by_c(0, "unrestrained_sword_count", me.dream_unrestrained_sword_two_stacks);
      }
    }
    count_crash_fists_in_hand() {
      const me = this.players[0];
      let count = 0;
      for (let i = 0; i < me.hand_cards.length; i++) {
        if (is_crash_fist(me.hand_cards[i])) {
          count += 1;
        }
      }
      return count;
    }
    move_cursor_to_previous_card() {
      const me = this.players[0];
      me.card_play_direction *= -1;
      this.advance_next_card_index();
      me.card_play_direction *= -1;
      me.prevent_next_auto_advance = true;
    }
    do_dream_echo_formation_thing() {
        // 用户确认：按手牌实体随机选择；同名多张也各占一个候选。
        const me = this.players[0];
        const candidates = me.hand_cards.filter(id => swogi[id].is_consumption || swogi[id].is_continuous);
        if (candidates.length === 0) return;
        this.used_randomness ||= candidates.length > 1;
        const id = candidates[Math.floor(this.random() * candidates.length)];
        this.log(`梦·回响阵纹复制手牌：${format_card(id)}`);
        this.trigger_card(id, me.currently_triggering_card_idx);
    }
    trigger_replay_card_from_next_random_outcome() {
        const me = this.players[0];
        const source = me.currently_triggering_card_id;
        let candidates;
        if (source === 'D13025') {
            const previous = me.cards[(me.currently_triggering_card_idx + me.cards.length - 1) % me.cards.length];
            const elements = ['wood','fire','earth','metal','water'].filter(e => swogi[previous][`is_${e}_spirit`]);
            if (elements.length === 0) return;
            const level = Number(previous.slice(-1));
            candidates = stages.filter(s => s.layer !== '赛季' && s.realm === '化神' && s.stage === `等级 ${level}` &&
                /^135/.test(s.engine_id) && elements.some(e => swogi[s.engine_id]?.[`is_${e}_spirit`]));
        } else if (source === 'D24014' || source === 'D24015') {
            // 百家天梯收录了返虚。元婴以上的一级牌还包括裂虚界元枪等返虚牌。
            candidates = stages.filter(s => s.layer !== '赛季' && s.stage === '等级 1' &&
                ['元婴','化神','返虚'].includes(s.realm) && JSON.parse(s.tags).some(t => ['灵宠','法宝','秘术'].includes(t)) &&
                s.status !== '仅准备阶段');
        } else throw new Error(`未定义的随机复制来源：${source}`);
        if (candidates.length === 0) return;
        // 不因代码缺失缩小随机池，否则会悄悄改变概率。
        const missing = candidates.find(s => !swogi[s.engine_id]?.card_actions);
        if (missing) throw new Error(`随机候选缺少执行代码：${missing.name} ${missing.stage}`);
        this.used_randomness ||= candidates.length > 1;
        const target = candidates[Math.floor(this.random() * candidates.length)];
        this.log(`随机复制：${target.name} ${target.stage}`);
        this.trigger_card(target.engine_id, me.currently_triggering_card_idx);
    }
    downgrade_enemy_card_or_skip() {
        const idx = this.players[0].currently_triggering_card_idx;
        if (idx >= this.players[1].cards.length) return;
        if (!this.try_downgrade_card(1, idx)) this.players[1].skip_one_play[idx] = true;
    }
    batch_opening(kind) { runBatchOpening(this, kind); }
    trigger_card(card_id, idx, is_temporary_card = true) {
        if (this.players[0].ignored_slots?.[idx] && strategyCard(card_id).name==='神秘种子') return;
        if (this.players[0].trigger_depth >= 32) throw new Error('复制链超过32层，请检查卡牌间的循环引用');
        this.indent();
        const p0 = this.players[0];
        const me = p0;
        p0.trigger_depth += 1;
        const prev_triggering_idx = p0.currently_triggering_card_idx;
        const prev_triggering_id = p0.currently_triggering_card_id;
        const prev_is_temporary_card = p0.is_temporary_card;
        p0.is_temporary_card = is_temporary_card;
        const prev_thunder_smash = p0.strategy_counts.thunder_smash;
        const prev_bonus_atk_amt = p0.bonus_atk_amt;
        const prevStygianPerHit = p0.stygianPerHit;
        p0.stygianPerHit = false;
        p0.bonus_atk_amt = 0;
        const prev_bonus_rep_amt = p0.bonus_rep_amt;
        const prev_this_trigger_directly_attacked = p0.this_trigger_directly_attacked;
        let card = swogi[card_id];
        p0.currently_triggering_card_idx = idx;
        p0.currently_triggering_card_id = card_id;
        p0.bonus_rep_amt = 0;
        p0.damage_dealt_to_hp_by_this_card_atk = 0;
        p0.this_trigger_directly_attacked = false;
        const batchContext = beforeBatchCard(this, card_id, card);
        const diligentBefore = p0.m_diligent_sword_stacks;
        this.check_adjacent_effects_before_card(idx);
        beforeStrategyCard(this,card_id,idx);
        beforeHundred(this,card_id,idx);
        beforeSeasonCard(this,card_id,idx);
        this.do_cloud_sword_softheart_and_friends(card_id);
        if (this.is_sword(card_id) && p0.dream_spiritage_sword_sword_qi_stacks > 0) {
            this.increase_idx_x_by_c(0, 'sword_qi', p0.dream_spiritage_sword_sword_qi_stacks);
        }
        this.do_dream_cloud_sword_softheart_sword_formation_gives_cloud_sea(card_id);
        this.do_astral_divination_hexagram(card_id);
        this.do_sword_formation_guard(idx);
        this.do_regenerating_body(idx);
        this.do_crash_citta_dharma(card_id);
        this.do_pre_crash_fist(card_id);
        this.do_cycle_of_five_elements_and_friends(card_id);
        this.do_wood_spirit_formation(card_id);
        this.do_wood_spirit_forceage_formation(card_id);
        this.do_fire_spirit_formation(card_id);
        this.do_earth_spirit_formation(card_id);
        this.do_metal_spirit_formation(card_id);
        this.do_water_spirit_formation(card_id);
        this.do_alkaline_water_zongzi(card_id);
        this.do_resonance_store_qi(idx);
        this.do_resonance_inheritance_of_spirit_sword(card_id);
        this.do_herbs_flourish(card_id);
        if (p0.trigger_depth === 1 && p0.dream_exercise_fist_physique_stacks > 0) {
            const physique = p0.dream_exercise_fist_physique_stacks;
            p0.dream_exercise_fist_physique_stacks = 0;
            this.increase_idx_physique(0, physique);
        }
        this.do_flying_brush_chase();
        if (p0.consume_next_card_played_stacks > 0 && p0.trigger_depth === 1) {
            this.reduce_idx_x_by_c(0, "consume_next_card_played_stacks", 1);
            this.consumption();
        }
        this.just_do_the_card_and_nothing_else(card);
        strategyAfterEffect(this,card_id);
        this.do_dream_heavenly_marrow_agility(card_id);
        if (diligentBefore > 0 && this.is_sword(card_id)) {
            p0.m_diligent_sword_stacks--;
            this.chase();
        }
        if (p0.this_trigger_directly_attacked) p0.dream_exercise_fist_atk_physique_pct = 0;
        p0.dream_exercise_fist_physique_stacks += p0.later_dream_exercise_fist_physique_stacks;
        p0.later_dream_exercise_fist_physique_stacks = 0;
        p0.dream_exercise_fist_atk_physique_pct += p0.later_dream_exercise_fist_atk_physique_pct;
        p0.later_dream_exercise_fist_atk_physique_pct = 0;
        if (card.is_water_spirit) p0.has_used_water_spirit = true;
        //card_actions[card_id](this);
        //this.do_action(card.actions);
        p0.dream_qi_perfusion_guarantee_injured = 0;
        this.do_post_strike(card_id, idx);
        p0.bonus_atk_amt = 0;
        p0.stygianPerHit = false;
        // expire crash fist buffs - they don't apply to extra attacks
        this.do_post_crash_fist(card_id);


        // Extra attacks zone
        afterBatchCard(this, card_id, batchContext);
        // 双生刻纹再用一次一级体魄牌，同样触发猛攻之姿。内层借牌不重复结算。
        if (p0.replay1810 && p0.hundred_doubling && p0.trigger_depth === 2) this.do_stance_of_fierce_attack(card_id);
        if (p0.trigger_depth <= 1) {
            this.do_emptiness_sword_formation(card_id);
            this.do_cloud_sword_endless(card_id);
            this.do_endless_sword_formation();
            this.do_observe_body();
            this.do_beast_spirit_sword_formation(card_id);
            this.do_sword_qi(card_id);
            this.do_stance_of_fierce_attack(card_id);
            this.do_god_luck_approach(card_id);
            this.do_god_luck_avoid(card_id);
            this.do_hunter_hunting_hunter(card_id);
            if (me.spiritual_hunter_stacks > 0 && is_post_action(card_id)) {
                this.log("Attacking for " + me.spiritual_hunter_stacks + " from spiritual hunter.");
                this.atk(me.spiritual_hunter_stacks, true);
            }
            this.do_m_shifting_stars(card_id);
        }
        // More extra attack zone
        this.do_crash_fist_shocked(card_id);
        this.do_m_crash_fist_entangle(card_id);

        this.check_adjacent_effects_after_card(idx);
        if (p0.is_star_point[idx] && p0.cards.some(id => id === 'D12204' || id === 'D12205')) {
            this.add_enemy_c_of_x(1, 'internal_injury');
        }
        if (p0.dream_dotted_around_per_turn > 0 && p0.can_trigger_dream_dotted_around && !p0.is_star_point[idx]) {
            p0.can_trigger_dream_dotted_around = false;
            this.increase_idx_qi(0, p0.dream_dotted_around_per_turn);
            this.increase_idx_star_power(0, p0.dream_dotted_around_per_turn);
        }
        if (p0.dream_dotted_around_countdown > 0 && !p0.is_star_point[idx]) {
            p0.dream_dotted_around_countdown -= 1;
            this.increase_idx_qi(0, 1);
            this.increase_idx_star_power(0, 1);
        }
        this.do_cloud_sword_chain_count(card_id);
        this.do_unrestrained_sword_count(card_id);
        if (!card_id.startsWith('71404')) this.reduce_idx_x_by_c(0, 'm_light_sword_stacks', 1);
        if (card.is_wood_spirit || card.is_fire_spirit || card.is_earth_spirit || card.is_metal_spirit || card.is_water_spirit) p0.played_five_elements_count++;
        if (battleHpCost(p0,card_id) > 0) p0.hp_cost_card_count++;
        if (swogi[card_id].is_snake) {
            p0.snake_card_used += 1;
        }
        this.do_sweet_zongzi_count(card_id);
        if (is_post_action(card_id)) {
            p0.played_post_action_count += 1;
        }
        if (p0.chase_if_hp_gained > 0) {
            if (p0.hp_gained > 0) {
                this.chase();
            }
            p0.chase_if_hp_gained = 0;
        }
        afterStrategyCard(this,card_id,idx);
        afterHundred(this,card_id,idx);
        this.do_sword_intent_end_of_card();
        p0.total_amount_injured += p0.damage_dealt_to_hp_by_this_card_atk;
        p0.bonus_atk_amt = prev_bonus_atk_amt;
        p0.stygianPerHit = prevStygianPerHit;
        p0.bonus_rep_amt = prev_bonus_rep_amt;
        p0.this_trigger_directly_attacked = prev_this_trigger_directly_attacked;
        p0.currently_triggering_card_idx = prev_triggering_idx;
        p0.currently_triggering_card_id = prev_triggering_id;
        p0.is_temporary_card = prev_is_temporary_card;
        p0.strategy_counts.thunder_smash = prev_thunder_smash;
        p0.sword_intent_to_lose = 0;
        p0.sword_intent_to_regain = 0;
        finishBatchCard(this, batchContext);
        p0.trigger_depth -= 1;
        this.unindent();
    }
    process_this_card_chases() {
        const me = this.players[0];
        if (me.dream_craze_dance_tune_stacks > 0 && me.chases < me.max_chases) {
            me.dream_craze_dance_tune_stacks--;
            me.this_card_chases = Math.max(1, me.this_card_chases);
        }
        const prevent_anti_chase = me.hundred_owl || me.prevent_anti_chase > 0;
        if (me.prevent_anti_chase > 0) {
            me.prevent_anti_chase -= 1;
        }
        if (me.just_revived) {
            return;
        }
        // if we chased 1 or more times during this card, let's regard that as 1 chase for now...
        if (me.this_card_chases <= 0) {
            const agilityCost = hasStrategy(me,348) ? 9 : 10;
            if (me.agility >= agilityCost && me.chases < me.max_chases) {
                me.this_card_chases += 1;
                me.agility -= agilityCost;
                this.log("追击消耗身法 " + agilityCost + "，剩余 " + me.agility);
            }
        }
        if (me.this_card_chases > 0 && me.chases < me.max_chases) {
            if (me.dream_predicament_for_immortals_stacks > 0 && !prevent_anti_chase) return;
            let do_entangle = (me.entangle > 0
                && !prevent_anti_chase
            );
            if (do_entangle &&
                me.resonance_indomitable_will_stacks > 0 &&
                me.stance === STICK_STANCE
            ) {
                do_entangle = false;
                this.reduce_idx_hp(0, 15);
            }
            if (do_entangle) {
                this.reduce_idx_x_by_c(0, "entangle", 1);
                this.for_each_x_add_y("entangling_ancient_vine_stacks", "wound");
            } else {
                me.chases += 1;
                me.hundred_has_chased = true;
                if(me.free_normal_gain)me.carefree_tune_stacks+=me.free_normal_gain;
                if(hasHundred(me,7144))this.qi(1);
                if(hasHundred(me,31005))this.add_c_of_x(1,'ignore_def');
                if(hasHundred(me,31015))this.players[1].gain_extra_debuff++;
                if (hasStrategy(me,340)) this.increase_idx_hp(0,hasHundred(me,7112)?3:2);
                this.log("incremented chases to " + me.chases);
                if (me.surge_of_qi_stacks > 0 && me.stance === STICK_STANCE) {
                    this.increase_idx_qi(0, 1);
                    this.increase_idx_hp(0, 2);
                }
                if (me.gain_ignore_def_on_chase_stacks > 0) {
                    this.increase_idx_x_by_c(0, "ignore_def", 1);
                }
                if (me.gain_penetrate_on_chase_stacks > 0) {
                    this.increase_idx_penetrate(0, me.gain_penetrate_on_chase_stacks);
                }
                if (me.dream_fire_formation_stacks > 0) {
                    this.reduce_idx_hp(1, me.dream_fire_formation_stacks);
                    this.reduce_idx_max_hp(1, me.dream_fire_formation_stacks);
                    this.increase_idx_def(0, me.dream_fire_formation_stacks);
                }
            }
        }
    }
    play_card_inner(card_id, idx) {
        const me = this.players[0];
        const sinkingBefore = me.m_sinking_qi_stacks;
        // 一次后招机会对本次用牌整体生效，不在同牌的多次条件判断中提前耗尽。
        me.strategy_counts.forced_post_current=!!me.strategy_counts.forced_post_available && /后招/.test(strategyCard(card_id).effect);
        if (me.strategy_counts.forced_post_current) me.strategy_counts.forced_post_available=false;
        me.this_card_attacked = false;
        me.this_card_directly_attacked = false;
        this.do_swift_burning_seal(card_id, idx);
        this.do_cosmos_seal(card_id);
        // 只有真实使用入口传false；复制、重触和随机效果默认是临时牌。
        this.trigger_card(card_id, idx, false);
        this.do_elemental_spirit_stuff(card_id);
        this.do_ultimate_overcome_formation(idx);
        this.do_record_musician_card_played_for_chord_in_tune(card_id);
        if (sinkingBefore > 0) {
            this.reduce_idx_x_by_c(0, "m_sinking_qi_stacks", 1);
        }
        me.can_post_action[idx] = true;
        me.strategy_counts.forced_post_current=false;
    }
    play_card(card_id, idx) {
        const me = this.players[0];
        card_id = prepareHundredUse(this, card_id, idx);
        me.this_card_chases = 0;
        me.currently_playing_card_idx = idx;
        me.dream_crash_footwork_fake_crash_fist = 0;
        let plays = 1;
        if (me.batch.thunder_twice > 0 && swogi[card_id].is_thunder) {
            plays++;
            me.batch.thunder_twice--;
        }
        if (me.unrestrained_sword_twin_dragons_stacks > 0) {
            if (this.is_unrestrained_sword(card_id)) {
                plays += 1;
                this.reduce_idx_x_by_c(0, "unrestrained_sword_twin_dragons_stacks", 1);
            }
        }
        if (me.strike_twice_stacks > 0) {
            plays += 1;
            this.reduce_idx_x_by_c(0, "strike_twice_stacks", 1);
        }
        if (me.crash_fist_double_stacks > 0) {
            let is_crash_fist_for_double = this.is_crash_fist(card_id);
            if (!is_crash_fist_for_double) {
                const prev_card = me.cards[this.get_prev_idx(idx)];
                const next_card = me.cards[this.get_next_idx(idx)];
                // L1-L5: card after D1412 counts as crash fist
                if (prev_card === "D14121" || prev_card === "D14122" || prev_card === "D14123" ||
                    prev_card === "D14124" || prev_card === "D14125") {
                    is_crash_fist_for_double = true;
                }
                // L4-L5: card before D1412 also counts as crash fist
                if (next_card === "D14124" || next_card === "D14125") {
                    is_crash_fist_for_double = true;
                }
            }
            if (is_crash_fist_for_double) {
                plays += 1;
                if (!swogi[card_id].is_crash_fist_continue)
                {
                    this.reduce_idx_x_by_c(0, "crash_fist_double_stacks", 1);
                }
            }
        }
        if (me.m_fire_spirit_flame_eater_stacks > 0) {
            const card = swogi[card_id];
            if (card.is_fire_spirit || card.is_earth_spirit) {
                plays += 1;
                this.reduce_idx_x_by_c(0, "m_fire_spirit_flame_eater_stacks", 1);
            }
        }
        for (let i=0; i<plays; i++) {
            this.play_card_inner(card_id, idx);
            me.played_card_count += 1;
            if (this.is_sword_formation(card_id)) {
                me.played_sword_formation_count += 1;
            }
            if (this.is_sword(card_id)) {
                me.played_sword_count += 1;
            }
        }
        me.currently_playing_card_idx = undefined;
    }
    get_next_idx(idx) {
        const me = this.players[0];
        const len = me.cards.length;
        const incr = me.card_play_direction;
        idx = (idx + len + incr) % len;
        return idx;
    }
    get_prev_idx(idx) {
        const me = this.players[0];
        const len = me.cards.length;
        const incr = me.card_play_direction;
        idx = (idx + len - incr) % len;
        return idx;
    }
    get_next_playable_idx(idx) {
        const me = this.players[0];
        const len = me.cards.length;
        const incr = me.card_play_direction;
        for (let i=0; i<len; i++) {
            idx = (idx + len + incr) % len;
            if (me.can_play[idx]) {
                return idx;
            }
        }
    }
    advance_next_card_index() {
        const me = this.players[0];
        me.next_card_index = this.get_next_playable_idx(me.next_card_index);
    }
    can_play_a_card() {
        const me = this.players[0];
        return me.next_card_index < me.cards.length && me.can_play[me.next_card_index];
    }
    gain_qi_to_afford_card(gather_qi) {
        if (gather_qi !== undefined) {
            this.increase_idx_qi(0, gather_qi);
        }
        if (this.players[0].rest_and_outwit_stacks > 0) {
            this.increase_idx_qi(0, 3);
            this.add_c_of_x(3, "hexagram");
        } else
        {
            this.increase_idx_qi(0, 1);
        }
    }
    do_spirit_gather_citta_dharma() {
        if (this.players[0].spirit_gather_citta_dharma_stacks > 0) {
            const me = this.players[0];
            let qi_gain = Math.floor(me.spirit_gather_citta_dharma_stacks / 2);
            if (me.spirit_gather_citta_dharma_stacks % 2 === 1) {
                const odd_gives_qi = me.spirit_gather_citta_dharma_odd_gives_qi;
                if (odd_gives_qi) {
                    qi_gain += 1;
                }
                me.spirit_gather_citta_dharma_odd_gives_qi = !odd_gives_qi;
            }
            this.increase_idx_qi(0, qi_gain);
            this.log("gained " + qi_gain + " qi from spirit_gather_citta_dharma_stacks");
        }
    }
    do_qi_gathering_merpeople_pearl() {
        if (this.players[0].qi_gathering_merpeople_pearl_stacks > 0) {
            this.increase_idx_qi(0, this.players[0].qi_gathering_merpeople_pearl_stacks);
        }
    }
    do_apex_sword_citta_dharma() {
        if (this.players[0].apex_sword_citta_dharma_stacks > 0) {
            this.add_c_of_x(this.players[0].apex_sword_citta_dharma_stacks, "sword_intent");
        }
    }
    do_def_decay() {
        // def lost is is def*def_decay / 100, rounded up
        const me = this.players[0];
        let def_decay = 50;
        if (me.black_earth_turtle_stacks > 0) {
            def_decay = 20;
        }
        if (me.moon_water_sword_formation_stacks > 0) {
            def_decay = 0;
            this.reduce_idx_x_by_c(0, "moon_water_sword_formation_stacks", 1);
        }
        const def_before_decay = me.def;
        this.for_each_x_reduce_c_pct_y("def", def_decay, "def");
        const def_lost = def_before_decay - me.def;
        if (def_lost > 0 && this.has_dream_bearing_load_in_deck()) {
            this.heal(def_lost);
        }
        if (me.black_earth_turtle_stacks > 0) {
            this.for_each_x_add_y("black_earth_turtle_stacks", "def");
        }
    }
    do_next_turn_def() {
        const amt = this.players[0].next_turn_def;
        if (amt > 0) {
            this.reduce_idx_x_by_c(0, "next_turn_def", amt);
            this.increase_idx_def(0, amt);
        }
    }
    do_dream_cloud_sword_softheart_gain_def() {
        const amt = this.players[0].dream_cloud_sword_softheart_gain_def;
        if (amt > 0) {
            this.increase_idx_def(0, amt);
        }
    }
    do_regen() {
        const me = this.players[0];
        if (me.regen > 0) {
            this.heal(me.regen * (this.players.some(p=>hasStrategy(p,164)) ? 2 : 1));
        }
    }
    do_regen_tune() {
        const me = this.players[0];
        if (me.regen_tune_stacks > 0) {
            this.increase_idx_max_hp(0, me.regen_tune_stacks);
            this.heal(me.regen_tune_stacks);
        }
    }
    do_xuanming_regen_tune() {
        const me = this.players[0];
        if (me.xuanming_regen_tune_heal_stacks > 0) {
            this.increase_idx_max_hp(0, me.xuanming_regen_tune_heal_stacks);
            this.heal(me.xuanming_regen_tune_heal_stacks);
        }
        if (me.xuanming_regen_tune_hurt_stacks > 0) {
            this.reduce_idx_hp(0, me.xuanming_regen_tune_hurt_stacks);
        }
    }
    do_thunderbolt_tune() {
        const amt = this.players[0].thunderbolt_tune_stacks;
        if (amt > 0) {
            if (this.if_c_pct(10)) {
                this.deal_damage(amt);
            }
        }
    }
    do_resonance_sword_formation_guard() {
        const me = this.players[0];
        if (me.resonance_sword_formation_guard_stacks > 0 &&
            me.def > 0) {
            this.increase_idx_def(0, 3);
        }
    }
    do_internal_injury(idx, is_start_of_turn) {
        const me = this.players[idx];
        let amt = me.internal_injury;
        if (is_start_of_turn && this.players.some(p=>hasStrategy(p,164))) amt *= 2;
        if (amt > 0) {
            if (is_start_of_turn &&
                me.resonance_indomitable_will_stacks > 0 &&
                me.stance === FIST_STANCE
            ) {
                amt = Math.floor(amt * 0.5);
            }
            if (is_start_of_turn && me.m_endless_entanglement_stacks > 0) {
                for (let i = 0; i < me.m_endless_entanglement_stacks; i++) {
                    this.reduce_idx_hp(idx, amt);
                }
                me.m_endless_entanglement_stacks = 0;
            }
            this.reduce_idx_hp(idx, amt);
        }
    }
    do_ultimate_hexagram_base() {
        const amt = this.players[0].ultimate_hexagram_base_stacks;
        if (amt > 0) {
            this.add_c_of_x(amt, "hexagram");
        }
    }
    do_ultimate_polaris_hexagram_base() {
        const amt = this.players[0].ultimate_polaris_hexagram_base_stacks;
        if (amt > 0) {
            this.add_c_of_x(amt, "hexagram");
            this.add_c_of_x(amt, "star_power");
        }
    }
    do_water_spirit_spring_rain() {
        const amt = this.players[0].water_spirit_spring_rain_stacks;
        if (amt > 0) {
            this.add_c_of_x(amt, "force_of_water");
        }
    }
    do_wood_spirit_all_things_grow() {
        const amt = this.players[0].wood_spirit_all_things_grow_stacks;
        if (amt > 0) {
            this.add_c_of_x(amt, "increase_atk");
        }
    }
    do_nuwa_stone() {
        const amt = this.players[0].nuwa_stone_stacks;
        if (amt > 0) {
            this.reduce_c_of_x(1, "nuwa_stone_stacks");
            this.heal(this.players[0].hp);
        }
    }
    do_resonance_rejuvenation() {
        const me = this.players[0];
        if (me.resonance_rejuvenation_stacks === 0) {
            return;
        }
        if (me.hp < 0.5 * me.max_hp) {
            this.increase_idx_hp(0, Math.floor(me.max_hp * 0.25));
            this.reduce_idx_x_by_c(0, "resonance_rejuvenation_stacks", 1);
        }
    }
    do_illusion_tune() {
        const amt = this.players[0].illusion_tune_stacks;
        if (amt > 0) {
            this.reduce_my_hp(amt);
            this.increase_idx_def(0, amt);
        }
    }
    do_heartbroken_tune() {
        const amt = this.players[0].heartbroken_tune_stacks;
        if (amt > 0) {
            this.add_c_of_x(amt, "internal_injury");
        }
    }
    do_meditation_of_xuan() {
        if (this.players[0].meditation_of_xuan_stacks === 0) {
            return;
        }
        this.for_each_x_add_y("meditation_of_xuan_stacks", "internal_injury");
        this.for_each_x_add_y("meditation_of_xuan_stacks", "regen");
    }
    do_unrestrained_sword_zero() {
        const me = this.players[0];
        if (me.unrestrained_sword_zero_stacks > 0) {
            const card_id = me.currently_triggering_card_id;
            if (this.is_unrestrained_sword(card_id)) {
                const healing_amt = Math.floor(me.damage_dealt_to_hp_by_atk * me.unrestrained_sword_zero_stacks / 100);
                this.heal(healing_amt);
            }
        }
    }
    do_crystallized_merpeople_pearl() {
        const me = this.players[0];
        if (me.crystallized_merpeople_pearl_stacks > 0) {
            const def_amt = Math.floor(me.damage_dealt_to_hp_by_atk * me.crystallized_merpeople_pearl_stacks / 100);
            this.increase_idx_def(0, def_amt);
        }
    }
    do_dark_star_bat() {
        if (this.players[0].dark_star_bat_stacks > 0) {
            if (this.players[0].damage_dealt_to_hp_by_atk > 0 && this.players[0].damage_dealt_to_hp_by_atk <= this.players[0].dark_star_bat_stacks) {
                this.log("dark star bat triggers!!");
                this.heal(this.players[0].damage_dealt_to_hp_by_atk);
            }
        }
    }
    do_water_spirit_spring() {
        if (this.players[0].water_spirit_spring_stacks > 0) {
            this.for_each_x_add_c_pct_y("damage_dealt_to_hp_by_atk", 20, "force_of_water");
            this.players[0].water_spirit_spring_stacks -= 1;
        }
    }
    do_fat_immortal_raccoon() {
        if (this.players[0].fat_immortal_raccoon_stacks > 0) {
            this.heal(this.players[0].fat_immortal_raccoon_stacks);
        }
    }
    do_break_sky_eagle() {
        if (this.players[0].break_sky_eagle_stacks > 0) {
            this.deal_damage(this.players[0].break_sky_eagle_stacks);
        }
    }
    do_scarlet_eye_the_sky_consumer() {
        if (this.players[0].scarlet_eye_the_sky_consumer_stacks > 0) {
            this.reduce_enemy_hp(this.players[0].scarlet_eye_the_sky_consumer_stacks);
            this.heal(this.players[0].scarlet_eye_the_sky_consumer_stacks);
        }
    }
    do_three_tailed_cat() {
        if (this.players[0].three_tailed_cat_stacks > 0) {
            this.for_each_x_add_y("three_tailed_cat_stacks", "hexproof");
        }
    }
    do_lonely_night_wolf() {
        if (this.players[0].lonely_night_wolf_stacks > 0) {
            if (this.players[0].hp < this.players[0].max_hp * .5) {
                return this.players[0].lonely_night_wolf_stacks;
            }
        }
        return 0;
    }
    do_nothing_is_appropriate() {
        if (this.players[0].nothing_is_appropriate_stacks > 0) {
            this.reduce_idx_x_by_c(0, "nothing_is_appropriate_stacks", 1);
            return -6;
        }
        return 0;
    }
    do_indomitable_will() {
        let ret = 0;
        let me = this.players[0];
        let enemy = this.players[1];
        if (me.indomitable_will_stacks > 0 && me.stance === STICK_STANCE) {
            ret += 1;
        }
        if (enemy.indomitable_will_stacks > 0 && enemy.stance === FIST_STANCE) {
            ret -= 1;
        }
        return ret;
    }
    do_exercise_bones() {
        if (this.players[0].exercise_bones_stacks > 0) {
            this.add_c_of_x(1, "physique");
            this.reduce_c_of_x(1, "exercise_bones_stacks");
            return 3;
        }
        return 0;
    }
    do_star_sky_forge_bone() {
        const amt = this.players[0].star_sky_forge_bone_stacks;
        if (amt > 0) {
            this.reduce_c_of_x(amt, "star_sky_forge_bone_stacks");
        }
        return amt;
    }
    do_flying_brush_chase() {
        if (this.players[0].flying_brush_stacks > 0) {
            this.chase();
            this.reduce_idx_x_by_c(0, "flying_brush_stacks", 1);
        }
    }
    do_heavenly_marrow_dance_tune_chase() {
        const me = this.players[0];
        if (me.heavenly_marrow_dance_tune_stacks > 0) {
            this.chase();
        }
    }
    do_shadow_owl_rabbit_chase() {
        const me = this.players[0];
        if (me.shadow_owl_rabbit_stacks > 0) {
            this.chase();
        }
    }
    do_shadow_owl_rabbit_lose_hp(action_idx) {
        if (this.players[0].shadow_owl_rabbit_stacks > 0 && action_idx > 0) {
            this.reduce_my_hp(this.players[0].shadow_owl_rabbit_stacks);
        }
    }
    do_five_elements_heavenly_marrow_rhythm_chase() {
        const me = this.players[0];
        if (me.five_elements_heavenly_marrow_rhythm_stacks > 0) {
            if (me.this_card_chases === 0 && me.chases < me.max_chases && !me.this_card_attacked) {
                const id = me.last_card_id;
                const card = swogi[id];
                if (card.is_wood_spirit || card.is_fire_spirit || card.is_earth_spirit || card.is_metal_spirit || card.is_water_spirit) {
                    //this.log(JSON.stringify(card));
                    this.chase();
                    this.reduce_idx_x_by_c(0, "five_elements_heavenly_marrow_rhythm_stacks", 1);
                }
            }
        }
    }
    do_heavenly_marrow_gourd_chase() {
        const me = this.players[0];
        if (me.heavenly_marrow_gourd_stacks > 0) {
            if (me.this_card_chases === 0 && me.chases < me.max_chases) {
                const id = me.last_card_id;
                const card = swogi[id];
                let played_activated_element = false;
                played_activated_element ||= card.is_wood_spirit && me.activate_wood_spirit_stacks > 0;
                played_activated_element ||= card.is_fire_spirit && me.activate_fire_spirit_stacks > 0;
                played_activated_element ||= card.is_earth_spirit && me.activate_earth_spirit_stacks > 0;
                played_activated_element ||= card.is_metal_spirit && me.activate_metal_spirit_stacks > 0;
                played_activated_element ||= card.is_water_spirit && me.activate_water_spirit_stacks > 0;
                if (played_activated_element) {
                    this.chase();
                    this.reduce_idx_x_by_c(0, "heavenly_marrow_gourd_stacks", 1);
                }
            }
        }
    }
    do_wild_crossing_seal_chase() {
        const player = this.players[0];
        if (player.wild_crossing_seal_stacks > 0) {
            if (player.this_card_chases === 0 && player.chases < player.max_chases) {
                this.chase();
                this.reduce_idx_x_by_c(0, "wild_crossing_seal_stacks", 1);
            }
        }
    }
    do_octgates_lock_formation(action_idx) {
        if (this.players[0].octgates_lock_formation_stacks > 0 && action_idx > 0) {
            this.deal_damage_inner(8, false, 1);
            this.reduce_idx_x_by_c(0, "octgates_lock_formation_stacks", 1);
        }
    }
    do_devouring_ancient_vine(action_idx) {
        if (this.players[0].devouring_ancient_vine_stacks > 0 && action_idx > 0) {
            this.reduce_idx_hp(0, this.players[0].devouring_ancient_vine_stacks);
            this.increase_idx_hp(1, this.players[0].devouring_ancient_vine_stacks);
        }
    }
    do_void_the_spirit_consumer() {
        let amt = this.players[0].void_the_spirit_consumer_stacks;
        if (amt === 0) {
            return;
        }
        amt = Math.min(amt, this.players[1].qi);
        if (amt === 0) {
            return;
        }
        this.reduce_idx_x_by_c(1, "qi", amt);
        this.increase_idx_qi(0, amt);
    }
    do_finishing_touch(card_idx) {
        if (this.players[0].finishing_touch_stacks > 0) {
            if (this.try_upgrade_card(0, card_idx)) {
                this.reduce_idx_x_by_c(0, "finishing_touch_stacks", 1);
            }
        }
    }
    do_kongtong_seal(card_idx) {
        if (this.players[0].kongtong_seal_stacks > 0) {
            if (this.try_upgrade_card(0, card_idx)) {
                this.reduce_idx_x_by_c(0, "kongtong_seal_stacks", 1);
            }
        }
    }
    do_spirit_fusion_pot(card_idx) {
        if (this.players[0].spirit_fusion_pot_stacks > 0) {
            this.reduce_idx_x_by_c(0, "spirit_fusion_pot_stacks", 1);
            if (!this.try_downgrade_card(0, card_idx)) {
                this.add_enemy_c_of_x(9, "max_hp");
                this.add_enemy_c_of_x(9, "hp");
                this.reduce_c_of_x(9, "hp");
                this.reduce_c_of_x(9, "max_hp");
            }
        }
    }
    do_mutual_growth(card_idx) {
        if (this.players[0].mutual_growth_stacks === 0) {
            return;
        }
        const existing_id = this.players[0].cards[card_idx];
        if (!this.cards_have_generating_interaction(this.players[0].last_card_id, existing_id)) {
            return;
        }
        if (this.try_upgrade_card(0, card_idx)) {
            this.reduce_idx_x_by_c(0, "mutual_growth_stacks", 1);
        }
    }
    do_nether_void_canine(card_idx) {
        if (this.players[0].nether_void_canine_stacks > 0) {
            const exising_id = this.players[0].cards[card_idx];
            const existing_upgrade_level = exising_id.startsWith("D") ? "1" : exising_id.substring(exising_id.length-1);
            const new_id = "601011";
            this.log("Nether Void Canine is replacing " + format_card(exising_id) + " with " + format_card(new_id));
            this.players[0].cards[card_idx] = new_id;
            this.reduce_idx_x_by_c(0, "nether_void_canine_stacks", 1);
        }
    }
    do_sword_in_sheathed() {
        if (hasStrategy(this.players[0],84) && !this.players[0].this_turn_attacked) {
            this.add_c_of_x(1, "sword_intent");
        }
        if (this.players[0].sword_in_sheathed_stacks > 0) {
            if (!this.players[0].this_turn_attacked) {
                for (let i=0; i<this.players[0].sword_in_sheathed_stacks; i++) {
                    this.add_c_of_x(3, "def");
                }
            }
        }
    }
    do_anthomania_formation() {
        if (this.players[0].anthomania_formation_stacks > 0) {
            this.increase_idx_debuff(1, "decrease_atk", 1);
            const amt = this.players[1].decrease_atk;
            this.reduce_idx_hp(1, amt);
            this.increase_idx_hp(0, amt);
            this.reduce_idx_x_by_c(0, "anthomania_formation_stacks", 1);
        }
    }
    do_motionless_tutelary_formation(action_idx) {
        if (this.players[0].motionless_tutelary_formation_stacks > 0) {
            this.increase_idx_def(0, 7);
            if (action_idx === 1 || action_idx === 9999) {
                this.increase_idx_max_hp(0, 7);
                this.heal(7);
            }
            this.reduce_idx_x_by_c(0, "motionless_tutelary_formation_stacks", 1);
        }
    }
    do_scutturtle_formation() {
        if (this.players[0].scutturtle_formation_stacks > 0) {
            this.increase_idx_def(0, 3);
            this.reduce_idx_x_by_c(0, "scutturtle_formation_stacks", 1);
        }
    }
    do_thunderphilia_formation() {
        if (this.players[0].thunderphilia_formation_stacks > 0) {
            this.deal_damage(4);
            this.reduce_idx_x_by_c(0, "thunderphilia_formation_stacks", 1);
        }
    }
    do_hard_bamboo() {
        if (this.players[0].hard_bamboo_stacks > 0) {
            const dmg_per_stack = Math.floor(this.players[0].def / 4);
            const dmg = dmg_per_stack * this.players[0].hard_bamboo_stacks;
            // 零段不送入后续最低伤害结算。
            if (!this.players[0].replay1810 || dmg > 0) this.deal_damage(dmg);
        }
    }
    do_force_of_water() {
        const me = this.players[0];
        const trigger = () => {
            if (!hasStrategy(me,137)) return this.deal_damage(me.force_of_water);
            // 水刃属于卡外攻击，不继承上一张牌的星位、牌文加攻或剑意结算残留。
            const saved = Object.fromEntries(['currently_triggering_card_id','currently_triggering_card_idx',
                'currently_playing_card_idx','bonus_atk_amt','sword_intent_to_lose','sword_intent_to_regain',
                'water_blade_attack'].map(key=>[key,me[key]]));
            Object.assign(me,{currently_triggering_card_id:'601011',currently_triggering_card_idx:-1,
                currently_playing_card_idx:-1,bonus_atk_amt:0,sword_intent_to_lose:0,sword_intent_to_regain:0,
                water_blade_attack:true});
            try {this.atk(me.force_of_water,true);this.do_sword_intent_end_of_card();}
            finally {Object.assign(me,saved);}
        };
        if (me.force_of_water > 0) {
            trigger();
        }
        if (me.m_water_spirit_billows_stacks > 0) {
            this.reduce_idx_x_by_c(0, "m_water_spirit_billows_stacks", 1);
            if (me.force_of_water > 0) {
                trigger();
            }
        }
    }
    do_toxin_immunity() {
        const cap = this.players[0].toxin_immunity_stacks;
        if (cap === 0) {
            return;
        }
        const count = this.get_debuff_count(0);
        const amt = Math.min(count, cap);
        this.heal(amt);
    }
    do_fire_flame_blade() {
        for (let i=0; i<this.players[0].fire_flame_blade_stacks; i++) {
            this.reduce_enemy_c_of_x(1, "max_hp");
        }
    }
    do_drift_ice_blade() {
        for (let i = 0; i<this.players[0].drift_ice_blade_stacks; i++) {
            let amt = 1;
            if (this.players[0].def === 0) {
                amt *= 2;
            }
            this.increase_idx_def(0, amt);
        }
    }
    do_heavenly_spirit_forceage_formation() {
        if (this.players[0].heavenly_spirit_forceage_formation_stacks > 0) {
            this.reduce_idx_x_by_c(0, "heavenly_spirit_forceage_formation_stacks", 1);
            this.add_c_of_x(1, "increase_atk");
        }
    }
    do_cacopoisonous_formation() {
        if (this.players[0].cacopoisonous_formation_stacks > 0) {
            this.reduce_idx_x_by_c(0, "cacopoisonous_formation_stacks", 1);
            this.add_enemy_c_of_x(1, "internal_injury");
        }
    }
    do_spiritage_formation() {
        if (this.players[0].spiritage_formation_stacks > 0) {
            this.reduce_idx_x_by_c(0, "spiritage_formation_stacks", 1);
            this.add_c_of_x(2, "qi");
        }
    }
    do_force_spiritage_formation() {
        if (this.players[0].force_spiritage_formation_stacks > 0) {
            this.reduce_idx_x_by_c(0, "force_spiritage_formation_stacks", 1);
            this.add_c_of_x(2, "qi");
            this.add_c_of_x(2, "force");
        }
    }
    do_skip_next_card() {
        const me = this.players[0];
        if (me.skip_to_previous_card_stacks > 0) {
            me.card_play_direction *= -1;
            while (me.skip_to_previous_card_stacks > 0) {
                me.skip_to_previous_card_stacks -= 1;
                this.advance_next_card_index();
            }
            me.card_play_direction *= -1;
        }
        while (me.skip_next_card_stacks > 0) {
            me.skip_next_card_stacks -= 1;
            this.advance_next_card_index();
        }
        const jump_amt = me.astral_move_jump_stacks;
        if (jump_amt > 0) {
            this.reduce_idx_x_by_c(0, "astral_move_jump_stacks", jump_amt);
            let idx_to_which_to_skip = me.next_card_index;
            let found = false;
            for (let i=0; i < jump_amt; i++) {
                const card_id = me.cards[idx_to_which_to_skip];
                if (is_astral_move(card_id)) {
                    found = true;
                    break;
                }
                idx_to_which_to_skip = this.get_next_playable_idx(idx_to_which_to_skip);
            }
            if (found) {
                while (me.next_card_index !== idx_to_which_to_skip) {
                    this.do_opening(me.next_card_index);
                    this.advance_next_card_index();
                }
            }
        };
        while (me.fate_reincarnates_stacks > 0 &&
                (me.next_card_index === 3 || me.next_card_index === 4)) {
            this.reduce_idx_x_by_c(0, "fate_reincarnates_stacks", 1);
            this.do_opening(me.next_card_index);
            this.advance_next_card_index();
        }
        if (hasStrategy(me,398) && me.next_card_index===4) {
            if (strategyCard(me.cards[4]).name.startsWith('星弈')) {
                if(hasHundred(me,7116)){this.increase_idx_qi(0,1);this.increase_idx_max_hp(0,6);}
                this.increase_idx_hp(0,hasHundred(me,7116)?6:5);
            }
            this.advance_next_card_index();
        }
        if (hasHundred(me,5010)) {
            let skipped=0;
            while (me.next_card_index>=5 && !strategyCard(me.cards[me.next_card_index]).name.startsWith('普通攻击') && skipped++<me.cards.length) {
                this.advance_next_card_index();
            }
        }
    }
    sim_turn() {
        const me = this.players[0];
        const enemy = this.players[1];
        if(me.dragon_extra_chase){me.max_chases--;me.dragon_extra_chase=false;}
        me.hundred_turn=(me.hundred_turn||0)+1;
        // 见招拆招将持续期延长一回合，同回合重复使用不叠加时长。
        me.counter_move_stacks=me.extended_counter?1:0;
        me.extended_counter=false;
        strategyTurnStart(this);
        hundredTurn(this);
        me.hp_gained_this_turn = 0;
        me.dream_thunder_hexagram_rhythm_triggered = 0;
        enemy.dream_thunder_hexagram_rhythm_triggered = 0;
        me.chases = 0;
        me.this_turn_attacked = false;
        me.elusive_footwork_triggered = false;
        me.dream_elusive_footwork_trigger_count = 0;
        me.styx_night_footwork_triggered = false;
        enemy.styx_night_footwork_triggered = false;
        me.surge_of_qi_gain_agility_triggered = false;
        me.spirit_hexagram_evolves_triggered = false;
        me.triggered_beast_spirit_sword_formation = false;
        me.can_trigger_resonance_cat_paw = true;
        me.can_trigger_dream_dotted_around = true;
        this.do_resonance_rejuvenation();
        this.reduce_idx_x_by_c(0, "everything_goes_way_stacks", 1);
        this.reduce_idx_x_by_c(0, "god_opportunity_conform_stacks", 1);
        this.reduce_idx_x_by_c(0, "god_opportunity_reversal_stacks", 1);
        this.reduce_idx_x_by_c(0, "metal_spirit_iron_bone_stacks", 1);
        this.reduce_idx_x_by_c(0, "water_spirit_dive_stacks", 1);
        this.reduce_idx_x_by_c(0, "dream_repel_citta_dharma_stacks", 1);
        me.xuanming_recurring_hp = me.next_xuanming_recurring_hp;
        me.next_xuanming_recurring_hp = me.hp;
        if (me.dream_earth_spirit_steep_stacks > 0) {
            me.dream_earth_spirit_steep_stacks -= 1;
        }
        this.do_def_decay();
        if (hasHundred(me,3012)) this.def(me.round_number>=13?4:2);
        this.do_illusion_tune();
        this.do_heartbroken_tune();
        this.do_meditation_of_xuan();
        this.do_cacopoisonous_formation();
        this.do_break_sky_eagle();
        this.do_scarlet_eye_the_sky_consumer();
        this.do_next_turn_def();
        this.do_spirit_gather_citta_dharma();
        this.do_spiritage_formation();
        this.do_force_spiritage_formation();
        this.do_qi_gathering_merpeople_pearl();
        this.do_dream_cloud_elixir();
        this.do_apex_sword_citta_dharma();
        this.do_heavenly_spirit_forceage_formation();
        this.do_fat_immortal_raccoon();
        this.do_regen();
        this.do_nuwa_stone();
        this.do_dream_great_recover_elixir();
        this.do_ultimate_hexagram_base();
        this.do_ultimate_polaris_hexagram_base();
        this.do_water_spirit_spring_rain();
        let dream_billows_extra_fow = 0;
        let dream_billows_extra_qi = 0;
        if (me.dream_water_spirit_billows_double > 0) {
            dream_billows_extra_fow = me.force_of_water * me.dream_water_spirit_billows_double;
            dream_billows_extra_qi = me.qi * me.dream_water_spirit_billows_double;
            me.force_of_water += dream_billows_extra_fow;
            me.qi += dream_billows_extra_qi;
            me.dream_water_spirit_billows_double = 0;
        }
        this.do_dream_cloud_sword_softheart_gain_def();
        this.do_wood_spirit_all_things_grow();
        this.do_internal_injury(0, true);
        this.do_void_the_spirit_consumer();
        if (this.check_for_death()) {
            return;
        }
        let action_idx = 0;
        let can_act = true;
        if (me.cannot_act_stacks > 0) {
            this.reduce_idx_x_by_c(0, "cannot_act_stacks", 1);
            can_act = false;
        }
        while (action_idx <= me.chases && action_idx <= me.max_chases && can_act) {
            if (action_idx>=256) throw Error('单回合行动超过256次，疑似无限追击循环');
            me.just_revived = false;
            this.do_shadow_owl_rabbit_lose_hp(action_idx);
            this.do_octgates_lock_formation(action_idx);
            this.do_devouring_ancient_vine(action_idx);
            if (this.check_for_death()) {
                return;
            }
            if (action_idx > 0) {
                this.log("chase!!");
            }
            action_idx += 1;
            if (!this.can_play_a_card()) {
                if (me.ignored_slots?.every(Boolean)) {
                    // 只有托管的单人承伤测试会给空木桩安装逐段攻击。
                    if (this.practiceAttack) this.practiceAttack(me);
                    break;
                }
                this.log("can't play any card :( converting slot 0 to normal");
                me.can_play[0] = true;
                me.next_card_index = 0;
                me.cards[0] = "601011";
            }
            this.do_skip_next_card();
            // 跳牌后重新检查新槽位；瞬影只支付实际轮到的耗血牌，不消耗行动。
            while (true) {
                if (me.skip_one_play[me.next_card_index]) {
                    me.skip_one_play[me.next_card_index] = false;
                    this.advance_next_card_index();
                    this.do_skip_next_card();
                    continue;
                }
                if (me.next_card_index === me.cards.length - 1 &&
                    swogi[me.cards[me.next_card_index]].name === 'Five Elements Spiritual Field') {
                    this.advance_next_card_index();
                    this.do_skip_next_card();
                    continue;
                }
                const skipped = swogi[me.cards[me.next_card_index]];
                if (me.batch.skip_hp <= 0) break;
                let cost = battleHpCost(me,me.cards[me.next_card_index]) ?? 0;
                if (me.cards[me.next_card_index].startsWith('14105')) cost = Math.max(0, cost - Math.floor(me.physique / 2));
                if (cost === 0) break;
                me.batch.skip_hp--;
                if (me.cracking_fist_stacks > 0) this.reduce_idx_max_hp(0, cost);
                else this.reduce_idx_hp(0, cost, true);
                this.deal_damage(cost * 2);
                this.log(`瞬影击跳过 ${skipped.name}，支付${cost}生命费用`);
                if (this.check_for_death()) return;
                this.advance_next_card_index();
                this.do_skip_next_card();
            }
            prepareHundredCard(this,me.next_card_index);
            let card_id = me.cards[me.next_card_index];
            let card = swogi[card_id];
            let qi_cost = me.dragon_ascent?.has(86)&&card_id.startsWith('61502')?0:card.qi_cost;
            if(card_id.startsWith('N473_')&&[this.get_prev_idx(me.next_card_index),this.get_next_idx(me.next_card_index)]
              .some(i=>strategyCard(me.cards[i]).name.includes('星')))qi_cost=0;
            if (card.decrease_qi_cost_by_x !== undefined) {
                let x = card.decrease_qi_cost_by_x;
                let reduce_amt = 0;
                if (x === "food") {
                    reduce_amt = me.internal_injury +
                                me.indigestion +
                                me.appetite +
                                me.regen;
                } else if (x === 'different_five_elements') {
                    reduce_amt = this.get_n_different_five_elements(0);
                } else
                if (x === "debuff") {
                    reduce_amt = this.get_debuff_count(0);
                } else {
                    reduce_amt = me[x];
                }
                if (reduce_amt) {
                    qi_cost = Math.max(0, qi_cost - reduce_amt);
                }
            }
            if (me.centibird_spirit_sword_rhythm_stacks > 0 &&
                this.is_spirit_sword(card_id)) {
                qi_cost = Math.max(0, qi_cost - me.centibird_spirit_sword_rhythm_stacks);
            }
            if (me.spiritual_hunter_stacks > 0 && is_post_action(card_id)) {
                qi_cost = Math.max(0, qi_cost - 2);
            }
            if (card.water_spirit_cost_0_qi && this.if_water_spirit()) {
                qi_cost = 0;
            }
            if (card.cloud_hit_cost_0_qi && this.if_cloud_hit()) qi_cost = 0;
            if (me.is_star_point[me.next_card_index]) {
                qi_cost = Math.max(0, qi_cost - me.reduce_qi_cost_on_star_point_stacks);
            }
            qi_cost = Math.max(0, qi_cost - me.inspiration_stacks);
            // 逍遥连音首次按原普攻付费，下次走到同一格按复制牌付费。
            const freeCopy = me.replay1810 && me.hundred_copy_free === me.next_card_index;
            if (freeCopy) {
                qi_cost = 0;
                me.hundred_copy_free = undefined;
            }
            let hp_cost = freeCopy ? 0 : battleHpCost(me,card_id);
            const orig_hp_cost = hp_cost;
            if (hp_cost === 4) {
                if (card.names.includes('劈山掌')) {
                    let reduce_amt = Math.floor(me.physique / 2);
                    hp_cost = Math.max(0, hp_cost - reduce_amt);
                }
            }
            ({qi:qi_cost,hp:hp_cost}=strategyCosts(me,card_id,qi_cost,hp_cost));
            // 先减费，再按客户端次序替代支付；冥必须能一次付清气差。
            const star_cost=me.batch.star_payment?Math.min(me.star_power,qi_cost):0;
            qi_cost-=star_cost;
            if (me.unbounded_qi_stacks > 0) {
                if (me.qi < qi_cost) {
                    const excess_qi = qi_cost - me.qi;
                    if (me.hp > 3 * excess_qi) {
                        qi_cost -= excess_qi;
                        let unbounded_qi_hp_cost = 3 * excess_qi;
                        this.log("灵涌不竭消耗 " + unbounded_qi_hp_cost + " 生命代替灵气，使用 " + format_card(card_id));
                        this.reduce_idx_hp(0, unbounded_qi_hp_cost, true);
                    }
                }
            }
            const qi_shortage=Math.max(0,qi_cost-me.qi);
            const styx_cost=hasStrategy(me,160)&&me.styx>=qi_shortage?qi_shortage:0;
            qi_cost-=styx_cost;
            if (me.qi < qi_cost && me.qi + me.sword_qi >= qi_cost) {
                const sword_qi_spent = qi_cost - me.qi;
                this.reduce_idx_x_by_c(0, "sword_qi", sword_qi_spent);
                qi_cost = me.qi;
            }
            if ((hasStrategy(me,412)||hasHundred(me,31032))&&card.is_wood_spirit&&qi_cost>0) {hp_cost=(hp_cost||0)+qi_cost*(hasHundred(me,23066)?3:2);qi_cost=0;}
            if (me.qi < qi_cost) {
                this.gain_qi_to_afford_card(card.gather_qi);
                if(hasHundred(me,7146)){this.qi(1);this.add_c_of_x(1,'hexagram');this.add_c_of_x(10,'max_hp');this.heal(10);}
                this.log("player 0 gained qi instead of playing " + format_card(card_id) + ". They now have " + me.qi + "/" + qi_cost + " qi");
            } else {
                me.inspiration_stacks = 0;
                if (styx_cost>0) this.reduce_idx_x_by_c(0,'styx',styx_cost);
                if (star_cost > 0) this.reduce_idx_x_by_c(0, 'star_power', star_cost);
                if (qi_cost > 0) {
                    this.reduce_idx_x_by_c(0, "qi", qi_cost);
                    this.log("player 0 spent " + qi_cost + " qi to play " + format_card(card_id));
                }
                if (hp_cost !== undefined) {
                    if (hp_cost > 0) {
                        if (me.cracking_fist_stacks > 0) {
                            this.reduce_idx_max_hp(0, hp_cost);
                        } else
                        {
                            this.reduce_idx_hp(0, hp_cost, true);
                        }
                    }
                    this.log("player 0 spent " + hp_cost + " hp to play " + format_card(card_id));
                    if (hp_cost > 0 && me.blood_shadow_escape_stacks > 0) {
                        me.blood_shadow_escape_stacks--;
                        this.increase_idx_x_by_c(0, 'agility', hp_cost);
                    }
                    if (hp_cost > 0 && card_id.startsWith('14509')) this.deal_damage(hp_cost);
                    if (hp_cost > 0 && me.crash_fist_shatter_stacks > 0 && this.is_crash_fist(card_id)) {
                        this.deal_damage(hp_cost);
                        if (!swogi[card_id].is_crash_fist_continue) me.crash_fist_shatter_stacks--;
                    }
                    // bounce is consumed by spending 0 hp to play mountain cleaving palms
                    // but it is not used when paying hp via unbounded qi
                    let refund_hp = false;
                    refund_hp ||= me.crash_fist_bounce_stacks > 0;
                    refund_hp ||= me.crash_fist_return_to_xuan_stacks > 0;
                    if (refund_hp) {
                        if (this.is_crash_fist(card_id)) {
                            if (me.crash_fist_bounce_stacks > 0) {
                                this.heal(hp_cost);
                                this.log("player 0 healed " + hp_cost + " hp from crash fist bounce");
                                if (!swogi[card_id].is_crash_fist_continue)
                                {
                                    me.crash_fist_bounce_stacks = 0;
                                }
                            }
                            if (me.crash_fist_return_to_xuan_stacks > 0) {
                                this.heal(hp_cost);
                                this.log("player 0 healed " + hp_cost + " hp from crash fist return to xuan");
                            }
                        }
                    }
                    if (orig_hp_cost > 0 && me.dream_crash_fist_bounce_permanent > 0) {
                        this.increase_idx_def(0, orig_hp_cost);
                    }
                    if (orig_hp_cost > 0 && me.dream_crash_fist_bounce_stacks > 0) {
                        me.dream_crash_fist_bounce_stacks--;
                        this.increase_idx_def(0, orig_hp_cost);
                    }
                }
                strategyAfterPayment(this,card_id);
                if (hp_cost === undefined && qi_cost === 0) {
                    this.log("player 0 is playing " + format_card(card_id));
                }
                const card_idx = me.next_card_index;
                this.do_xiaoyao_reproduction(card_idx);
                this.do_continuous_tune(card_idx);
                this.do_nether_void_canine(card_idx);
                this.do_kongtong_seal(card_idx);
                this.do_mutual_growth(card_idx);
                this.do_salted_egg_yolk_zongzi(card_idx);
                this.do_finishing_touch(card_idx);
                this.do_dream_unrestrained_sword_zero_upgrade(card_idx);
                this.do_spirit_fusion_pot(card_idx);
                card_id = me.cards[card_idx];
                this.play_card(card_id, card_idx);
                if (this.check_for_death()) {
                    return;
                }
                this.log("player 0 finished playing " + card.name);
                if (me.prevent_next_auto_advance) me.prevent_next_auto_advance = false;
                else this.advance_next_card_index();
                if (this.players[0].predicament_for_immortals_stacks > 0
                    && this.players[0].prevent_anti_chase === 0 && !this.players[0].hundred_owl
                ) {
                } else
                {
                this.do_heavenly_marrow_dance_tune_chase();
                this.do_shadow_owl_rabbit_chase();
                this.do_five_elements_heavenly_marrow_rhythm_chase();
                this.do_heavenly_marrow_gourd_chase();
                this.process_this_card_chases();
                }
                // 此牌新赋予的次数从下一张开始；双方待生效次数在本次追击结算后转入。
                for (const player of this.players) {
                    player.dream_craze_dance_tune_stacks += player.dream_craze_dance_tune_pending_stacks;
                    player.dream_craze_dance_tune_pending_stacks = 0;
                }
            }
        }
        if (this.check_for_death()) {
            return;
        }
        this.do_sword_in_sheathed();
        this.do_resonance_sword_formation_guard();
        this.do_regen_tune();
        this.do_xuanming_regen_tune();
        this.do_m_vitality_blossom();
        this.do_thunderphilia_formation();
        this.do_scutturtle_formation();
        this.do_motionless_tutelary_formation(action_idx);
        this.do_yin_yang_tutelary_formation();
        this.do_thunderbolt_tune();
        this.do_anthomania_formation();
        this.do_dream_unrestrained_sword_two();
        this.do_toxin_immunity();
        this.do_force_of_water();
        hundredAfterTurn(this);
        afterSeasonTurn(this);
        this.do_m_earth_spirit_formation();
        this.reduce_idx_x_by_c(0, "force_of_water", dream_billows_extra_fow);
        this.reduce_idx_x_by_c(0, "qi", dream_billows_extra_qi);
        this.do_hard_bamboo();
        this.do_three_tailed_cat();
        this.reduce_idx_x_by_c(0, "metal_spirit_chokehold_stacks", 1);
        this.reduce_idx_x_by_c(0, 'dream_predicament_for_immortals_stacks', 1);
        this.reduce_idx_x_by_c(0, 'dream_nine_evil_ruptsprite_stacks', 1);
        for (const state of ['prevent_gain_hp_stacks', 'prevent_gain_def_stacks',
            'wood_spirit_spring_breeze_stacks', 'branch_break_acupressure_turns',
            'dream_motionless_tutelary_formation_stacks']) this.reduce_idx_x_by_c(0, state, 1);
        this.reduce_idx_x_by_c(0, "weaken", 1);
        this.reduce_idx_x_by_c(0, "flaw", 1);
        this.reduce_idx_x_by_c(0, "entangle", 1);
        this.reduce_idx_x_by_c(0, "m_flower_sentient_stacks", 1);
        this.reduce_idx_x_by_c(0, "m_fire_spirit_seal_stacks", 1);
        this.reduce_idx_x_by_c(0, "m_metal_spirit_seal_stacks", 1);
        if (me.spirit_hexagram_evolves_triggered) {
            this.increase_idx_hexagram(0, 1);
        }
        me.surge_of_qi_gain_agility_triggered = false;
        me.not_dead_yet = 0;
        if (this.check_for_death()) {
            return;
        }
    }
    reduce_idx_def(idx, amt) {
        if (amt < 0) {
            this.log("error: amt is negative: " + amt);
            this.crash();
        }
        if (amt === 0) {
            return;
        }
        const me = this.players[idx];
        const reduced_amt = Math.min(amt, me.def);
        if (reduced_amt === 0) return;
        me.def_lost += reduced_amt;
        me.def -= reduced_amt;
        this.log("reduced player " + idx + " def by " + reduced_amt + " to " + me.def);
        if (me.earth_spirit_cliff_stacks > 0) {
            this.reduce_idx_x_by_c(idx, "earth_spirit_cliff_stacks", 1);
            this.deal_damage_inner(reduced_amt, false, idx);
        }
        if (me.dream_earth_spirit_steep_stacks > 0) {
            this.increase_idx_x_by_c(idx, "next_turn_def", reduced_amt);
        }
        if (me.earth_spirit_combine_world_stacks > 0) {
            this.reduce_idx_x_by_c(idx, "earth_spirit_combine_world_stacks", 1);
            this.increase_idx_def(idx, reduced_amt);
        }
    }
    reduce_idx_hp(idx, dmg, is_cost, ignore_guard_up) {
        if (dmg < 0) {
            this.log("error: dmg is negative: " + dmg);
            this.crash();
        }
        if (dmg === 0) {
            return 0;
        }
        const me = this.players[idx];
        const use_guard_up = (me.guard_up > 0 && !is_cost
            && !ignore_guard_up
        );
        if (use_guard_up) {
            me.guard_up -= 1;
            if (me.strategy_counts.temporary_guard>0) me.strategy_counts.temporary_guard--;
            this.log("prevented " + dmg + " damage to hp with guard up. " + me.guard_up + " guard up remaining");
            return 0;
        }
        if (me.covert_shift_stacks > 0 && !is_cost) {
            me.covert_shift_stacks -= 1;
            this.log("reversed " + dmg + " damage to hp with covert shift. " + me.covert_shift_stacks + " covert shift remaining");
            this.increase_idx_hp(idx, dmg);
            return 0;
        }
        if (me.leaf_shield_flower_stacks > 0 && !is_cost) {
            let dmg_to_def = Math.floor(dmg / 2);
            dmg_to_def = Math.min(dmg_to_def, me.def);
            this.reduce_idx_def(idx, dmg_to_def);
            dmg -= dmg_to_def;
        }
        if (me.dream_motionless_tutelary_formation_stacks > 0 && !is_cost) dmg = Math.min(dmg, 1);
        me.hp -= dmg;
        this.log("reduced player " + idx +" hp by " + dmg + " to " + me.hp);
        if (me.elusive_footwork_stacks > 0 && idx === 0 && !me.elusive_footwork_triggered) {
            me.elusive_footwork_triggered = true;
            this.add_c_of_x(1, "qi");
            this.add_c_of_x(1, "agility");
        }
        if (me.styx_night_footwork_stacks > 0 && !me.styx_night_footwork_triggered) {
            me.styx_night_footwork_triggered = true;
            this.increase_idx_qi(idx, 1);
            this.increase_idx_x_by_c(idx, "agility", 1);
        }
        for (let i=0; i<me.birdie_wind_stacks; i++) {
            this.increase_idx_def(idx, 1);
        }
        if (me.frozen_snow_lotus_stacks > 0) {
            this.reduce_idx_x_by_c(idx, "frozen_snow_lotus_stacks", 1);
            this.increase_idx_def(idx, dmg);
        }
        if (me.dream_earth_spirit_steep_stacks > 0 && !is_cost) {
            this.increase_idx_x_by_c(idx, "next_turn_def", dmg);
        }
        if (me.bad_omen_stacks > 0) {
            this.reduce_idx_x_by_c(idx, "bad_omen_stacks", 1);
            this.increase_idx_debuff(idx, "wound", 1);
        }
        if (me.xuanming_forceage_formation_stacks > 0) {
            this.reduce_idx_x_by_c(idx, "xuanming_forceage_formation_stacks", 1);
            this.increase_idx_x_by_c(idx, "increase_atk", 1);
        }
        me.hp_lost += dmg;
        if(dmg>0){
            me.loss_events=(me.loss_events||0)+1;
            me.largest_loss=Math.max(me.largest_loss||0,dmg);
            if(hasHundred(me,33004)&&strategyOnce(me,'雪莲守护',2))this.increase_idx_def(idx,dmg);
        }
        if (is_cost && dmg>0 && hasStrategy(me,149)) this.increase_idx_physique(idx,1);
        return dmg;
    }
    reduce_idx_max_hp(idx, amt) {
        if (amt < 0) {
            this.log("error: amt is negative: " + amt);
            this.crash();
        }
        if (amt === 0) {
            return;
        }
        const me = this.players[idx];
        me.times_max_hp_reduced += 1;
        amt += this.players[1-idx].kun_wu_molten_ring_stacks;
        if (me.dream_motionless_tutelary_formation_stacks > 0) amt = Math.min(amt, 1);
        const reduced_amt = Math.min(amt, me.max_hp);
        me.max_hp -= reduced_amt;
        me.max_hp_lost += reduced_amt;
        if (me.hp > me.max_hp) {
            this.log("reducing hp to max_hp of " + me.max_hp);
            me.hp = me.max_hp;
        }
        this.log("reduced player " + idx + " max_hp by " + amt + " to " + me.max_hp);
    }
    reduce_idx_force(idx, amt) {
        if (amt < 0) {
            this.log("error: amt is negative: " + amt);
            this.crash();
        }
        if (amt === 0) {
            return;
        }
        const me = this.players[idx];
        if (me.force === 0) {
            return;
        }
        const reduced_amt = Math.min(amt, me.force);
        me.force -= reduced_amt;
        if (idx === 0) {
            me.total_force_lost += reduced_amt;
        }
        if (me.overwhelming_power_stacks > 0) {
            const dmg = me.overwhelming_power_stacks * reduced_amt;
            this.deal_damage_inner(dmg, false, idx);
        }
        this.log("reduced player " + idx + " force by " + reduced_amt + " to " + me.force);
        if (me.force === 0) {
            const endless_force_stacks = me.endless_force_stacks;
            if (endless_force_stacks > 0) {
                this.increase_idx_force(idx, endless_force_stacks);
            }
        }
    }
    increase_idx_max_hp(idx, amt) {
        if (amt === 0) {
            return 0;
        }
        const me = this.players[idx];
        if (hasStrategy(me,394)) amt++;
        if(hasHundred(me,31031)&&me.round_number>=12)amt+=2;
        if(!me.replay1810&&amt>0&&hasHundred(me,31022))amt+=Math.ceil(amt/5);
        if (me.god_opportunity_conform_stacks > 0) {
            amt = Math.ceil(amt * 14 / 10);
        }
        me.max_hp += amt;
        strategyAfterHeal(this,idx);
        this.log("increased player " + idx + " max_hp by " + amt + " to " + me.max_hp);
    }
    increase_idx_hp(idx, amt) {
        const me = this.players[idx];
        if (me.prevent_gain_hp_stacks > 0) return 0;
        if (amt === 0) {
            return 0;
        }
        if (hasStrategy(me,394)) amt++;
        if(hasHundred(me,31031)&&me.round_number>=12)amt+=2;
        if(amt>0&&hasHundred(me,31022)){
            if(!me.replay1810)amt+=Math.ceil(amt/5);
            else if(amt>=10&&this.random_int(100)===0)amt+=Math.floor(amt/2);
        }
        amt = amt - me.indigestion;
        amt = amt + me.appetite;
        if (amt <= 0) {
            amt = 1;
        }
        const prev_hp = me.hp;
        if (me.metal_spirit_chokehold_stacks > 0) {
            this.log("refusing to heal a player with metal_spirit_chokehold_stacks");
            return 0;
        }
        if (me.m_metal_spirit_seal_stacks > 0) {
            this.increase_idx_penetrate(idx, amt);
            this.log("M - Metal Spirit Seal: converted " + amt + " HP gain to Penetrate");
            return 0;
        }
        for (let i=0; i<me.p2_rejuvenation_stacks; i++) {
            this.increase_idx_max_hp(idx, 3);
        }
        for (let i=0; i<me.p3_rejuvenation_stacks; i++) {
            this.increase_idx_max_hp(idx, 4);
        }
        for (let i=0; i<me.p4_rejuvenation_stacks; i++) {
            this.increase_idx_max_hp(idx, 5);
        }
        for (let i=0; i<me.p5_rejuvenation_stacks; i++) {
            this.increase_idx_max_hp(idx, 6);
        }
        // 浮云先按原治疗量分流，再分别结算回血和加防的增益。
        // 顺应额外产生的溢出治疗照常封顶，不再次回流到转防分支。
        const converted_def = me.season_heal_def ? Math.max(0, me.hp + amt - me.max_hp) : 0;
        amt -= converted_def;
        if (me.god_opportunity_conform_stacks > 0) {
            amt = Math.ceil(amt * 14 / 10);
        }
        if (amt > 0 && me.god_opportunity_reversal_stacks > 0) {
            const dmg_amt = Math.floor(amt / 2);
            if (dmg_amt > 0) this.deal_damage_inner(dmg_amt, false, idx);
        }
        if (amt > 0 && me.wild_crossing_seal_stacks > 0 && idx === 0) {
            this.do_wild_crossing_seal_chase();
        }
        const counted_heal = me.season_heal_def ? Math.min(amt, Math.max(0, me.max_hp - me.hp)) : amt;
        me.hp += amt;
        me.hp_gained += counted_heal;
        me.hp_gained_this_turn += counted_heal;
        if (amt > 0) me.batch.hp_gains++;
        if (converted_def > 0) this.increase_idx_def(idx, converted_def);
        if (me.hp > me.max_hp || converted_def > 0) {
            // 溢出来自本次治疗，不能在降低生命上限时触发；伤害始终给对方。
            const excess_hp = Math.max(0, me.hp - me.max_hp) + converted_def;
            if (seasonState(me).overflow > 0) this.deal_damage_inner(excess_hp, false, idx);
            if (me.vitality_blossom_stacks > 0) {
                const exccess_hp = me.hp - me.max_hp;
                this.increase_idx_max_hp(idx, exccess_hp);
            }
            if (me.hp > me.max_hp)
            {
                me.hp = me.max_hp;
            }
        }
        if (prev_hp !== me.hp) {
            for (let i=0; i<me.birdie_wind_stacks; i++) {
                this.increase_idx_def(idx, 1);
            }
        }
        this.log("healed " + amt + " hp. Went from " + prev_hp + " to " + me.hp);
        this.dream_standing_firm_damage(idx, amt, false);
        if (!me.replay1810 || me.hp > prev_hp) strategyAfterHeal(this,idx);
    }
    reduce_my_hp(dmg) {
        return this.reduce_idx_hp(0, dmg, false);
    }
    reduce_enemy_hp(dmg) {
        return this.reduce_idx_hp(1, dmg, false);
    }
    increase_my_hp(amt) {
        return this.increase_idx_hp(0, amt);
    }
    increase_enemy_hp(amt) {
        return this.increase_idx_hp(1, amt);
    }
    increase_idx_def(idx, amt) {
        const me = this.players[idx];
        if (me.prevent_gain_def_stacks > 0) return;
        if (amt === 0) {
            return;
        }
        amt += me.kun_wu_metal_ring_stacks;
        amt += me.kun_wu_molten_ring_stacks;
        if (hasStrategy(me,382)) amt++;
        if (me.god_opportunity_conform_stacks > 0) {
            amt = Math.ceil(amt * 14 / 10);
        }
        if (me.god_opportunity_reversal_stacks > 0) {
            const dmg_amt = Math.floor(amt / 2);
            if (dmg_amt > 0) this.deal_damage_inner(dmg_amt, false, idx);
        }
        me.def += amt;
        if(hasHundred(me,33003)&&strategyOnce(me,'土之加固')&&me.def<20){amt+=20-me.def;me.def=20;}
        me.total_def_gained += amt;
        me.batch.def_gains++;
        this.log("gained " + amt + " def. Now have " + me.def + " def");
        this.dream_standing_firm_damage(idx, amt, true);
    }
    dream_standing_firm_damage(idx, amt, isDef) {
        const p = this.players[idx];
        if (amt <= 0 || p.dream_standing_firm_triggering) return;
        p.dream_standing_firm_triggering = 1;
        try {
            const proportional = Math.floor(amt * p.dream_standing_firm_def_hp_damage_pct / 100);
            if (proportional > 0) this.deal_damage_inner(proportional, false, idx);
            if (isDef && p.dream_standing_firm_def_damage > 0) this.deal_damage_inner(p.dream_standing_firm_def_damage, false, idx);
        } finally { p.dream_standing_firm_triggering = 0; }
    }
    increase_idx_penetrate(idx, amt) {
        if (amt === 0) {
            return;
        }
        const me = this.players[idx];
        amt += me.kun_wu_metal_ring_stacks;
        if (me.m_fire_spirit_seal_stacks > 0) {
            const hp_loss = amt * 2;
            this.reduce_idx_hp(1 - idx, hp_loss, false);
            this.reduce_idx_max_hp(1 - idx, hp_loss);
            this.log("M - Fire Spirit Seal: converted " + amt + " penetrate to " + hp_loss + " HP&Max HP loss on opponent");
            return;
        }
        me.penetrate += amt;
        me.total_penetrate_gained += amt;
        me.batch.penetrate_gains++;
        this.log("gained " + amt + " penetrate. Now have " + me.penetrate + " penetrate");
    }
    increase_idx_qi(idx, amt) {
        amt=hundredQi(this,idx,amt);
        if (amt === 0) {
            return;
        }
        const me = this.players[idx];
        if (me.mixed_grain_zongzi_stacks > 0) {
            amt += 1;
            this.increase_idx_hp(idx, me.mixed_grain_zongzi_stacks);
        }
        if (me.colorful_spirit_crane_stacks > 0) {
            amt *= 2;
        }
        if (me.dream_nine_evil_ruptsprite_stacks > 0) {
            amt = Math.floor(amt / 2);
            if (amt === 0) return;
        }
        if (me.mortal_body_stacks > 0) {
            this.increase_idx_physique(idx, amt);
            return;
        }
        if (me.m_dotted_around_stacks > 0) {
            const star_power_amt = Math.min(amt, me.m_dotted_around_stacks);
            this.increase_idx_star_power(idx, star_power_amt);
            this.reduce_idx_x_by_c(idx, "m_dotted_around_stacks", star_power_amt);
        }
        me.qi += amt;
        if(me.spirit_wine&&amt>0){
            this.increase_idx_max_hp(idx,5);
            this.increase_idx_hp(idx,2);
        }
        me.total_qi_gained += amt;
        if(me.birds_damage)this.deal_damage_inner(amt*me.birds_damage,false,idx);
        if (hasStrategy(me,407) && (me.strategy_counts.qi_heal||0)<3) {
            me.strategy_counts.qi_heal=(me.strategy_counts.qi_heal||0)+1;
            this.increase_idx_max_hp(idx,4);this.increase_idx_hp(idx,4);
        }
        if (hasStrategy(me,336) && !me.strategy_counts.first_qi) {
            me.strategy_counts.first_qi=true;this.increase_idx_x_by_c(idx,'agility',5);
        }
        if (me.wind_spirit_forging_stacks > 0 && me.wind_spirit_forging_gained < 3) {
            const gain = Math.min(amt, 3 - me.wind_spirit_forging_gained);
            me.wind_spirit_forging_gained += gain;
            this.increase_idx_physique(idx, gain);
        }
        if (me.spirit_command_citta_dharma_qi_gain_def_stacks > 0) {
            this.increase_idx_def(idx, amt * me.spirit_command_citta_dharma_qi_gain_def_stacks);
        }
        me.batch.qi_water_gains++;
        this.log("gained " + amt + " qi. Now have " + me.qi + " qi");
        if (me.stillness_citta_dharma_stacks > 0) {
            this.increase_idx_hp(idx, amt * me.stillness_citta_dharma_stacks);
        }
        if (me.spiritstat_tune_stacks > 0) {
            this.increase_idx_x_by_c(idx, "def", amt * me.spiritstat_tune_stacks);
        }
        if (me.dream_yin_yang_formation_hp_stacks > 0) {
            this.increase_idx_hp(idx, amt * me.dream_yin_yang_formation_hp_stacks);
        }
        if (me.dream_yin_yang_formation_def_stacks > 0) {
            this.increase_idx_def(idx, amt * me.dream_yin_yang_formation_def_stacks);
        }
        if (me.dream_consonance_qi_gives_def_stacks > 0) {
            this.increase_idx_def(idx, amt * me.dream_consonance_qi_gives_def_stacks);
        }
        if (me.spiritual_divination_stacks > 0) {
            const hexagram_amt = amt * me.spiritual_divination_stacks;
            this.increase_idx_hexagram(idx, hexagram_amt);
        }
        if (me.star_moon_hexagram_fan_stacks > 0) {
            const dmg = amt * me.star_moon_hexagram_fan_stacks;
            this.deal_damage_inner(dmg, false, idx);
        }
        if (me.wild_crossing_seal_stacks > 0 && idx === 0) {
            this.do_wild_crossing_seal_chase();
        }
        if (me.spirit_hexagram_evolves_stacks > 0) {
            me.spirit_hexagram_evolves_triggered = true;
        }
    }
    increase_idx_force(idx, amt) {
        if (amt === 0) {
            return;
        }
        const me = this.players[idx];
        if (hasStrategy(me,423)&&strategyOnce(me,'first_force')) amt+=hasHundred(me,7087)?3:2;
        me.total_force_gained += amt;
        me.force += amt;
        if(hasHundred(me,31040))this.increase_idx_hp(idx,2*amt);
        if (me.resonance_full_of_force_stacks > 0 &&
            me.force > me.max_force) {
            me.max_force += 1;
        }
        if (me.force > me.max_force) {
            const excess_amt = me.force - me.max_force;
            me.force = me.max_force;
            this.increase_idx_def(idx, excess_amt);
            if (me.overwhelming_power_stacks > 0) {
                const dmg = me.overwhelming_power_stacks * excess_amt;
                this.deal_damage_inner(dmg, false, idx);
            }
        }
        if (me.surge_of_qi_stacks > 0 && me.stance === FIST_STANCE && !me.surge_of_qi_gain_agility_triggered) {
            me.surge_of_qi_gain_agility_triggered = true;
            this.increase_idx_x_by_c(idx, "agility", 2);
        }
        this.log("gained " + amt + " force. Now have " + me.force + " force");
    }
    increase_idx_activate(idx, x, amt) {
        if (amt === 0) {
            return;
        }
        const me = this.players[idx];
        me.batch.activations += amt;
        if(me.talisman_activation_damage)this.deal_damage_inner(me.talisman_activation_damage*amt,false,idx);
        if (me.seal_suppression_citta_dharma_stacks > 0) this.deal_damage_inner(me.seal_suppression_citta_dharma_stacks, false, idx);
        for (const damage of me.batch.activation_damage) this.deal_damage_inner(damage * amt, false, idx);
        let can_uwf = true;
        if (me.predicament_for_immortals_stacks > 0
            && me.prevent_anti_chase === 0 && !me.hundred_owl
        ) {
            can_uwf = false;
        }
        if (can_uwf && me.ultimate_world_formation_stacks > 0 && idx === 0
            && me.this_card_chases === 0
            && me.chases < me.max_chases) {
            this.reduce_idx_x_by_c(0, "ultimate_world_formation_stacks", 1);
            this.chase();
        }
        for (let i=0; i < me.five_elements_explosion_stacks; i++) {
            const enemy_idx = 1 - idx;
            this.reduce_idx_hp(enemy_idx, 3, false);
            this.reduce_idx_max_hp(enemy_idx, 3);
        }
        const prev_amt = me[x];
        if (prev_amt === 0 && me.five_elements_anima_stacks > 0) {
            const enemy_idx = 1 - idx;
            switch (x) {
                case "activate_wood_spirit_stacks":
                    this.increase_idx_x_by_c(idx, "increase_atk", 1);
                    break;
                case "activate_fire_spirit_stacks":
                    this.reduce_idx_hp(enemy_idx, 7, false);
                    this.reduce_idx_max_hp(enemy_idx, 7);
                    break;
                case "activate_earth_spirit_stacks":
                    this.increase_idx_def(idx, 12);
                    break;
                case "activate_metal_spirit_stacks":
                    this.increase_idx_penetrate(idx, 4);
                    break;
                case "activate_water_spirit_stacks":
                    this.increase_idx_x_by_c(idx, "force_of_water", 2);
                    break;
            }
        }
        if (me.herbs_flourish_stacks > 0) {
            if (x === "activate_wood_spirit_stacks") {
                this.increase_idx_max_hp(idx, 2);
            }
        }
        if (me.five_elements_gather_qi_stacks > 0) {
            let gather_qi_flag = null;
            if (x === "activate_wood_spirit_stacks") gather_qi_flag = "five_elements_gather_qi_wood";
            else if (x === "activate_fire_spirit_stacks") gather_qi_flag = "five_elements_gather_qi_fire";
            else if (x === "activate_earth_spirit_stacks") gather_qi_flag = "five_elements_gather_qi_earth";
            else if (x === "activate_metal_spirit_stacks") gather_qi_flag = "five_elements_gather_qi_metal";
            else if (x === "activate_water_spirit_stacks") gather_qi_flag = "five_elements_gather_qi_water";
            if (me[gather_qi_flag] > 0) {
                me[gather_qi_flag] = 0;
                this.increase_idx_qi(idx, me.five_elements_gather_qi_stacks);
            }
        }
        me[x] += amt;
        if (hasStrategy(me,310)&&prev_amt>0&&strategyOnce(me,'repeat_element_qi')) this.increase_idx_qi(idx,1);
        if (me.hundred_activate_damage) this.deal_damage_inner(me.hundred_activate_damage,false,idx);
        if(idx===0&&hasHundred(me,31026)&&strategyOnce(me,'铭纹灼热')){this.reduce_idx_hp(0,5,false);this.chase();}
        if (hasStrategy(me,411)) {
            if (x==='activate_water_spirit_stacks') this.increase_idx_activate(idx,'activate_earth_spirit_stacks',1);
            if (x==='activate_earth_spirit_stacks') this.increase_idx_def(idx,8);
        }
        this.log("gained " + amt + " " + x + ". Now have " + me[x] + " " + x);
    }
    increase_idx_physique(idx, amt) {
        if (amt === 0) {
            return;
        }
        const me = this.players[idx];
        const prev = me.physique;
        me.physique += amt;
        me.physique_gained += amt;
        if(hasHundred(me,7141))this.increase_idx_hp(idx,amt);
        if(hasHundred(me,31038)){this.increase_idx_hp(idx,2);this.increase_idx_x_by_c(idx,'agility',1);}
        if (hasStrategy(me,163) && !me.strategy_counts.physique_qi) {
            me.strategy_counts.physique_qi=true;this.increase_idx_qi(idx,1);
        }
        this.log("gained " + amt + " physique. Now have " + me.physique + " physique");
        this.increase_idx_max_hp(idx, amt);
        if (me.mind_body_resonance_stacks > 0) {
            this.increase_idx_def(idx, amt);
        }
        if (me.max_physique < me.physique) {
            let heal_amt = amt;
            if (prev < me.max_physique) {
                heal_amt -= me.max_physique - prev;
            }
            // 幻锻骨只按本次溢出体魄计算，保留天衍的体魄触发钩子。
            if (me.m_exercise_bones_heal_stacks > 0) this.increase_idx_hp(idx, heal_amt * me.m_exercise_bones_heal_stacks);
            if (me.m_exercise_bones_damage_stacks > 0) this.deal_damage_inner(heal_amt * me.m_exercise_bones_damage_stacks, false, idx);
            if (me.resonance_firmness_body_stacks > 0) {
                heal_amt *= 2;
            }
            this.increase_idx_hp(idx, heal_amt);
        }
    }
    increase_idx_hexagram(idx, amt) {
        if (amt === 0) {
            return;
        }
        const me = this.players[idx];
        if (hasStrategy(me,395)&&strategyOnce(me,'extra_hexagram',3)) amt++;
        me.hexagram += amt;
        if(hasHundred(me,7145)&&amt>=3)this.increase_idx_star_power(idx,2);
        if (me.astrology_stacks > 0 && me.star_power === 0) {
            this.increase_idx_star_power(idx, 1);
        }
        if (me.hexagram_formacide_stacks > 0) {
            const dmg = amt * me.hexagram_formacide_stacks;
            this.deal_damage_inner(dmg, false, idx);
        }
        if (me.dream_yin_yang_formation_hp_stacks > 0) {
            this.increase_idx_hp(idx, amt * me.dream_yin_yang_formation_hp_stacks);
        }
        if (me.dream_yin_yang_formation_def_stacks > 0) {
            this.increase_idx_def(idx, amt * me.dream_yin_yang_formation_def_stacks);
        }
        if (me.star_moon_hexagram_fan_stacks > 0) {
            const dmg = amt * me.star_moon_hexagram_fan_stacks;
            this.deal_damage_inner(dmg, false, idx);
        }
        this.log("gained " + amt + " hexagram. Now have " + me.hexagram + " hexagram");
    }
    increase_idx_star_power(idx, amt) {
        if (amt === 0) {
            return;
        }
        const me = this.players[idx];
        if (hasStrategy(me,399)) {this.increase_idx_debuff(1-idx,'internal_injury',amt);return;}
        me.star_power += amt;
        if (me.star_moon_hexagram_fan_stacks > 0) {
            const dmg = amt * me.star_moon_hexagram_fan_stacks;
            this.deal_damage_inner(dmg, false, idx);
        }
        this.log("gained " + amt + " star power. Now have " + me.star_power + " star power");
    }
    increase_idx_debuff(idx, x, amt) {
        if (amt === 0) {
            return;
        }
        const me = this.players[idx];
        if (x==='internal_injury'&&me.strategy_counts.extra_injury_remaining>0) {
            me.strategy_counts.extra_injury_remaining--;amt++;
        }
        if (x !== "styx")
        {
            amt += me.gain_extra_debuff;
            me.gain_extra_debuff = 0;
        }
        if (me.m_flower_sentient_stacks > 0 && x === "internal_injury") {
            amt += 2;
        }
        // 1.8.10 两批回放中蛇影只放大内伤、外伤，虚弱仍按原层数施加。
        if (me.snake_shadow > 0 && (x === "internal_injury" || x === "wound" || (!me.replay1810 && x === "weaken"))) {
            amt += me.snake_shadow;
        }
        if (me.indomitable_will_stacks > 0) {
            if (me.stance === FIST_STANCE) {
                if (x === "wound") {
                    amt -= 1;
                }
            } else {
                if (x === "decrease_atk") {
                    amt -= 1;
                }
            }
        }
        if (me.fresh_fruit_zongzi_stacks > 0 &&
            (x === "internal_injury" || x === "indigestion")) {
            this.reduce_idx_x_by_c(idx, "fresh_fruit_zongzi_stacks", 1);
            this.increase_idx_x_by_c(idx, "regen", amt);
            return;
        }
        const to_sub = Math.min(amt, me.hexproof);
        if (to_sub > 0) {
            this.reduce_idx_x_by_c(idx, "hexproof", to_sub);
            amt -= to_sub;
        }
        if (amt === 0) {
            return;
        }
        me[x] += amt;
        this.log("gained " + amt + " " + x + ". Now have " + me[x] + " " + x);
        if(x==='internal_injury'&&amt>0&&hasHundred(this.players[1-idx],31017)){
            if(!this.players[1-idx].replay1810)this.increase_idx_qi(1-idx,1);
            this.increase_idx_star_power(1-idx,1);
        }
        if(idx===0&&hasHundred(me,31045))this.deal_damage(amt);
        if (amt>0&&hasStrategy(this.players[1-idx],405)&&
            (x==='weaken'||(hasHundred(this.players[1-idx],7080)&&['internal_injury','flaw'].includes(x)))) this.increase_idx_qi(1-idx,1);
        if (me.batch.madness) this.increase_idx_physique(idx, amt);
        const yinDamage = this.players[1 - idx].batch.debuff_damage;
        if (yinDamage > 0) this.deal_damage_inner(amt * yinDamage, false, 1 - idx);
        for (let i=0; i<me.unwavering_soul_stacks; i++) {
            this.increase_idx_hp(idx, amt);
        }
        if (me.mystic_snowdrop_stacks > 0) {
            this.reduce_idx_x_by_c(idx, "mystic_snowdrop_stacks", 1);
            this.increase_idx_x_by_c(1 - idx, x, amt);
        }
        if (idx === 0
            && me.dream_elusive_footwork_stacks > 0
            && me.dream_elusive_footwork_trigger_count < me.dream_elusive_footwork_stacks) {
            me.dream_elusive_footwork_trigger_count += 1;
            const reflect_amt = Math.min(amt, me.dream_elusive_footwork_reflect_cap);
            this.increase_idx_debuff(1, x, reflect_amt);
        }
        if (me.m_ruthless_water_stacks > 0
            && x !== "internal_injury"
            && x !== "styx"
        ) {
            const ii_amt = amt * me.m_ruthless_water_stacks;
            this.increase_idx_x_by_c(idx, "internal_injury", ii_amt);
        }
        if (x === "styx") {
            if (me.character === "dx3") {
                this.increase_idx_hp(idx, amt * 3);
            } else {
                this.reduce_idx_hp(idx, amt * 3, false);
            }
        }
    }
    increase_idx_x_by_c(idx, x, c) {
        if (c === 0) {
            return;
        }
        const me = this.players[idx];
        if (c < 0) {
            this.log("error: c is negative: " + c);
            this.crash();
        }
        if (x === "hp") {
            return this.increase_idx_hp(idx, c);
        }
        if (x === "max_hp") {
            return this.increase_idx_max_hp(idx, c);
        }
        if (x === "def") {
            return this.increase_idx_def(idx, c);
        }
        if (x === "qi") {
            return this.increase_idx_qi(idx, c);
        }
        if (x === "force") {
            return this.increase_idx_force(idx, c);
        }
        if (x === "penetrate") {
            return this.increase_idx_penetrate(idx, c);
        }
        if (x === "physique") {
            return this.increase_idx_physique(idx, c);
        }
        if (is_activate(x)) {
            return this.increase_idx_activate(idx, x, c);
        }
        if (x === "hexagram") {
            return this.increase_idx_hexagram(idx, c);
        }
        if (x === "star_power") {
            return this.increase_idx_star_power(idx, c);
        }
        if (is_debuff(x)) {
            return this.increase_idx_debuff(idx, x, c);
        }
        if (x === "sword_intent" && me.dream_consonance_sword_intent_gives_def_stacks > 0) {
            this.increase_idx_def(idx, c * me.dream_consonance_sword_intent_gives_def_stacks);
        }
        if (x === "increase_atk" && me.convert_increase_atk_to_wood_thorn > 0) {
            const convert = Math.min(c, me.convert_increase_atk_to_wood_thorn);
            me.wood_thorn += convert;
            c -= convert;
            this.log("converted " + convert + " increase_atk to wood_thorn. Now have " + me.wood_thorn + " wood_thorn");
        }
        me[x] += c;
        if(x==='sword_intent'){
            if(idx===0&&hasHundred(me,31008))me.unrestrained_sword_count++;
            if(hasHundred(me,31011))this.deal_damage_inner(3,false,idx);
        }
        if (x === "force_of_water") {
            me.total_force_of_water_gained += c;
            me.batch.qi_water_gains++;
        }
        if (x === 'agility') {
            if (hasStrategy(me,431) && (me.strategy_counts.agility_physique||0)<5) {
                me.strategy_counts.agility_physique=(me.strategy_counts.agility_physique||0)+1;
                this.increase_idx_physique(idx,1);
            }
            if (me.batch.dodge) this.increase_idx_def(idx, c);
            if (me.batch.agility_damage > 0) this.deal_damage_inner(c * me.batch.agility_damage, false, idx);
        }
        this.log("gained " + c + " " + x + ". Now have " + me[x] + " " + x);
    }
    reduce_idx_x_by_c(idx, x, c, isCost = false) {
        if (c === 0) {
            return;
        }
        const me = this.players[idx];
        if (x==='guard_up'&&me.strategy_counts.temporary_guard>0)
            me.strategy_counts.temporary_guard=Math.max(0,me.strategy_counts.temporary_guard-c);
        if (isCost && me.batch.star_payment && (x === 'qi' || x === 'hexagram')) {
            const paid = Math.min(c, me.star_power);
            this.reduce_idx_x_by_c(idx, 'star_power', paid);
            c -= paid;
            if (c === 0) return;
        }
        if (x === "hp") {
            return this.reduce_idx_hp(idx, c, false);
        }
        if (x === "def") {
            return this.reduce_idx_def(idx, c);
        }
        if (x === "max_hp") {
            return this.reduce_idx_max_hp(idx, c);
        }
        if (x === "force") {
            return this.reduce_idx_force(idx, c);
        }
        if (x === "styx") {
            c = Math.min(c, me.styx);
            if (me.character === "dx3") {
                this.increase_idx_hp(idx, c * 3);
            } else {
                this.reduce_idx_hp(idx, c * 3, false);
            }
        }
        if (c < 0) {
            this.log("error: c is negative: " + c);
            this.crash();
        }
        const prev_x = me[x];
        me[x] -= c;
        if (me[x] < 0) {
            me[x] = 0;
        }
        if (idx === 0 && is_debuff(x)) {
            me.total_debuff_lost += prev_x - me[x];
        }
        const lost = prev_x - me[x];
        if(x==='sword_intent'&&lost>0&&hasHundred(me,31003)&&strategyOnce(me,'锐意炎刃'))this.increase_idx_x_by_c(idx,x,lost);
        if (lost > 0) {
            if (x === 'qi' && me.spirit_command_citta_dharma_qi_loss_def_stacks > 0) this.increase_idx_def(idx, lost * me.spirit_command_citta_dharma_qi_loss_def_stacks);
            if (x === 'flaw' && me.drunken_fist_stance_stacks > 0) this.increase_idx_x_by_c(idx, 'increase_atk', lost * me.drunken_fist_stance_stacks);
            if (x === 'destiny') me.direct_destiny_lost += lost;
            if (x === 'hexagram') {
                me.dream_lost_hexagram_count += lost;
                if (me.dream_thunder_hexagram_rhythm_stacks > 0 && !me.dream_thunder_hexagram_rhythm_triggered) {
                    me.dream_thunder_hexagram_rhythm_triggered = 1;
                    this.increase_idx_hexagram(idx, lost);
                }
            }
            if (is_debuff(x) && me.batch.madness) this.increase_idx_physique(idx, lost);
            if (x === 'qi' && me.batch.qi_to_sword > 0) this.increase_idx_x_by_c(idx, 'sword_qi', lost * me.batch.qi_to_sword);
            if (x === 'star_power' && me.batch.star_payment) this.increase_idx_x_by_c(idx, 'increase_atk', lost);
        }
        if (prev_x !== me[x] || c !== 1) {
            this.log("lost " + c + " " + x + ". Now have " + me[x] + " " + x);
        }
    }
    has_dream_gather_intense_force(idx) {
        const me = this.players[idx];
        for (let i = 0; i < me.cards.length; i++) {
            if (me.cards[i].startsWith("D1416")) {
                return true;
            }
        }
        return false;
    }
    deal_damage_inner(dmg, is_atk, my_idx, is_extra, intrinsic_smash_def = false) {
        const enemy_idx = 1 - my_idx;
        let ignore_def = false;
        let smash_def = intrinsic_smash_def;
        let pct_multiplier = 100;
        let dream_repel_reflect = 0;
        // 仅供托管观察。保存本段真正被扣掉的点数和比例，不改变伤害或状态。
        let observedDecrease = 0, observedWeaken = 0;
        let min_dmg = 1;
        const me = this.players[my_idx];
        const enemy = this.players[enemy_idx];
        if (enemy.metal_spirit_iron_bone_stacks > 0) {
            dmg -= 5;
        }
        if (is_atk) {
            hundredAttack(this,my_idx);
            me.this_atk_injured = false;
            dmg+=strategyAttackBonus(this,my_idx,is_extra);
            dmg+=hundredAttackBonus(me,me.currently_triggering_card_idx);
            if(hasHundred(enemy,33011)&&(enemy.replay1810||Math.max(me.hundred_turn||0,enemy.hundred_turn||0)<=4))pct_multiplier-=10;
            if(hasHundred(enemy,30023)&&!enemy.steadfast_attack)dmg-=enemy.round_number>=13?2:1;
            if(hasHundred(me,30023)&&me.steadfast_attack)dmg+=me.round_number>=13?2:1;
            if(!is_extra&&me.currently_triggering_card_id){
                const id=me.currently_triggering_card_id;
                if(hasHundred(me,31006)&&id.startsWith('61402'))dmg+=Math.max(me.qi,me.sword_intent);
                if(hasHundred(me,31039)&&strategyCard(id).effect.includes('负面状态'))dmg+=3*me.wound;
                if(hasHundred(me,31046)&&id.startsWith('64503'))dmg+=Math.floor(me.physique_gained/(me.round_number>=15?1:2));
                if(hasHundred(me,31048)&&this.is_crash_fist(id))dmg+=Math.min(me.replay1810?5:Infinity,Math.floor(me.qi/2));
            }
            if (me.strategy_counts.thunder_smash) smash_def=true;
            if (me.trigger_depth <= 1) {
                me.this_card_directly_attacked = true;
            }
            me.this_trigger_directly_attacked = true;
            me.this_card_attacked = true;
            me.this_turn_attacked = true;
            if (!me.ignore_sword_intent && me.sword_intent > 0) {
                if (me.sword_intent_to_lose < me.sword_intent) {
                    me.sword_intent_to_lose = me.sword_intent;
                }
            }
            if (me.is_star_point[me.currently_playing_card_idx]) {
                dmg += (me.star_power
                    * (1 + me.bonus_star_power_multiplier)
                );
            }
            if (me.smash_def > 0) {
                this.reduce_idx_x_by_c(my_idx, "smash_def", 1);
                smash_def = true;
            }
            if (me.fraccide_formation_stacks > 0) {
                this.reduce_idx_x_by_c(my_idx, "fraccide_formation_stacks", 1);
                smash_def = true;
                dmg += 3;
            }
            if (me.leaf_blade_flower_stacks > 0) {
                smash_def = true;
            }
            if (me.this_card_crash_fist_blitz_stacks > 0) {
                smash_def = true;
            }
            if (me.ignore_def > 0) {
                this.reduce_idx_x_by_c(my_idx, "ignore_def", 1);
                ignore_def = true;
                if (me.resonance_coral_sword_stacks > 0) {
                    dmg += 1;
                }
            }
            dmg += this.do_exercise_bones();
            dmg += this.do_star_sky_forge_bone();
            dmg += this.do_lonely_night_wolf();
            dmg += this.do_nothing_is_appropriate();
            dmg += this.do_indomitable_will();
            dmg += me.bonus_atk_amt;
            if (!is_extra) {
                const next_idx = this.get_next_idx(me.currently_triggering_card_idx);
                const next_card = me.cards[next_idx];
                if (next_card === "D14094" || next_card === "D14095") {
                    dmg += Math.floor(this.get_debuff_count(0) * 0.5);
                }
            }
            if (me.next_attack_deals_extra > 0) {
                dmg += me.next_attack_deals_extra;
                me.next_attack_deals_extra = 0;
            }
            if (!me.ignore_sword_intent) dmg += me.sword_intent;
            dmg += me.increase_atk;
            if (me.next_attack_double_sword_intent_and_increase_atk > 0) {
                me.next_attack_double_sword_intent_and_increase_atk -= 1;
                if (!me.ignore_sword_intent) dmg += me.sword_intent;
                dmg += me.increase_atk;
            }
            dmg += me.craze_dance_tune_stacks;
            if (me.heavenly_will_seizing_stacks > 0) {
                this.reduce_idx_x_by_c(my_idx, "heavenly_will_seizing_stacks", 1);
                let transferred = 0;
                if (enemy.internal_injury > 0) {
                    const amt = enemy.internal_injury;
                    transferred += amt;
                    this.reduce_idx_x_by_c(enemy_idx, "internal_injury", amt);
                    this.increase_idx_debuff(my_idx, "internal_injury", amt);
                }
                if (enemy.decrease_atk > 0) {
                    const amt = enemy.decrease_atk;
                    transferred += amt;
                    this.reduce_idx_x_by_c(enemy_idx, "decrease_atk", amt);
                    this.increase_idx_debuff(my_idx, "decrease_atk", amt);
                }
                if (enemy.weaken > 0) {
                    const amt = enemy.weaken;
                    transferred += amt;
                    this.reduce_idx_x_by_c(enemy_idx, "weaken", amt);
                    this.increase_idx_debuff(my_idx, "weaken", amt);
                }
                if (enemy.flaw > 0) {
                    const amt = enemy.flaw;
                    transferred += amt;
                    this.reduce_idx_x_by_c(enemy_idx, "flaw", amt);
                    this.increase_idx_debuff(my_idx, "flaw", amt);
                }
                if (enemy.entangle > 0) {
                    const amt = enemy.entangle;
                    transferred += amt;
                    this.reduce_idx_x_by_c(enemy_idx, "entangle", amt);
                    this.increase_idx_debuff(my_idx, "entangle", amt);
                }
                if (enemy.wound > 0) {
                    const amt = enemy.wound;
                    transferred += amt;
                    this.reduce_idx_x_by_c(enemy_idx, "wound", amt);
                    this.increase_idx_debuff(my_idx, "wound", amt);
                }
                if (enemy.styx > 0) {
                    const amt = enemy.styx;
                    transferred += amt;
                    this.reduce_idx_x_by_c(enemy_idx, "styx", amt);
                    this.increase_idx_debuff(my_idx, "styx", amt);
                }
                dmg += transferred;
                this.log("Heavenly Will - Seizing transferred " + transferred + " debuffs, bonus ATK: " + transferred);
            }
            if (!me.ignore_decrease_atk) {
                observedDecrease = me.decrease_atk;
                dmg -= me.decrease_atk;
            }
            me.ignore_decrease_atk = false;
            // 翻倍针对本次攻击的承伤，放在加减攻、气势与减伤之后。
            if (me.majestic_qi_stacks > 0) {
                this.reduce_idx_x_by_c(my_idx, "majestic_qi_stacks", 1);
                this.increase_idx_force(my_idx, 1);
            }
            if (me.dream_majestic_qi_permanent > 0) {
                this.increase_idx_force(my_idx, 1);
            }
            let force = me.force;
            force += me.bonus_force_amt;
            if (me.debuffs_count_as_force) {
                force += this.get_debuff_count(my_idx);
                me.debuffs_count_as_force = false;
            }
            if (me.this_card_crash_fist_inch_force_stacks > 0) {
                force *= 2;
            }
            if (!((hasStrategy(me,428)&&!is_extra||hasHundred(me,31043))&&/掌/.test(strategyCard(me.currently_triggering_card_id).name))) this.reduce_idx_force(my_idx,1);
            if (this.has_dream_gather_intense_force(my_idx)) {
                dmg += force;
            } else
            {
                pct_multiplier += 10 * force;
            }
            if (enemy.water_spirit_dive_stacks > 0) {
                pct_multiplier -= 40;
            }
            if (me.weaken > 0
                && !me.ignore_weaken
            ) {
                const withoutWeaken = pct_multiplier;
                pct_multiplier -= 40;
                if (me.jade_scroll_of_yin_symbol_stacks > 0) {
                    pct_multiplier -= 10;
                }
                if (me.resonance_indomitable_will_stacks > 0 &&
                    me.stance === STICK_STANCE
                ) {
                    pct_multiplier += 20;
                }
                observedWeaken = withoutWeaken - pct_multiplier;
            }
            me.ignore_weaken = false;
            if (enemy.flaw > 0) {
                pct_multiplier += 40;
                if (enemy.jade_scroll_of_yin_symbol_stacks > 0) {
                    pct_multiplier += 10;
                }
                if (enemy.resonance_indomitable_will_stacks > 0 &&
                    enemy.stance === FIST_STANCE
                ) {
                    pct_multiplier -= 20;
                }
            }
            if (is_thunder(me.currently_triggering_card_id)) {
                pct_multiplier += me.thunder_citta_dharma_stacks;
            }
            if (me.m_sinking_qi_stacks > 0) {
                pct_multiplier += 10 * me.qi;
            }
            me.bonus_star_power_multiplier = 0;
            me.bonus_force_amt = 0;
            if (me.everything_goes_way_stacks > 0) {
                min_dmg = 6;
            }
        }
        if (enemy.hundred_fist_cover || (enemy.counter_move_stacks > 0 &&
            enemy.stance === FIST_STANCE)) {
            pct_multiplier -= 50;
        }
        if (enemy.dream_repel_citta_dharma_stacks > 0) {
            dream_repel_reflect = Math.ceil(dmg * 25 / 100);
            if (is_atk && dream_repel_reflect < 1) {
                dream_repel_reflect = 1;
            }
            pct_multiplier -= 25;
        }
        // 弱化之音按双方各自第三动生效，额外再动仍属于同一动。
        if(me.hundred_weaken_third&&me.hundred_turn===3)pct_multiplier-=40;
        if(is_atk&&ignore_def&&hasHundred(me,31005))pct_multiplier+=20;
        if (is_atk && this.observeAttackLoss && (observedDecrease || observedWeaken))
            this.observeAttackLoss(me, dmg, pct_multiplier, min_dmg, observedDecrease, observedWeaken);
        dmg = Math.floor(dmg * pct_multiplier / 100);
        dmg = Math.max(min_dmg, dmg);
        if(is_atk&&me.dream_revitalized_doublings){
            dmg*=2**me.dream_revitalized_doublings;
            me.dream_revitalized_doublings=0;
        }
        let damage_to_def = 0;
        let damage_to_hp = 0;
        if (ignore_def) {
            damage_to_def = 0;
            damage_to_hp = dmg;
        } else
        if (smash_def) {
            const effective_def = Math.floor(enemy.def * .5);
            const pre_multiplied_damage_to_def = Math.min(effective_def, dmg);
            damage_to_def = pre_multiplied_damage_to_def * 2;
            if (enemy.def % 2 === 1 && effective_def < dmg) {
                damage_to_def += 1;
            }
            damage_to_hp = dmg - pre_multiplied_damage_to_def;
        } else
        {
            damage_to_def = Math.min(enemy.def, dmg);
            damage_to_hp = dmg - damage_to_def;
        }
        const observedBlock = dmg - damage_to_hp;
        this.reduce_idx_def(enemy_idx, damage_to_def);
        let ignore_guard_up = false;
        if (is_atk) {
            let can_wound = damage_to_hp > 0;
            let usable_guard_up = enemy.guard_up;
            if (me.ignore_guard_up > 0) {
                ignore_guard_up = true;
                me.ignore_guard_up -= 1;
                usable_guard_up = 0;
            }
            can_wound = can_wound && usable_guard_up === 0;
            can_wound = can_wound && enemy.covert_shift_stacks === 0;
            can_wound = can_wound || me.fire_flame_blade_stacks > 0;
            can_wound = can_wound || me.dream_qi_perfusion_guarantee_injured > 0;
            if (can_wound) {
                let waterBladePenetrate = 0;
                me.this_atk_injured = true;
                if (me.disable_penetrate_stacks > 0) {
                    me.disable_penetrate_stacks -= 1;
                } else if (me.penetrate > 0) {
                    const penetrate_amt = me.penetrate;
                    this.log("penetrating " + penetrate_amt + " damage");
                    damage_to_hp += penetrate_amt;
                    waterBladePenetrate = penetrate_amt;
                    this.reduce_c_of_x(penetrate_amt, "penetrate");
                    if (swogi[me.currently_triggering_card_id].name === 'Metal Spirit - Returning Edge' && this.if_metal_spirit()) {
                        this.increase_idx_penetrate(my_idx, Math.ceil(penetrate_amt * 0.6));
                    }
                    if (me.batch.billows_active) {
                        this.add_c_of_x(penetrate_amt, 'force_of_water');
                        this.increase_idx_max_hp(my_idx, penetrate_amt);
                        this.increase_idx_hp(my_idx, penetrate_amt);
                    }
                    if (me.m_metal_spirit_needle_stacks > 0) {
                        this.reduce_idx_x_by_c(0, "m_metal_spirit_needle_stacks", 1);
                        this.increase_idx_penetrate(0, penetrate_amt);
                    }
                }
                damage_to_hp += enemy.wound;
                if (me.metal_spirit_giant_tripod_stacks > 0) {
                    me.metal_spirit_giant_tripod_stacks -= 1;
                    damage_to_hp *= 2;
                    waterBladePenetrate *= 2;
                }
                // 客户端分别对普通生命伤害和锋锐取整，不能合并后乘倍率。
                if (me.water_blade_attack) damage_to_hp = Math.floor((damage_to_hp-waterBladePenetrate)*1.5)
                    + Math.floor(waterBladePenetrate*1.5);
            }
        }
        // 锋锐、外伤等在扣防之后结算。观察最终打向生命和防御的伤害，破防时不把两倍扣防算成两倍输出。
        if (this.observePilotHit) this.observePilotHit(me, enemy, damage_to_hp + observedBlock, observedBlock);
        let damage_actually_dealt_to_hp = this.reduce_idx_hp(
            enemy_idx, damage_to_hp, false, ignore_guard_up);
        if (is_atk) {
            me.damage_dealt_to_hp_by_atk = damage_actually_dealt_to_hp;
            me.round_injury=(me.round_injury||0)+damage_actually_dealt_to_hp;
            if(me.drain_turn&&damage_actually_dealt_to_hp>0){
                const gain=me.replay1810?Math.floor(damage_actually_dealt_to_hp*6/10):Math.ceil(damage_actually_dealt_to_hp/2);
                const startHp=me.hp;
                this.increase_idx_max_hp(my_idx,gain);this.increase_idx_hp(my_idx,gain);
                if(this.observePilotDrain)this.observePilotDrain(me,Math.max(0,me.hp-startHp));
            }
            if(hasHundred(me,31030)&&me.round_number>=11&&damage_actually_dealt_to_hp>=15&&strategyOnce(me,'强化泉涌'))
                this.increase_idx_x_by_c(my_idx,'force_of_water',me.replay1810?Math.floor(damage_actually_dealt_to_hp/5):Math.ceil(damage_actually_dealt_to_hp*.2));
            const ownExercise = ['D14194', 'D14195'].includes(me.currently_triggering_card_id) ? 40 : 0;
            const exercisePct = ownExercise + me.dream_exercise_fist_atk_physique_pct;
            if (exercisePct > 0) this.increase_idx_physique(my_idx, Math.floor(damage_actually_dealt_to_hp * exercisePct / 100));
            me.damage_dealt_to_hp_by_this_card_atk += damage_actually_dealt_to_hp;
            if (seasonState(me).earthReturn>0) {seasonState(me).earthReturn--;this.increase_idx_def(my_idx,Math.floor(damage_actually_dealt_to_hp/3));}
            this.do_water_spirit_spring();
            if (damage_actually_dealt_to_hp > 0) {
                if(my_idx===0&&me.dragon_chase&&strategyOnce(me,'婉若游龙')){
                    if(me.dragon_ascent){me.max_chases++;me.dragon_extra_chase=true;}
                    this.chase();
                }
                if (hasStrategy(me,430)&&strategyOnce(me,'first_wound'))
                    this.increase_idx_debuff(enemy_idx,me.stance===FIST_STANCE?'decrease_atk':'weaken',1);
                if (!is_extra) {
                    this.do_unrestrained_sword_zero();
                }
                this.do_crystallized_merpeople_pearl();
                this.do_dark_star_bat();
            }
            if (me.heavenly_will_earth_evil_stacks > 0) {
                this.reduce_idx_x_by_c(0, "heavenly_will_earth_evil_stacks", 1);
                this.increase_idx_def(0, damage_actually_dealt_to_hp);
            }
            if (me.this_atk_injured) {
                this.do_resonance_cat_paw();
            }
        }
        if (dream_repel_reflect > 0 && me.can_dream_repel_citta_dharma === 0) {
            me.can_dream_repel_citta_dharma = 1;
            this.reduce_idx_hp(my_idx, dream_repel_reflect, false);
            me.can_dream_repel_citta_dharma = 0;
        }
    }
    deal_damage(dmg) {
        this.deal_damage_inner(dmg, false, 0);
    }
    atk(dmg, is_extra, intrinsic_smash_def = false) {
        this.do_drift_ice_blade();
        const me = this.players[0];
        me.attack_count += 1;
        if (me.stygianPerHit) dmg += Math.min(this.get_debuff_count(0), me.crash_fist_stygian_night_stacks);
        const enemy = this.players[1];
        if (me.branch_break_acupressure_turns > 0) this.increase_idx_debuff(1, 'internal_injury', 1);
        for (const idx of [0, 1]) {
            if (this.players[idx].soul_wound_curse_formation_stacks > 0) {
                this.reduce_idx_x_by_c(idx, 'soul_wound_curse_formation_stacks', 1);
                this.increase_idx_debuff(1 - idx, 'internal_injury', 1);
            }
        }
        if (me.wood_spirit_spring_breeze_stacks > 0) {
            this.increase_idx_max_hp(0, 2);
            this.increase_idx_hp(0, 2);
        }
        if (me.apparition_confusion_stacks > 0) {
            this.reduce_my_hp(me.apparition_confusion_stacks);
        }
        if (me.face_isolation_stacks > 0) {
            this.increase_idx_debuff(0, "weaken", 1);
            me.face_isolation_stacks -= 1;
        }
        if (enemy.strike_vacuity_stacks > 0) {
            this.increase_idx_debuff(1, "flaw", 1);
            enemy.strike_vacuity_stacks -= 1;
        }
        this.do_fire_flame_blade();
        if (me.wood_thorn > 0) {
            this.reduce_idx_hp(1, me.wood_thorn);
            // 1.8.10 木刺吸取按普通回血封顶，溢出只经已有的溢出类效果处理。
            if (!me.replay1810 && me.wood_thorn + me.hp > me.max_hp) {
                this.increase_idx_max_hp(0, me.wood_thorn);
            }
            this.increase_idx_hp(0, me.wood_thorn);
        }
        if (me.dream_wood_spirit_formation_attack_steal_hp_stacks > 0) {
            me.dream_wood_spirit_formation_attack_steal_hp_stacks -= 1;
            this.reduce_idx_hp(1, 1);
            this.increase_idx_hp(0, 1);
        }
        this.deal_damage_inner(dmg, true, 0, is_extra, intrinsic_smash_def);
        // 受到攻击后触发，不能提前改变本次伤害前的状态。
        if (enemy.repel_citta_dharma_stacks > 0) {
            const repel_dmg = enemy.repel_citta_dharma_stacks;
            this.deal_damage_inner(repel_dmg, false, 1);
        }
        if (me.throw_petals_stacks > 0) {
            const amt = me.throw_petals_stacks;
            this.increase_idx_debuff(1, "internal_injury", amt);
        }
        if (enemy.throw_petals_stacks > 0) {
            const amt = enemy.throw_petals_stacks;
            this.increase_idx_debuff(0, "internal_injury", amt);
        }
        if (enemy.counter_move_stacks > 0 &&
            enemy.stance === STICK_STANCE) {
            this.deal_damage_inner(6, false, 1);
        }
    }
    if_cloud_hit() {
        if(this.players[0].ancient_knowledge)return true;
        if (hasHundred(this.players[0],11001)) return true;
        return (this.players[0].cloud_sword_chain_count > 0
            || this.players[0].cloud_sea > 0
            || this.players[0].endurance_as_cloud_sea_stacks > 0
        );
    }
    if_fist_stance() {
        return this.players[0].stance === FIST_STANCE;
    }
    if_stick_stance() {
        return this.players[0].stance === STICK_STANCE;
    }
    switch_stance() {
        const p=this.players[0];
        if (hasStrategy(p,335)) {
            p.stance=STICK_STANCE;
            if(hasHundred(p,7111))this.physique(3);
            else{p.max_force++;this.increase_idx_force(0,1);}
            this.increase_idx_def(0,3);return;
        }
        const previous=p.stance;p.stance=-p.stance;
        if (p.stance===previous) return;
        if (hasStrategy(p,349)) this.deal_damage(hasHundred(p,7113)?5:3);
        if (hasStrategy(p,429)) this.add_c_of_x(1,p.stance===FIST_STANCE?'force':'increase_atk');
    }
    if_injured() {
        return this.players[0].this_atk_injured;
    }
    def(amt) {
        this.increase_idx_def(0, amt);
    }
    qi(amt) {
        this.increase_idx_qi(0, amt);
    }
    sword_intent(amt) {
        this.increase_idx_x_by_c(0, "sword_intent", amt);
    }
    atk_without_sword_intent(amt) {
        // 只隔离这一段攻击；不清零剑意，也不污染后续攻击、复制和追击。
        const me = this.players[0], previous = me.ignore_sword_intent;
        me.ignore_sword_intent = true;
        try { this.atk(amt); }
        finally { me.ignore_sword_intent = previous; }
    }
    gain_ignore_def(amt) {
        this.increase_idx_x_by_c(0, "ignore_def", amt);
    }
    regain_sword_intent() {
        this.players[0].sword_intent_to_regain += this.players[0].sword_intent_to_lose;
    }
    do_sword_intent_end_of_card() {
        const me = this.players[0];
        if (me.sword_intent_to_lose > 0) {
            if (me.sword_intent_flow_stacks > 0) {
                this.reduce_idx_x_by_c(0, "sword_intent_flow_stacks", 1);
            } else
            {
                this.reduce_idx_x_by_c(0, "sword_intent", me.sword_intent_to_lose);
            }
        }
        if (me.sword_intent_to_regain > 0) {
            this.increase_idx_x_by_c(0, "sword_intent", me.sword_intent_to_regain);
        }
    }
    for_each_x_reduce_c_pct_y(x, c, y) {
        let to_lose = Math.ceil(this.players[0][x] * c / 100);
        to_lose = Math.max(0, to_lose);
        this.reduce_idx_x_by_c(0, y, to_lose);
    }
    for_each_idx_x_add_idx_c_pct_y(idx_a, x, idx_b, c, y) {
        let amt_x = 0;
        if (x === "debuff") {
            amt_x = this.get_debuff_count(idx_a);
        } else {
            amt_x = this.players[idx_a][x];
        }
        const to_gain = Math.floor(amt_x * c / 100);
        this.increase_idx_x_by_c(idx_b, y, to_gain);
    }
    for_each_x_add_c_pct_y(x, c, y) {
        let amt_x = 0;
        if (x === "debuff") {
            amt_x = this.get_debuff_count(0);
        } else {
            amt_x = this.players[0][x];
        }
        const to_gain = Math.floor(amt_x * c / 100);
        this.increase_idx_x_by_c(0, y, to_gain);
    }
    for_each_x_add_c_pct_y_up_to_d(x, c, y, d) {
        const to_gain = Math.min(d, Math.floor(this.players[0][x] * c / 100));
        this.increase_idx_x_by_c(0, y, to_gain);
    }
    for_each_x_add_c_y(x, c, y) {
        let amt_x = 0;
        if (x === "debuff") {
            amt_x = this.get_debuff_count(0);
        } else {
            amt_x = this.players[0][x];
        }
        const to_gain = c * amt_x;
        this.increase_idx_x_by_c(0, y, to_gain);
    }
    for_each_x_add_y(x, y) {
        let amt_x = 0;
        if (x === "debuff") {
            amt_x = this.get_debuff_count(0);
        } else {
            amt_x = this.players[0][x];
        }
        this.increase_idx_x_by_c(0, y, amt_x);
    }
    add_my_x_to_enemy_y(x, y) {
        this.increase_idx_x_by_c(1, y, this.players[0][x]);
    }
    exhaust_x(x) {
        const reduce_amt = this.players[0][x];
        this.reduce_idx_x_by_c(0, x, reduce_amt);
        return reduce_amt;
    }
    exhaust_x_to_add_y(x, y) {
        const reduce_amt = this.players[0][x];
        const gain_amt = reduce_amt;
        this.reduce_idx_x_by_c(0, x, reduce_amt);
        this.increase_idx_x_by_c(0, y, gain_amt);
    }
    exhaust_x_to_add_c_y(x, c, y) {
        const reduce_amt = this.players[0][x];
        const gain_amt = reduce_amt * c;
        this.reduce_idx_x_by_c(0, x, reduce_amt);
        this.increase_idx_x_by_c(0, y, gain_amt);
    }
    heal(amt) {
        this.increase_idx_hp(0, amt);
    }
    next_turn_def(amt) {
        this.increase_idx_x_by_c(0, "next_turn_def", amt);
    }
    chase() {
        this.increase_idx_x_by_c(0, "this_card_chases", 1);
    }
    reduce_enemy_c_of_x(c, x) {
        this.reduce_idx_x_by_c(1, x, c);
    }
    reduce_enemy_x_by_c_pct_enemy_y(x, c, y) {
        const to_lose = Math.ceil(this.players[1][y] * c / 100);
        this.reduce_idx_x_by_c(1, x, to_lose);
    }
    reduce_enemy_x_by_enemy_y(x, y) {
        this.reduce_idx_x_by_c(1, x, this.players[1][y]);
    }
    add_enemy_c_of_x(c, x) {
        this.increase_idx_x_by_c(1, x, c);
    }
    continuous() {
        if (this.players[0].trigger_depth === 1) {
            this.players[0].can_play[this.players[0].currently_playing_card_idx] = false;
            this.players[0].has_played_continuous_card = true;
        }
    }
    consumption() {
        if (this.players[0].trigger_depth === 1) {
            this.players[0].can_play[this.players[0].currently_playing_card_idx] = false;
        }
    }
    exhaust() {
        if (this.players[0].trigger_depth === 1) {
            this.players[0].can_play[this.players[0].currently_playing_card_idx] = false;
        }
    }
    add_c_of_x(c, x) {
        this.increase_idx_x_by_c(0, x, c);
    }
    reduce_c_of_x(c, x) {
        this.reduce_idx_x_by_c(0, x, c, x === 'qi' || x === 'hexagram');
    }
    for_each_x_up_to_c_add_y(x, c, y) {
        let amt_to_add = Math.min(c, this.players[0][x]);
        this.add_c_of_x(amt_to_add, y);
    }
    retrigger_previous_sword_formation() {
        const me = this.players[0];
        const my_usch = me.unrestrained_sword_clear_heart_stacks;
        me.unrestrained_sword_clear_heart_stacks = 0;
        const my_mls = me.m_light_sword_stacks;
        me.m_light_sword_stacks = 0;
        const my_idx = me.currently_triggering_card_idx;
        const step = -me.card_play_direction;
        let idx = my_idx + step;
        while (idx >= 0 && idx < me.cards.length) {
            const card_id = me.cards[idx];
            if (this.is_sword_formation(card_id)) {
                this.log("retriggering " + format_card(card_id));
                this.trigger_card(card_id, idx);
                return;
            }
            idx += step;
        }
        me.unrestrained_sword_clear_heart_stacks = my_usch;
        me.m_light_sword_stacks = my_mls;
    }
    retrigger_next_opening(step_multiplier, n_cards, reps_per_card) {
        const my_idx = this.players[0].currently_triggering_card_idx;
        const step = this.players[0].card_play_direction * step_multiplier;
        let idx = my_idx + step;
        while (idx >= 0 && idx < this.players[0].cards.length && n_cards > 0) {
            const card_id = this.players[0].cards[idx];
            const opening = swogi[card_id].opening;
            if (opening !== undefined) {
                n_cards -= 1;
                for (let i=0; i<reps_per_card; i++) {
                    // 用户确认：重触厄劫仍按厄劫原格定位，不借用天星所在格。
                    this.do_opening(idx);
                }
            }
            idx += step;
        }
    }
    // 用户指定：按最终清除结果的联合概率取众数，仍只执行一场战斗。
    // 游戏本身仍有随机性；全清或仅一种负面时才不标记随机结果。
    reduce_idx_random_debuff_by_c_n_times(idx, c, n) {
        const me = this.players[idx];
        if (n <= 0 || c <= 0) return 0;
        const counts = DEBUFF_NAMES.map(key => me[key]);
        const necessary = counts.reduce((sum,value) => sum + Math.ceil(value / c), 0);
        if (necessary > n && counts.filter(value => value > 0).length > 1) this.used_randomness = true;
        const probe = this.pilotRemoval?.owner === me ? this.pilotRemoval : null;
        const hits = mostLikelyDebuffRemoval(counts, c, n, probe);
        let removed = 0;
        for (let i = 0; i < hits.length; i++) for (let j = 0; j < hits[i]; j++) {
            removed += Math.min(c, me[DEBUFF_NAMES[i]]);
            // 保留逐次减层的冥、清负面锻体等交互，不直接覆盖状态。
            this.reduce_idx_x_by_c(idx, DEBUFF_NAMES[i], c);
        }
        return removed;
    }
    reduce_random_debuff_by_c_n_times(c, n) {
        this.reduce_idx_random_debuff_by_c_n_times(0, c, n);
    }
    transfer_random_debuff() {
        let my_debuff_names = [];
        const me = this.players[0];
        for (let i=0; i<DEBUFF_NAMES.length; i++) {
            if (me[DEBUFF_NAMES[i]] > 0) {
                my_debuff_names.push(DEBUFF_NAMES[i]);
            }
        }
        if (my_debuff_names.length === 0) {
            return;
        }
        if (my_debuff_names.length > 1) {
            this.used_randomness = true;
        }
        let debuff_idx = Math.floor(this.random() * my_debuff_names.length);
        let debuff_name = my_debuff_names[debuff_idx];
        this.reduce_idx_x_by_c(0, debuff_name, 1);
        this.increase_idx_debuff(1, debuff_name, 1);
    }
    is_fake_unrestrained_sword(card_id) {
        let ret = false;
        const me = this.players[0];
        ret ||= (me.unrestrained_sword_clear_heart_stacks > 0);
        ret ||= (me.quench_of_sword_heart_unrestrained_stacks > 0 &&
            swogi[card_id].name === "Clear Heart Sword Embryo");
        ret ||= (me.m_light_sword_stacks > 0);
        if (me.chengyuns_fusion_style_stacks > 0) {
            const card_id_without_level = card_id.substring(0, card_id.length - 1);
            ret ||= me.swordplay_talent_cards.includes(card_id_without_level);
        }
        return ret;
    }
    is_fake_cloud_sword(card_id) {
        let ret = false;
        const me = this.players[0];
        ret ||= (swogi[card_id].name === "Clear Heart Sword Embryo" &&
            me.quench_of_sword_heart_cloud_stacks > 0)
        ret ||= (swogi[card_id].marking === "fm" &&
            me.cloud_sword_endless_stacks > 0);
        ret ||= (me.m_light_sword_stacks > 0);
        if (me.chengyuns_fusion_style_stacks > 0) {
            const card_id_without_level = card_id.substring(0, card_id.length - 1);
            ret ||= me.swordplay_talent_cards.includes(card_id_without_level);
        }
        return ret;
    }
    ignore_weaken() {
        this.players[0].ignore_weaken = true;
    }
    ignore_decrease_atk() {
        this.players[0].ignore_decrease_atk = true;
    }
    check_for_death() {
        const me = this.players[0];
        const enemy = this.players[1];
        let me_revived = this.check_idx_for_revive(0);
        let enemy_revived = this.check_idx_for_revive(1);
        while (me_revived || enemy_revived) {
            me_revived = this.check_idx_for_revive(0);
            enemy_revived = this.check_idx_for_revive(1);
        }
        if (this.check_last_stand(0) && me.hp <= enemy.hp) {
            return false;
        }
        if (this.check_last_stand(1) && enemy.hp <= me.hp) {
            return false;
        }
        if (me.hp <= 0 || enemy.hp <= 0) {
            this.game_over = true;
            return true;
        }
        return false;
    }
    check_last_stand(idx) {
        const me = this.players[idx];
        if (me.hp <= 0 && me.can_last_stand > 0) {
            this.set_idx_c_of_x(idx, 0, "can_last_stand");
            this.increase_idx_x_by_c(idx, "not_dead_yet", 1);
        }
        return me.not_dead_yet > 0;
    }
    check_idx_for_revive(idx) {
        const me = this.players[idx];
        let ret = false;
        if(me.hp<=0&&!me.got_void_split_speared&&hasHundred(me,30017)&&strategyOnce(me,'焰魂归复')){
            me.max_hp=me.hp=5;return true;
        }
        if (me.hp <= 0 && me.pangu_axe_stacks > 0) {
            const stacks = me.pangu_axe_stacks;
            me.destiny -= stacks;
            me.pangu_axe_stacks = 0;
            this.log("pangu axe: reduced player " + idx + " destiny by " + stacks + " to " + me.destiny);
        }
        if (me.got_void_split_speared) {
            this.log("player " + idx + " has died of void split spearing");
            return ret;
        }
        if (me.hp<=0&&hasStrategy(me,436)&&strategyOnce(me,'seven_star_revive')) {
            const amount=(me.star_power+me.hexagram)*3;
            this.reduce_idx_x_by_c(idx,'star_power',me.star_power);
            this.reduce_idx_x_by_c(idx,'hexagram',me.hexagram);
            this.increase_idx_max_hp(idx,amount);this.increase_idx_hp(idx,amount);
            if (me.hp>0) {me.just_revived=true;ret=true;}
        }
        if (me.hp <= 0 && me.flame_soul_rebirth_stacks > 0) {
            this.reduce_idx_x_by_c(idx, "flame_soul_rebirth_stacks", 1);
            me.max_hp = 15;
            me.hp = 15;
            this.log("player " + idx + " revived via flame soul rebirth, max_hp and hp are now 15");
            me.just_revived = true;
            ret = true;
        }
        if (me.hp <= 0 && me.ashes_phoenix_stacks > 0) {
            const amt = me.ashes_phoenix_stacks;
            this.reduce_idx_x_by_c(idx, "ashes_phoenix_stacks", amt);
            const heal_amt = amt - me.hp;
            this.increase_idx_max_hp(idx, amt);
            this.increase_idx_hp(idx, heal_amt);
            me.just_revived = true;
            ret = true;
        }
        if (me.hp <= 0 && me.heavenly_maiden_white_jade_ring_stacks > 0) {
            this.reduce_idx_x_by_c(idx, "heavenly_maiden_white_jade_ring_stacks", 1);
            const heal_amt = 64 - me.hp;
            this.increase_idx_hp(idx, heal_amt);
            me.just_revived = true;
            ret = true;
        }
        // TODO: hexagram revive sigil
        return ret;
    }
    set_c_up_to_x(c, x) {
        const current_value = this.players[0][x];
        if (current_value < c) {
            this.increase_idx_x_by_c(0, x, c - current_value);
        }
    }
    set_enemy_c_up_to_x(c, x) {
        const current_value = this.players[1][x];
        if (current_value < c) {
            this.increase_idx_x_by_c(1, x, c - current_value);
        }
    }
    set_c_of_x(c, x) {
        const current_value = this.players[0][x];
        if (current_value > c) {
            this.reduce_idx_x_by_c(0, x, current_value - c);
        } else if (current_value < c) {
            this.increase_idx_x_by_c(0, x, c - current_value);
        }
    }
    set_idx_c_of_x(idx, c, x) {
        const current_value = this.players[idx][x];
        if (current_value > c) {
            this.reduce_idx_x_by_c(idx, x, current_value - c);
        } else if (current_value < c) {
            this.increase_idx_x_by_c(idx, x, c - current_value);
        }
    }
    trigger_hexagram(idx) {
        const p = this.players[idx];
        if(!p.hexagram&&p.qi>0&&hasHundred(p,31014)&&!(p.batch.star_payment&&p.star_power>0)){
            this.reduce_idx_x_by_c(idx,'qi',1);this.increase_idx_hexagram(idx,p.round_number>=13?2:1);
        }
        if (p.hexagram > 0 || p.batch.star_payment && p.star_power > 0) {
            this.reduce_idx_x_by_c(idx, "hexagram", 1, true);
            this.increase_idx_x_by_c(idx, "triggered_hexagram_count", 1);
            return true;
        }
        return false;
    }
    rand_range(lo_inclusive, hi_inclusive) {
        if (this.trigger_hexagram(0)) {
            return hi_inclusive;
        }
        this.used_randomness = true;
        const extent = hi_inclusive - lo_inclusive + 1;
        return lo_inclusive + Math.floor(this.random() * extent);
    }
    do_chord_in_tune_thing() {
        if (this.players[0].has_played_musician_card > 0) {
            this.chase();
            return;
        }
        const next_idx = this.get_next_playable_idx(this.players[0].currently_playing_card_idx);
        const next_id = this.players[0].cards[next_idx];
        if (swogi[next_id].marking === "mu") {
            this.chase();
        }
    }
    trigger_random_sect_card(level) {
        // 用户确认：只使用自身门派的同等级常规牌。
        const sect = this.players[0].character.slice(0, 2);
        const prefix = { sw: '11', he: '12', fe: '13', dx: '14' }[sect];
        if (!prefix) throw new Error('随机门派牌需要明确角色或门派');
        this.trigger_random_database_card(level, s => s.engine_id.startsWith(prefix));
    }
    trigger_random_unrestrained_card(level) {
        this.trigger_random_database_card(level, s => s.engine_id.startsWith('11') && swogi[s.engine_id].is_unrestrained_sword);
    }
    trigger_random_database_card(level, predicate) {
        const candidates = [...new Set(stages.filter(s => s.engine_id && s.stage === `等级 ${level}` &&
            s.layer !== '赛季' && predicate(s)).map(s => s.engine_id))];
        if (!candidates.length) throw new Error('随机牌池为空，不能静默忽略效果');
        const id = candidates[this.random_int(candidates.length)];
        this.trigger_card(id, this.players[0].currently_triggering_card_idx);
    }
    copy_next_card_to_hand(level) {
        const me = this.players[0];
        if (!me.side_job) throw new Error('镜像鲛珠需要明确副职，不能默认拥有目标牌的副职');
        const id = me.cards[this.get_next_idx(me.currently_triggering_card_idx)];
        const card = swogi[id];
        if (card.marking !== me.character.slice(0, 2) && card.marking !== me.side_job) return;
        // 梦牌没有普通等级，用户确认复制时保持原境界。
        const copy = id.startsWith('D') ? id : id.slice(0, -1) + Math.min(level, 2);
        if (!swogi[copy]) throw new Error(`镜像鲛珠的复制阶段不存在：${copy}`);
        me.hand_cards.push(copy);
        me.hand_count += 1;
        if (swogi[copy].is_cloud_sword) me.cloud_sword_hand_count += 1;
        this.reduce_c_of_x(1, 'cultivation');
    }
    do_endless_crash(upgrade_level) {
        this.used_randomness = true;
        const arr = CRASH_FIST_CARDS[upgrade_level];
        const playing_idx = this.players[0].currently_playing_card_idx;
        for (let i=0; i<5; i++) {
            const crash_idx = Math.floor(this.random() * arr.length);
            const card_id = arr[crash_idx];
            this.log("triggering " + format_card(card_id));
            this.trigger_card(card_id, playing_idx);
        }
    }
    do_clear_heart() {
        const ult = (0
            + this.players[0].quench_of_sword_heart_ultimate_stacks
        );
        const me = this.players[0];
        const rounds = Math.max(0, me.round_number - 1);
        const growth = me.swordsmith_stacks > 0 ? (me.heavenly_swordsmith_stacks > 0 ? rounds * 2 :
            me.earth_fire_sword_heart_stacks > 0 ? rounds : Math.min(rounds, 18)) : 0;
        // 当前协议累计值已包含天衍选择后的成长，不能追溯翻倍。
        let first_atk_damage = 7 + (me.clear_heart_sword_growth ?? growth) + me.earth_fire_sword_heart_stacks * 2;
        if (hasStrategy(me,323)) first_atk_damage += hasHundred(me,7012)?4:2;
        first_atk_damage += 3 * this.players[0].blade_forging_sharpness_stacks;
        first_atk_damage -= 2 * this.players[0].blade_forging_stable_stacks;
        first_atk_damage -= 2 * this.players[0].sword_pattern_carving_intense_stacks;
        first_atk_damage += 3 * this.players[0].quench_of_sword_heart_unrestrained_stacks;
        first_atk_damage -= 7 * this.players[0].quench_of_sword_heart_cloud_stacks;
        first_atk_damage += ult;
        // do the first atk
        this.atk(first_atk_damage);
        // gain def from blade_forging_stable
        const blade_forging_stable_def = 9 + ult;
        for (let i=0; i<this.players[0].blade_forging_stable_stacks; i++) {
            this.increase_idx_def(0, blade_forging_stable_def);
        }
        // attack for chain_attack
        const chain_attack_atk = 6 + ult;
        for (let i=0; i<this.players[0].sword_pattern_carving_chain_attack_stacks; i++) {
            this.atk(chain_attack_atk);
        }
        // gain increase_atk from charge
        const charge_increase_atk = 1 + ult;
        for (let i=0; i<this.players[0].sword_pattern_carving_charge_stacks; i++) {
            this.increase_idx_x_by_c(0, "increase_atk", charge_increase_atk);
        }
        // gain sword_intent from intense
        const intense_sword_intent = 4 + ult;
        for (let i=0; i<this.players[0].sword_pattern_carving_intense_stacks; i++) {
            this.increase_idx_x_by_c(0, "sword_intent", intense_sword_intent);
        }
        // gain qi from spiritage
        const spiritage_qi = 2 + ult;
        for (let i=0; i<this.players[0].qi_forging_spiritage_stacks; i++) {
            this.increase_idx_qi(0, spiritage_qi);
        }
        // gain def from spiritstat
        const spiritstat_def = 3 + ult;
        for (let i=0; i<this.players[0].qi_forging_spiritstat_stacks; i++) {
            this.for_each_x_add_c_y("qi", spiritstat_def, "def");
        }
        // pay qi to make attacks from spiritual_power
        const spiritual_power_qi_cost = 1 + ult;
        const spiritual_power_rep = 2 + ult;
        const spiritual_power_atk = 4 + ult;
        for (let i=0; i<this.players[0].qi_forging_spiritual_power_stacks; i++) {
            if (this.players[0].qi >= spiritual_power_qi_cost) {
                this.reduce_c_of_x(spiritual_power_qi_cost, "qi");
                for (let j=0; j<spiritual_power_rep; j++) {
                    this.atk(spiritual_power_atk);
                }
            }
        }
        // next card counts as unrestrained sword if we picked unrestrained
        if (this.players[0].quench_of_sword_heart_unrestrained_stacks > 0) {
            this.players[0].unrestrained_sword_clear_heart_stacks += this.players[0].quench_of_sword_heart_unrestrained_stacks + 1;
        }
        // next cloud sword chases if we picked cloud
        this.players[0].cloud_sword_clear_heart_stacks += this.players[0].quench_of_sword_heart_cloud_stacks;
        this.increase_idx_qi(0, me.temper_sword_qi_stacks);
        this.add_c_of_x(2 * me.temper_sword_sword_qi_stacks, 'sword_qi');
        if (me.temper_sword_cleanse_stacks > 0) for (const name of DEBUFF_NAMES) this.reduce_c_of_x(2, name);
        this.add_c_of_x(2 * me.temper_sword_water_moon_stacks, 'moon_water_sword_formation_stacks');
        if (me.temper_sword_cloud_sea_stacks > 0) {
            this.add_c_of_x(5, 'cloud_sea');
            this.add_c_of_x(1, 'cloud_sword_chain_count');
            this.add_c_of_x(1, 'cloud_sword_used_count');
        }
        if (me.sword_qi_mastery_stacks > 0) {
            this.add_c_of_x(this.exhaust_x('qi'), 'sword_qi');
            this.deal_damage(me.sword_qi);
        }
    }
    do_clear_heart_sword_formation(def_amt) {
        const me = this.players[0];
        // Base DEF (2/7/12)
        this.increase_idx_def(0, def_amt);
        // Sword Pattern - Chain Attack: additional 5 ATK
        const chain_attack_atk = 6;
        for (let i=0; i<me.sword_pattern_carving_chain_attack_stacks; i++) {
            this.atk(chain_attack_atk);
        }
        // Sword Pattern - Charge: +1 Increase ATK
        const charge_increase_atk = 1;
        for (let i=0; i<me.sword_pattern_carving_charge_stacks; i++) {
            this.increase_idx_x_by_c(0, "increase_atk", charge_increase_atk);
        }
        // Sword Pattern - Intense: +4 Sword Intent (no ATK to reduce)
        const intense_sword_intent = 4;
        for (let i=0; i<me.sword_pattern_carving_intense_stacks; i++) {
            this.increase_idx_x_by_c(0, "sword_intent", intense_sword_intent);
        }
        // Qi Forging - Spiritage: Qi+2
        const spiritage_qi = 2;
        for (let i=0; i<me.qi_forging_spiritage_stacks; i++) {
            this.increase_idx_qi(0, spiritage_qi);
        }
        // Qi Forging - Spiritstat: 3 DEF per Qi
        const spiritstat_def = 3;
        for (let i=0; i<me.qi_forging_spiritstat_stacks; i++) {
            this.for_each_x_add_c_y("qi", spiritstat_def, "def");
        }
        // Qi Forging - Spiritual Power: cost 1 Qi for 2x4 ATK
        const spiritual_power_qi_cost = 1;
        const spiritual_power_rep = 2;
        const spiritual_power_atk = 4;
        for (let i=0; i<me.qi_forging_spiritual_power_stacks; i++) {
            if (me.qi >= spiritual_power_qi_cost) {
                this.reduce_c_of_x(spiritual_power_qi_cost, "qi");
                for (let j=0; j<spiritual_power_rep; j++) {
                    this.atk(spiritual_power_atk);
                }
            }
        }
        // Chase if 4+ sword formations in deck (including this card)
        if (this.sword_formation_deck_count(4, -1) >= 4) {
            this.chase();
        }
    }
    activate_wood_spirit() {
        this.add_c_of_x(1, "activate_wood_spirit_stacks");
    }
    activate_fire_spirit() {
        this.add_c_of_x(1, "activate_fire_spirit_stacks");
    }
    activate_earth_spirit() {
        this.add_c_of_x(1, "activate_earth_spirit_stacks");
    }
    activate_metal_spirit() {
        this.add_c_of_x(1, "activate_metal_spirit_stacks");
    }
    activate_water_spirit() {
        this.add_c_of_x(1, "activate_water_spirit_stacks");
    }
    if_wood_spirit() {
        if(this.players[0].elements_united)return true;
        if (this.players[0].ancient_knowledge||hasHundred(this.players[0],11003)) return true;
        const me = this.players[0];
        if (me.cards.includes("D13044") || me.cards.includes("D13045")) { return true; }
        if (me.activate_wood_spirit_stacks > 0) {
            return true;
        }
        const card_id = me.last_card_id;
        const card = swogi[card_id];
        return card.is_wood_spirit || this.cards_have_generating_interaction(card_id, "131011");
    }
    if_fire_spirit() {
        if(this.players[0].elements_united)return true;
        if (this.players[0].ancient_knowledge||hasHundred(this.players[0],11003)) return true;
        const me = this.players[0];
        if (me.cards.includes("D13044") || me.cards.includes("D13045")) { return true; }
        if (me.activate_fire_spirit_stacks > 0) {
            return true;
        }
        const card_id = me.last_card_id;
        const card = swogi[card_id];
        return card.is_fire_spirit || this.cards_have_generating_interaction(card_id, "131031");
    }
    if_earth_spirit() {
        if(this.players[0].elements_united)return true;
        if (this.players[0].ancient_knowledge||hasHundred(this.players[0],11003)) return true;
        const me = this.players[0];
        if (me.cards.includes("D13044") || me.cards.includes("D13045")) { return true; }
        if (me.activate_earth_spirit_stacks > 0) {
            return true;
        }
        const card_id = me.last_card_id;
        const card = swogi[card_id];
        return card.is_earth_spirit || this.cards_have_generating_interaction(card_id, "131051");
    }
    if_metal_spirit() {
        if(this.players[0].elements_united)return true;
        if (this.players[0].ancient_knowledge||hasHundred(this.players[0],11003)) return true;
        const me = this.players[0];
        if (me.cards.includes("D13044") || me.cards.includes("D13045")) { return true; }
        if (me.activate_metal_spirit_stacks > 0) {
            return true;
        }
        const card_id = me.last_card_id;
        const card = swogi[card_id];
        return card.is_metal_spirit || this.cards_have_generating_interaction(card_id, "131071");
    }
    if_water_spirit() {
        if(this.players[0].elements_united)return true;
        if (this.players[0].ancient_knowledge||hasHundred(this.players[0],11003)) return true;
        const me = this.players[0];
        if (me.cards.includes("D13044") || me.cards.includes("D13045")) { return true; }
        if (me.activate_water_spirit_stacks > 0) {
            return true;
        }
        const card_id = me.last_card_id;
        const card = swogi[card_id];
        return card.is_water_spirit || this.cards_have_generating_interaction(card_id, "131091");
    }
    do_earth_spirit_landslide(base_atk, def_multiplier) {
        let atk = base_atk;
        if (this.if_earth_spirit()) {
            const def_reduction = Math.ceil(this.players[0].def * 0.5);
            atk += def_reduction * def_multiplier;
            this.log("landslide: " + def_reduction + " def reduction");
            this.reduce_c_of_x(def_reduction, "def");
        }
        this.atk(atk);
    }
    if_played_continuous() {
        return this.players[0].has_played_continuous_card;
    }
    do_ultimate_world_formation(chases) {
        chases += this.get_n_different_five_elements(0);
        this.increase_idx_x_by_c(0, "ultimate_world_formation_stacks", chases);
    }
    if_star_point() {
        const me = this.players[0];
        return me.is_star_point[me.currently_playing_card_idx];
    }
    do_polaris_citta_dharma(star_power) {
        if (this.players[0].currently_playing_card_idx === 0) {
            star_power += 1;
        }
        this.increase_idx_star_power(0, star_power);
        for (let i = 0; i < this.players[0].is_star_point.length; i++) {
            this.players[0].is_star_point[i] = true;
        }
    }
    do_propitious_omen(amt) {
        const max_amt = Math.max(this.players[0].star_power, this.players[0].qi, this.players[0].hexagram);
        if (this.players[0].qi === max_amt) {
            this.add_c_of_x(amt, "qi");
        } else if (this.players[0].hexagram === max_amt) {
            this.add_c_of_x(amt, "hexagram");
        } else {
            this.add_c_of_x(amt, "star_power");
        }
    }
    if_c_pct(c) {
        if (this.trigger_hexagram(0)) {
            return true;
        }
        this.used_randomness = true;
        return this.random() < c / 100;
    }
    do_fire_spirit_blazing_praerie(amt) {
        const enemy = this.players[1];
        const desired_max_hp = enemy.hp - amt;
        const reduce_amt = Math.max(0, enemy.max_hp - desired_max_hp);
        this.reduce_idx_max_hp(1, reduce_amt);
    }
    for_each_x_reduce_enemy_c_y(x, c, y) {
        let to_lose = this.players[0][x] * c;
        this.reduce_enemy_c_of_x(to_lose, y);
    }
    if_post_action() {
        let can_post_action = false;
        if (this.players[0].strategy_counts.forced_post_current) return true;
        const p=this.players[0];
        if(hasHundred(p,31019)&&!p.can_post_action[p.currently_playing_card_idx]&&!p.preemptive_strike_stacks){
            if(p.star_post_slot!=null&&p.star_post_slot===p.currently_playing_card_idx)return true;
            if(p.star_power>0){this.reduce_c_of_x(1,'star_power');p.star_post_slot=p.currently_playing_card_idx;return true;}
        }
        if (this.players[0].can_post_action[this.players[0].currently_playing_card_idx]) {
            can_post_action = true;
        }
        else if (this.players[0].preemptive_strike_stacks > 0) {
            can_post_action = true;
        }
        else if (this.players[0].act_underhand_stacks > 0) {
            can_post_action = this.if_c_pct(1);
        }
        return can_post_action;
    }
    physique(amt) {
        this.increase_idx_physique(0, amt);
    }
    set_x_down_to_c(x, c) {
        if (this.players[0][x] > c) {
            this.reduce_idx_x_by_c(0, x, this.players[0][x] - c);
        }
    }
    set_x_up_to_c(x, c) {
        if (this.players[0][x] < c) {
            this.increase_idx_x_by_c(0, x, c - this.players[0][x]);
        }
    }
    do_echo_formation_thing(upgrade_amt) {
        const first_slot_id = this.players[0].cards[0];
        if (swogi[first_slot_id].is_continuous) {
            let new_card_id = first_slot_id;
            if (!first_slot_id.startsWith("D")) {
                const existing_upgrade_level = first_slot_id.substring(first_slot_id.length-1);
                const new_upgrade_level = Math.min(3, parseInt(existing_upgrade_level) + upgrade_amt);
                new_card_id = first_slot_id.substring(0, first_slot_id.length-1) + new_upgrade_level;
            }
            this.log("triggering " + format_card(new_card_id));
            this.trigger_card(new_card_id, this.players[0].currently_playing_card_idx);
        }
    }
    become_star_point(amt) {
        const me = this.players[0];
        let qi_amt = 0;
        let idx = me.currently_playing_card_idx;
        for (let i=0; i<amt; i++) {
            idx = this.get_next_idx(idx);
            if (me.is_star_point[idx]) {
                qi_amt += 1;
            } else {
                me.is_star_point[idx] = true;
            }
        }
        this.add_c_of_x(qi_amt, "qi");
    }
    cards_have_generating_interaction(id1, id2) {
        if (id1 === undefined || id2 === undefined) {
            return false;
        }
        const c1 = swogi[id1];
        const c2 = swogi[id2];
        if (this.players[0].fire_spirit_generation_stacks > 0) {
            if (c1.is_fire_spirit) {
                return c2.is_wood_spirit || c2.is_earth_spirit || c2.is_metal_spirit || c2.is_water_spirit;
            }
            if (c2.is_fire_spirit) {
                return c1.is_wood_spirit || c1.is_earth_spirit || c1.is_metal_spirit || c1.is_water_spirit;
            }
        }
        if (c1.is_wood_spirit) {
            return c2.is_fire_spirit;
        }
        if (c1.is_fire_spirit) {
            return c2.is_earth_spirit;
        }
        if (c1.is_earth_spirit) {
            return c2.is_metal_spirit;
        }
        if (c1.is_metal_spirit) {
            return c2.is_water_spirit;
        }
        if (c1.is_water_spirit) {
            return c2.is_wood_spirit;
        }
        return false;
    }
    cards_have_overcoming_interaction(id1, id2) {
        for (let i=1; i<10; i+=2) {
            const mid = "1310" + i + "1";
            if (this.cards_have_generating_interaction(id1, mid) &&
                this.cards_have_generating_interaction(mid, id2)) {
                return true;
            }
        }
        return false;
    }
    activate_element_of_card(id) {
        let activated = false;
        const card = swogi[id];
        if (card.is_wood_spirit) {
            this.activate_wood_spirit();
            activated = true;
        }
        if (card.is_fire_spirit) {
            this.activate_fire_spirit();
            activated = true;
        }
        if (card.is_earth_spirit) {
            this.activate_earth_spirit();
            activated = true;
        }
        if (card.is_metal_spirit) {
            this.activate_metal_spirit();
            activated = true;
        }
        if (card.is_water_spirit) {
            this.activate_water_spirit();
            activated = true;
        }
        return activated;
    }
    do_five_elements_circulation(upgrade_level) {
        const me = this.players[0];
        let idx = me.currently_playing_card_idx;
        const prev_idx = this.get_prev_idx(idx);
        const next_idx = this.get_next_idx(idx);
        const prev_id = me.cards[prev_idx];
        const next_id = me.cards[next_idx];
        if (this.cards_have_generating_interaction(prev_id, next_id)) {
            this.activate_element_of_card(next_id);
            let new_id = next_id;
            if (!next_id.startsWith("D")) {
                const next_upgrade_level = parseInt(next_id.substring(next_id.length-1));
                upgrade_level = Math.min(upgrade_level, next_upgrade_level);
                new_id = next_id.substring(0, next_id.length-1) + upgrade_level;
            }
            this.log("triggering " + format_card(new_id));
            this.trigger_card(new_id, idx);
        }
    }
    do_m_five_elements_circulation(qi_amt, def_amt) {
        const me = this.players[0];
        let idx = me.currently_playing_card_idx;
        const prev_idx = this.get_prev_idx(idx);
        const next_idx = this.get_next_idx(idx);
        const prev_id = me.cards[prev_idx];
        const next_id = me.cards[next_idx];
        this.increase_idx_qi(0, qi_amt);
        if (this.cards_have_generating_interaction(prev_id, next_id) ||
            this.cards_have_generating_interaction(next_id, prev_id)) {
            this.activate_element_of_card(prev_id);
            this.activate_element_of_card(next_id);
            this.chase();
        }
        const activated = me.activate_wood_spirit_stacks +
                          me.activate_fire_spirit_stacks +
                          me.activate_earth_spirit_stacks +
                          me.activate_metal_spirit_stacks +
                          me.activate_water_spirit_stacks;
        this.increase_idx_def(0, def_amt * activated);
    }
    do_earth_spirit_dust() {
        let amt = this.players[0].max_hp - this.players[1].max_hp;
        amt = Math.abs(amt);
        amt = Math.floor(amt * 0.25);
        this.increase_idx_def(0, amt);
        this.increase_idx_x_by_c(0, "next_turn_def", amt);
    }
    do_frozen_blood_lotus(times) {
        for (let i=0; i<times; i++) {
            // 每段都按最新生命扣到至少 1。连锁结算中已濒死时既不扣血，也不能用负扣血复活。
            const amt = Math.min(10, this.players[0].hp - 1);
            if (amt <= 0) break;
            this.reduce_idx_x_by_c(0, "hp", amt);
        }
        this.increase_idx_x_by_c(0, "guard_up", times);
    }
    reverse_card_play_direction() {
        this.players[0].card_play_direction *= -1;
    }
    do_metal_spirit_charge(amt) {
        if (this.if_metal_spirit()) {
            amt += Math.floor(this.players[0].def / 4);
        }
        this.increase_idx_penetrate(0, amt);
    }
    idx_has_debuff(idx) {
        const me = this.players[idx];
        if (me.internal_injury > 0) return true;
        if (me.weaken > 0) return true;
        if (me.flaw > 0) return true;
        if (me.decrease_atk > 0) return true;
        if (me.entangle > 0) return true;
        if (me.wound > 0) return true;
        if (me.styx > 0) return true;
    }
    if_no_debuff() {
        return !this.idx_has_debuff(0);
    }
    if_enemy_has_debuff() {
        return this.idx_has_debuff(1);
    }
    do_qi_corrupting_sunflower() {
        const desired_qi_reduction = 3;
        const qi_reduction = Math.min(desired_qi_reduction, this.players[1].qi);
        const damage = (desired_qi_reduction - qi_reduction) * 5;
        this.reduce_idx_x_by_c(1, "qi", qi_reduction);
        if (damage > 0) {
            this.deal_damage(damage);
        }
    }
    do_qi_seeking_sunflower() {
        let amt = 4;
        if (this.players[0].qi > 0 || this.players[1].qi > 0) {
            amt += 2;
        }
        this.increase_idx_qi(0, amt);
    }
    reduce_enemy_max_hp(amt) {
        this.reduce_idx_x_by_c(1, "max_hp", amt);
    }
    def_rand_range(lo_inclusive, hi_inclusive) {
        const amt = this.rand_range(lo_inclusive, hi_inclusive);
        this.increase_idx_def(0, amt);
    }
    atk_rand_range(lo_inclusive, hi_inclusive) {
        const amt = this.rand_range(lo_inclusive, hi_inclusive);
        this.atk(amt);
    }
    reduce_enemy_max_hp_rand_range(lo_inclusive, hi_inclusive) {
        const amt = this.rand_range(lo_inclusive, hi_inclusive);
        this.reduce_enemy_max_hp(amt);
    }
    heal_rand_range(lo_inclusive, hi_inclusive) {
        const amt = this.rand_range(lo_inclusive, hi_inclusive);
        this.heal(amt);
    }
    deal_damage_rand_range(lo_inclusive, hi_inclusive) {
        const amt = this.rand_range(lo_inclusive, hi_inclusive);
        this.deal_damage(amt);
    }
    do_star_trail_divination(def, sp, qi, hp) {
        this.increase_idx_def(0, def);
        const amt = this.players[0].hexagram;
        this.reduce_c_of_x(amt, "hexagram");
        this.add_c_of_x(amt*sp, "star_power");
        this.add_c_of_x(amt*qi, "qi");
        this.heal(amt*hp);
    }
    do_thunder_and_lightning(hi_inclusive) {
        for (let i=0; i<2; i++) {
            const had_hexagram = this.players[0].hexagram > 0;
            this.atk_rand_range(1, hi_inclusive);
            if (had_hexagram) {
                this.increase_idx_qi(0, 1);
            }
        }
    }
    if_either_has_def() {
        return this.players[0].def > 0 || this.players[1].def > 0;
    }
    do_metal_spirit_rhythm_water(pen_gain_amt) {
        if (this.if_metal_spirit()) {
            this.increase_idx_penetrate(0, pen_gain_amt);
        }
        if (this.if_water_spirit()) {
            const amt = Math.ceil(this.players[0].penetrate / 2);
            this.reduce_c_of_x(amt, "penetrate");
            this.add_c_of_x(amt, "force_of_water");
        }
    }
    trigger_card_by_id(id) {
        this.trigger_card(id, this.players[0].currently_playing_card_idx);
    }
    do_fire_spirit_rhythm_earth(burn_amt, def_amt) {
        if (this.if_fire_spirit()) {
            this.reduce_enemy_hp(burn_amt);
            this.reduce_enemy_max_hp(burn_amt);
        }
        if (this.if_earth_spirit()) {
            def_amt += Math.floor(this.players[1].max_hp_lost / 2);
            this.increase_idx_def(0, def_amt);
        }
    }
    do_earth_spirit_rhythm_metal(def_amt) {
        if (this.if_earth_spirit()) {
            this.increase_idx_def(0, def_amt);
            def_amt = this.players[0].def;
            this.reduce_idx_def(0, def_amt);
            this.increase_idx_def(0, def_amt);
        }
        if (this.if_metal_spirit()) {
            const pen_amt = Math.floor(this.players[0].def_lost / 4);
            this.add_c_of_x(pen_amt, "penetrate");
        }
    }
    do_fire_spirit_burning_sky(atk_amt) {
        if (this.if_fire_spirit()) {
            atk_amt += Math.floor(this.players[1].max_hp_lost / 3);
        }
        for (let i=0; i<3; i++) {
            this.atk(atk_amt);
        }
    }
    do_wood_spirit_rhythm_fire(heal_amt) {
        if (this.if_wood_spirit()) {
            this.heal(heal_amt);
        }
        const hp_to_reduce = Math.ceil(this.players[0].hp / 2);
        if (this.if_fire_spirit()) {
            this.reduce_idx_hp(0, hp_to_reduce);
            this.atk(1 + hp_to_reduce);
        }
    }
    get_n_activated(me) {
        let activated = 0;
        if (me.activate_wood_spirit_stacks > 0) {
            activated += 1;
        }
        if (me.activate_fire_spirit_stacks > 0) {
            activated += 1;
        }
        if (me.activate_earth_spirit_stacks > 0) {
            activated += 1;
        }
        if (me.activate_metal_spirit_stacks > 0) {
            activated += 1;
        }
        if (me.activate_water_spirit_stacks > 0) {
            activated += 1;
        }
        return activated;
    }
    do_five_elements_escape(def) {
        this.increase_idx_def(0, def);
        const me = this.players[0];
        const activated = this.get_n_activated(me);
        if (activated >= 2) {
            this.chase();
        }
    }
    for_each_enemy_x_add_y(x, y) {
        let amt_x = 0;
        if (x === "debuff") {
            amt_x = this.get_debuff_count(1);
        } else {
            amt_x = this.players[1][x];
        }
        this.add_c_of_x(amt_x, y);
    }
    do_sun_and_moon_for_glory(atk_amt, multiplier) {
        const hp_diff = this.players[0].max_hp - this.players[1].max_hp;
        if (hp_diff > 0) {
            atk_amt += Math.floor(hp_diff * multiplier);
        }
        this.deal_damage(atk_amt);
    }
    add_enemy_rand_range_of_x(lo_inclusive, hi_inclusive, x) {
        const amt = this.rand_range(lo_inclusive, hi_inclusive);
        this.add_enemy_c_of_x(amt, x);
    }
    set_enemy_c_of_x(c, x) {
        const current_value = this.players[1][x];
        if (current_value > c) {
            this.reduce_enemy_c_of_x(current_value - c, x);
        } else if (current_value < c) {
            this.add_enemy_c_of_x(c - current_value, x);
        }
    }
    do_fury_thunder(flaw_amt) {
        if(hasHundred(this.players[0],7154)&&this.players[0].cards.filter(id=>swogi[id].is_astral_move).length>=3){
            this.qi(2);this.add_enemy_c_of_x(flaw_amt,'flaw');this.chase();return;
        }
        this.add_enemy_c_of_x(flaw_amt, "flaw");
        const me = this.players[0];
        for (let i = 0; i < me.cards.length; i++) {
            if (is_thunder(me.cards[i])) {
                this.chase();
                break;
            }
        }
    }
    do_overcome_with_each_other(qi_amt, def_amt) {
        this.increase_idx_qi(0, qi_amt);
        this.increase_idx_def(0, def_amt);
        const me = this.players[0];
        const prev_idx = this.get_prev_idx(me.currently_playing_card_idx);
        const next_idx = this.get_next_idx(me.currently_playing_card_idx);
        const prev_id = me.cards[prev_idx];
        const next_id = me.cards[next_idx];
        if (this.cards_have_overcoming_interaction(prev_id, next_id)) {
            this.activate_element_of_card(next_id);
            this.chase();
        }
    }
    do_ultimate_overcome_formation(idx) {
        const me = this.players[0];
        const amt = me.ultimate_overcome_formation_stacks;
        if (amt === 0) {
            return;
        }
        const card_id = me.cards[idx];
        const next_idx = this.get_next_idx(idx);
        const next_id = me.cards[next_idx];
        if (this.cards_have_overcoming_interaction(card_id, next_id)) {
            this.activate_element_of_card(next_id);
            this.increase_idx_qi(0, amt);
            this.increase_idx_def(0, amt * 2 + 2);
        }
    }
    activate_next_slots(n) {
        let idx = this.players[0].currently_triggering_card_idx;
        for (let i=0; i<n; i++) {
            idx = this.get_next_idx(idx);
            const id = this.players[0].cards[idx];
            this.activate_element_of_card(id);
        }
    }
    downgrade_enemy_card_or_deal_damage(dmg_amt) {
        const idx = this.players[0].currently_triggering_card_idx;
        if (!this.try_downgrade_card(1, idx)) {
            this.deal_damage(dmg_amt);
        }
    }
    is_unrestrained_sword(card_id) {
        const p = this.players[0];
        if(p.sword_flow?.has(strategyCard(card_id).name))return true;
        if (p.hundred_cloud_silence && Number(card_id.slice(-1))>=2) return true;
        const row=strategyCard(card_id);
        if (hasStrategy(p,319)&&swogi[card_id].marking==='mu' || hasStrategy(p,381)&&/击伤/.test(row.effect)
            || hasStrategy(p,322)&&/猫/.test(row.name) || (p.yeying_sword_formation||hasStrategy(p,108))&&row.name==='曳影剑阵') return true;
        if (p.batch.dual_active === card_id || p.batch.dual_remaining > 0 && p.cards[p.currently_playing_card_idx] === card_id) return true;
        const card = swogi[card_id];
        if (card.is_unrestrained_sword) {
            return true;
        }
        if (this.is_fake_unrestrained_sword(card_id)) {
            return true;
        }
        if (this.players[0].dragon_devours_clouds_stacks > 0) {
            if (card.is_cloud_sword) {
                return true;
            }
            if (this.is_fake_cloud_sword(card_id)) {
                return true;
            }
        }
        return false;
    }
    is_cloud_sword(card_id) {
        const p = this.players[0];
        if(p.birds_damage&&swogi[card_id]?.is_spirit_sword)return true;
        if ((p.yeying_sword_formation||hasStrategy(p,108))&&strategyCard(card_id).name==='曳影剑阵') return true;
        if (p.batch.dual_active === card_id || p.batch.dual_remaining > 0 && p.cards[p.currently_playing_card_idx] === card_id) return true;
        const card = swogi[card_id];
        if (card.is_cloud_sword) {
            return true;
        }
        if (this.is_fake_cloud_sword(card_id)) {
            return true;
        }
        if (this.players[0].dragon_devours_clouds_stacks > 0) {
            if (card.is_unrestrained_sword) {
                return true;
            }
            if (this.is_fake_unrestrained_sword(card_id)) {
                return true;
            }
        }
        return false;
    }
    is_sword_formation(card_id) {
        const card = swogi[card_id];
        let ret = card.is_sword_formation;
        const me = this.players[0];
        if ((me.yeying_sword_formation||hasStrategy(me,108))&&strategyCard(card_id).name==='曳影剑阵') return true;
        if (this.players[0].chengyuns_fusion_style_stacks > 0) {
            const card_id_without_level = card_id.substring(0, card_id.length - 1);
            ret ||= this.players[0].swordplay_talent_cards.includes(card_id_without_level);
        }
        {
            let i_have_usdc = false;
            let idx = 0;
            while (idx >= 0 && idx < me.cards.length) {
                const card_id = me.cards[idx];
                if (swogi[card_id].name === "M - Unrestrained Sword Dragon Coiled") {
                    i_have_usdc = true;
                }
                idx += 1;
            }
            const is_regular = this.is_regular_card(card_id);
            const is_us = this.is_unrestrained_sword(card_id);
            if (i_have_usdc && is_regular && is_us) {
                return true;
            }
        }
        return ret;
    }
    is_spirit_sword(card_id) {
        const card = swogi[card_id];
        let ret = card.is_spirit_sword;
        const me = this.players[0];
        if ((me.yeying_sword_formation||hasStrategy(me,108))&&strategyCard(card_id).name==='曳影剑阵') return true;
        if (me.chengyuns_fusion_style_stacks > 0) {
            const card_id_without_level = card_id.substring(0, card_id.length - 1);
            ret ||= me.swordplay_talent_cards.includes(card_id_without_level);
        }
        return ret;
    }
    is_sword(card_id) {
        if (!swogi[card_id].is_sword) {
            return false;
        }
        if (this.players[0].quench_of_sword_heart_ultimate_stacks > 0 && swogi[card_id].name === "Clear Heart Sword Embryo") {
            return false;
        }
        return true;
    }
    is_plain_sword(card_id) {
        if (!this.is_sword(card_id)) {
            return false;
        }
        if (this.is_cloud_sword(card_id) ||
            this.is_unrestrained_sword(card_id) ||
            this.is_sword_formation(card_id) ||
            this.is_spirit_sword(card_id)) {
            return false;
        }
        return true;
    }
    for_each_x_convert_c_pct_debuff_to_y(x, c, y) {
        let debuff_amt = this.get_debuff_count(0);
        let c_pct_x = Math.floor(this.players[0][x] * c / 100);
        let convert_amt = Math.min(debuff_amt, c_pct_x);
        this.reduce_random_debuff_by_c_n_times(1, convert_amt);
        /*
        // first reduce weaken
        let weaken_amt = Math.min(this.players[0].weaken, convert_amt);
        let other_amt = convert_amt - weaken_amt;
        this.reduce_c_of_x(weaken_amt, "weaken");
        // then reduce decrease_atk
        const keep_decrease_atk_amt = 1;
        const max_decrease_atk_reduction = Math.max(this.players[0].decrease_atk - keep_decrease_atk_amt, 0);
        let decrease_atk_amt = Math.min(max_decrease_atk_reduction, other_amt);
        other_amt -= decrease_atk_amt;
        this.reduce_c_of_x(decrease_atk_amt, "decrease_atk");
        // then reduce internal injury
        let internal_injury_amt = Math.min(this.players[0].internal_injury, other_amt);
        other_amt -= internal_injury_amt;
        this.reduce_c_of_x(internal_injury_amt, "internal_injury");
        this.reduce_random_debuff_by_c_n_times(1, other_amt);
        /**/
        this.add_c_of_x(convert_amt, y);
    }
    do_cloud_sword_dragon_spring(finishing_touch_amt) {
        for (let i=0; i<2; i++) {
            this.atk(2);
            if (this.players[0].this_atk_injured) {
                this.add_c_of_x(finishing_touch_amt, "finishing_touch_stacks");
                finishing_touch_amt = 0;
            }
        }
        if (this.if_cloud_hit()) {
            this.chase();
        }
    }
    do_thousand_star_explosion(atk_per_star_power) {
        this.atk(6 + atk_per_star_power * this.players[0].star_power);
        const star_power_to_reduce = Math.ceil(this.players[0].star_power / 2);
        this.reduce_idx_x_by_c(0, "star_power", star_power_to_reduce);
    }
    do_soul_overwhelming_palm(force_per_debuff, base_atk, atk_per_force) {
        let my_distinct_debuffs = 0;
        const me = this.players[0];
        for (let i=0; i<DEBUFF_NAMES.length; i++) {
            if (me[DEBUFF_NAMES[i]] > 0) {
                my_distinct_debuffs++;
            }
        }
        this.add_c_of_x(my_distinct_debuffs * force_per_debuff, "force");
        this.atk(base_atk + atk_per_force * this.players[0].force);
    }
    do_shadow_owl_reishi(idx) {
        if (this.players[idx].shadow_owl_reishi_stacks > 0) {
            this.reduce_idx_x_by_c(idx, "hp", this.players[0].shadow_owl_reishi_stacks);
            this.increase_idx_x_by_c(idx, "flying_brush_stacks", 1);
        }
    }
    do_donghuang_zhong() {
        if (this.players[0].is_triggering_donghuang_zhong > 0) {
            return;
        }
        this.players[0].is_triggering_donghuang_zhong += 1;
        const lim = this.players[0].currently_triggering_card_idx;
        for (let idx = 0; idx < lim; idx++) {
            const card_id = this.players[0].cards[idx];
            if (this.players[0].can_post_action[idx]) {
                this.log("retriggering " + format_card(card_id));
                this.trigger_card(card_id, idx);
            }
        }
        this.players[0].is_triggering_donghuang_zhong -= 1;
    }
    trigger_next_enemy_card() {
        const idx = this.players[1].next_card_index;
        const card_id = this.players[1].cards[idx];
        this.log("triggering enemy card: " + format_card(card_id));
        this.trigger_card(card_id, this.players[0].currently_triggering_card_idx);
    }
    trigger_next_card() {
        let idx = this.players[0].currently_playing_card_idx;
        const next_idx = this.get_next_idx(idx);
        const next_id = this.players[0].cards[next_idx];
        this.log("triggering " + format_card(next_id));
        this.trigger_card(next_id, idx);
    }
    trigger_previous_card() {
        let idx = this.players[0].currently_playing_card_idx;
        const prev_idx = this.get_prev_idx(idx);
        const prev_id = this.players[0].cards[prev_idx];
        this.log("triggering " + format_card(prev_id));
        this.trigger_card(prev_id, idx);
    }
    prevent_anti_chase() {
        this.players[0].prevent_anti_chase += 1;
    }
    do_xuanming_thundercloud_tribulation(dmg) {
        for (let i=0; i<5; i++) {
            if (!this.if_c_pct(10)) {
                this.deal_damage_inner(7, false, 1);
            }
            this.deal_damage(dmg);
        }
    }
    do_xuanming_requiem_fulu(my_hp_loss_pct, fixed_hp_loss) {
        const my_hp_loss = Math.ceil(this.players[0].hp * my_hp_loss_pct / 100);
        this.reduce_idx_hp(0, my_hp_loss);
        this.reduce_enemy_hp(my_hp_loss + fixed_hp_loss);
        this.reduce_enemy_max_hp(my_hp_loss + fixed_hp_loss);
    }
    do_xuanming_recurring(amt, cap) {
        const me = this.players[0];
        if (me.xuanming_recurring_hp !== undefined) {
            let new_hp = me.xuanming_recurring_hp + amt;
            if (cap !== undefined) {
                new_hp = Math.min(new_hp, me.hp + cap);
            }
            this.set_idx_c_of_x(0, new_hp, "hp");
        }
    }
    do_resonance_setup(idx) {
        const me = this.players[idx];
        const round_number = me.round_number;
        if (!(round_number >= 6 && me.indomitable_will_stacks > 0 &&
            me.resonance_indomitable_will_stacks > 0)) {
            me.resonance_indomitable_will_stacks = 0;
        }
        if (!(round_number >= 8 && me.resonance_full_of_force_stacks > 0)) {
            me.resonance_full_of_force_stacks = 0;
        }
        if (!(round_number >= 10 && me.resonance_store_qi_stacks > 0)) {
            me.resonance_store_qi_stacks = 0;
        }
        if (!(round_number >= 11 && me.resonance_within_reach_stacks > 0)) {
            me.resonance_within_reach_stacks = 0;
        }
        if (!(round_number >= 11 && me.resonance_inheritance_of_spirit_sword_stacks > 0)) {
            me.resonance_inheritance_of_spirit_sword_stacks = 0;
        }
        if (round_number >= 12 &&
            me.resonance_swift_burning_seal_stacks > 0 &&
            me.swift_burning_seal_stacks > 0) {
            me.swift_burning_seal_stacks += 1;
        }
        if (!(round_number >= 13 && me.resonance_sword_formation_guard_stacks > 0)) {
            me.resonance_sword_formation_guard_stacks = 0;
        }
        if (round_number >= 13 && me.resonance_landslide_stacks > 0) {
            this.increase_idx_x_by_c(idx, "earth_spirit_combine_world_stacks", 2);
        }
        if (round_number >= 13 && me.resonance_cat_paw_stacks > 0) {
            me.resonance_cat_paw_stacks += 1;
        }
        if (round_number >= 13 && me.resonance_coral_sword_stacks > 0) {
            me.gain_ignore_def_on_chase_stacks = 1;
        }
        if (!(round_number >= 13 && me.resonance_firmness_body_stacks > 0)) {
            me.resonance_firmness_body_stacks = 0;
        }
        if (!(round_number >= 13 && me.resonance_rejuvenation_stacks > 0)) {
            me.resonance_rejuvenation_stacks = 0;
        }
        if (round_number >= 14 && me.resonance_sky_delicate_bracelet_stacks > 0) {
            let n_upgraded = 0;
            const max_n_upgraded = 2;
            for (let card_idx = 0; card_idx < me.cards.length; card_idx++) {
                const card_id = me.cards[card_idx];
                if (swogi[card_id].qi_cost === 1 && this.try_upgrade_card(idx, card_idx)) {
                    n_upgraded += 1;
                    if (n_upgraded === max_n_upgraded) {
                        break;
                    }
                }
            }
        }
    }
    do_resonance_cat_paw() {
        const me = this.players[0];
        const amt = me.resonance_cat_paw_stacks;
        if (amt > 0 &&
            me.can_trigger_resonance_cat_paw &&
            swogi[me.currently_triggering_card_id].is_cat) {
            this.increase_idx_debuff(1, "wound", amt);
            me.can_trigger_resonance_cat_paw = false;
        }
    }
    do_normal_attack(atk_amt) {
        const me = this.players[0];
        atk_amt += me.carefree_tune_stacks;
        atk_amt += me.carefree_guqin_stacks;
        let rep_amt = 1;
        rep_amt += me.lying_drunk_stacks;
        // 用户确认：每次普攻按当前体魄计算，持续层数表示效果份数。
        const simplicity = Math.floor(me.physique / 5) * me.return_to_simplicity_stacks;
        atk_amt += simplicity;
        this.increase_idx_x_by_c(0, "agility", simplicity);
        for (let i = 0; i < rep_amt; i++) {
            this.atk(atk_amt);
        }
        if (this.players[0].carefree_guqin_stacks >= 1) {
            this.chase();
        }
    }
    random_int(n) {
        this.used_randomness = true;
        return Math.floor(this.random() * n);
    }
    spirit_sword_deck_count(max_n) {
        const me = this.players[0];
        let n = 0;
        for (let i=0; i<me.cards.length; i++) {
            if (this.is_spirit_sword(me.cards[i])) {
                n += 1;
            }
        }
        return Math.min(n, max_n);
    }
    sword_formation_deck_count(max_n, exclude_idx) {
        const me = this.players[0];
        let n = 0;
        for (let i=0; i<me.cards.length; i++) {
            if (i !== exclude_idx && this.is_sword_formation(me.cards[i])) {
                n += 1;
            }
        }
        return Math.min(n, max_n);
    }
    do_five_elements_pure_vase() {
        const me = this.players[0];
        for (let i=0; i<me.five_elements_pure_vase_cards.length; i++) {
            const card_id = me.five_elements_pure_vase_cards[i];
            if (!card_id) continue;
            if (i === 0 && me.five_elements_pure_vase_stacks > 0 || i === 1 && me.vase_second_element_stacks > 0) {
                this.activate_element_of_card(card_id);
            }
            if (swogi[card_id].name === "Forget Worries") {
                this.increase_idx_max_hp(0, 15);
                this.increase_idx_hp(0, 15);
                this.increase_idx_max_hp(1, 15);
                this.increase_idx_hp(1, 15);
            }
        }
    }
    do_herbs_flourish(card_id) {
        const me = this.players[0];
        if (me.herbs_flourish_stacks === 0) {
            return;
        }
        const card = swogi[card_id];
        if (card.is_wood_spirit ||
            card.is_fire_spirit ||
            card.is_earth_spirit ||
            card.is_metal_spirit ||
            card.is_water_spirit) {
            return;
        }
        this.activate_wood_spirit();
    }
    do_m_spiritage_sword(max_level) {
        const me = this.players[0];
        let card_id_to_play = undefined;
        for (let i = 0; i < me.hand_cards.length; i++) {
            const hand_id = me.hand_cards[i];
            if (this.is_regular_card(hand_id)) {
                const level = Math.min(parseInt(hand_id.substring(hand_id.length - 1)), max_level);
                const card_id = hand_id.substring(0, hand_id.length - 1) + level;
                if (swogi[card_id].is_add_qi) {
                    card_id_to_play = card_id;
                }
            }
        }
        if (card_id_to_play === undefined) {
            return;
        }
        this.trigger_card(card_id_to_play, me.currently_triggering_card_idx);
        const phase = parseInt(card_id_to_play.substring(2, 3));
        if (phase >= 5) {
            return;
        }
        const atk_amt = 5 * max_level + me.qi;
        this.atk(atk_amt);
    }
    if_cost_x_qi(x) {
        const me = this.players[0];
        if (me.qi >= x) {
            this.reduce_idx_x_by_c(0, "qi", x);
            return true;
        }
        return false;
    }
    is_regular_card(card_id) {
        // 用户确认：变异灵植也算常规牌；只有炼化、置换用途的牌不能使用。
        return regularBattleCards.has(card_id);
    }
    do_yin_yang_tutelary_formation() {
        const me = this.players[0];
        if (me.yin_yang_tutelary_formation_stacks > 0) {
            if (me.qi > 0 || me.hexagram > 0) {
                const hp_and_def = me.qi + me.hexagram * 2;
                this.increase_idx_hp(0, hp_and_def);
                this.increase_idx_def(0, hp_and_def);
            }
            this.reduce_idx_x_by_c(0, "yin_yang_tutelary_formation_stacks", 1);
        }
    }
    do_continuous_tune(card_idx) {
        const me = this.players[0];
        if (me.continuous_tune_stacks === 0) {
            return;
        }
        const card_id = me.cards[card_idx];
        // Check if the card is Normal Attack (base_id 60101)
        if (!card_id.startsWith("60101")) {
            return;
        }
        const prev_idx = this.get_prev_idx(card_idx);
        const prev_id = me.cards[prev_idx];
        // Copy the previous card to this slot
        me.cards[card_idx] = prev_id;
        this.log("Continuous Tune: copied " + format_card(prev_id) + " to Normal Attack slot");
        // Upgrade the copied card
        this.try_upgrade_card(0, card_idx);
        this.reduce_idx_x_by_c(0, "continuous_tune_stacks", 1);
    }
    do_xiaoyao_reproduction(card_idx) {
        const me = this.players[0];
        const card_id = me.cards[card_idx];
        // Check if the card is Xiaoyao - Reproduction (701071)
        if (card_id !== "701071") {
            return;
        }
        const enemy = this.players[1];
        // Get opponent's card at the same index
        const enemy_card_id = enemy.cards[card_idx];
        // Permanently transform into the opponent's card
        me.cards[card_idx] = enemy_card_id;
        this.log("Xiaoyao - Reproduction: transformed into " + format_card(enemy_card_id));
    }
    do_m_vitality_blossom() {
        const me = this.players[0];
        if (me.m_vitality_blossom_stacks === 0) {
            return;
        }
        const amt = me.m_vitality_blossom_stacks;
        // 新版固定增加完整生命上限，不再要求治疗先溢出。
        this.increase_idx_max_hp(0, amt);
        this.increase_idx_hp(0, amt);
        this.reduce_idx_hp(0, amt, false);
    }
    do_m_earth_spirit_formation() {
        const me = this.players[0];
        if (me.m_earth_spirit_formation_stacks === 0) {
            return;
        }
        const def_amt = Math.min(me.force_of_water, me.m_earth_spirit_formation_stacks);
        if (def_amt > 0) {
            this.increase_idx_def(0, def_amt);
        }
    }
    check_adjacent_effects_before_card(idx) {
        const me = this.players[0];
        const prev_idx = this.get_prev_idx(idx);
        const next_idx = this.get_next_idx(idx);
        const prev_card = me.cards[prev_idx];
        const next_card = me.cards[next_idx];
        if (prev_card === "D11013" || prev_card === "D11014" || prev_card === "D11015" ||
            next_card === "D11013" || next_card === "D11014" || next_card === "D11015") {
            me.dream_qi_perfusion_guarantee_injured += 1;
        }
        if (prev_card === "D12104" || prev_card === "D12105") {
            this.add_c_of_x(1, "star_power");
            if (prev_card === 'D12105' && swogi[me.currently_triggering_card_id].is_astral_move) this.add_c_of_x(1, 'star_power');
        }
        if (next_card === "D12104" || next_card === "D12105") {
            this.add_c_of_x(1, "star_power");
            if (next_card === 'D12105' && swogi[me.currently_triggering_card_id].is_astral_move) this.add_c_of_x(1, 'star_power');
        }
        if (prev_card === "D13021" || prev_card === "D13022" || prev_card === "D13023" || prev_card === "D13024" || prev_card === "D13025") {
            this.activate_element_of_card(me.cards[idx]);
        }
        if (next_card === "D13021" || next_card === "D13022" || next_card === "D13023" || next_card === "D13024" || next_card === "D13025") {
            this.activate_element_of_card(me.cards[idx]);
        }
        {
            const card_at_idx = me.cards[idx];
            let fake = 0;
            // L1-L5: card after D1412 counts as crash fist (prev_card is D1412)
            if (prev_card === "D14121" || prev_card === "D14122" || prev_card === "D14123" ||
                prev_card === "D14124" || prev_card === "D14125") {
                fake = 1;
            }
            // L4-L5 only: card before D1412 also counts as crash fist (next_card is D1412)
            if (next_card === "D14124" || next_card === "D14125") {
                fake = 1;
            }
            me.dream_crash_footwork_fake_crash_fist = fake;
        }
    }
    check_adjacent_effects_after_card(idx) {
        if (this.players[0].trigger_depth <= 1) {
            const me = this.players[0];
            const prev_idx = this.get_prev_idx(idx);
            const next_idx = this.get_next_idx(idx);
            const prev_card = me.cards[prev_idx];
            const next_card = me.cards[next_idx];
            if (prev_card === "D11021") {
                this.deal_damage(1);
            } else if (prev_card === "D11022") {
                this.deal_damage(2);
            } else if (prev_card === "D11023") {
                this.deal_damage(3);
            } else if (prev_card === "D11024") {
                this.atk(1 + me.qi);
            } else if (prev_card === "D11025") {
                this.atk(2 + me.qi);
            }
            if (next_card === "D11021") {
                this.deal_damage(1);
            } else if (next_card === "D11022") {
                this.deal_damage(2);
            } else if (next_card === "D11023") {
                this.deal_damage(3);
            } else if (next_card === "D11024") {
                this.atk(1 + me.qi);
            } else if (next_card === "D11025") {
                this.atk(2 + me.qi);
            }
        }
    }
}

export const FATE_TO_CHARACTER_OR_SECT = {
    sword_in_sheathed_stacks: "sw1",
    endurance_as_cloud_sea_stacks: "sw1",
    fire_flame_blade_stacks: "sw2",
    drift_ice_blade_stacks: "sw2",
    coral_sword_stacks: "sw3",
    lithe_as_cat_stacks: "sw4",
    blade_forging_sharpness_stacks: "sw5",
    blade_forging_stable_stacks: "sw5",
    sword_pattern_carving_chain_attack_stacks: "sw5",
    sword_pattern_carving_charge_stacks: "sw5",
    sword_pattern_carving_intense_stacks: "sw5",
    qi_forging_spiritage_stacks: "sw5",
    qi_forging_spiritstat_stacks: "sw5",
    qi_forging_spiritual_power_stacks: "sw5",
    quench_of_sword_heart_unrestrained_stacks: "sw5",
    quench_of_sword_heart_cloud_stacks: "sw5",
    quench_of_sword_heart_ultimate_stacks: "sw5",
    chengyuns_fusion_style_stacks: "sw6",
    p4_mad_obsession_stacks: "sw",
    p5_mad_obsession_stacks: "sw",
    p2_rule_of_the_cloud_stacks: "sw",
    p3_rule_of_the_cloud_stacks: "sw",
    p4_rule_of_the_cloud_stacks: "sw",
    p5_rule_of_the_cloud_stacks: "sw",
    p2_sword_rhyme_cultivate_stacks: "sw",
    p3_sword_rhyme_cultivate_stacks: "sw",
    p4_sword_rhyme_cultivate_stacks: "sw",
    p5_sword_rhyme_cultivate_stacks: "sw",
    p2_sword_formation_guard_stacks: "sw",
    p3_sword_formation_guard_stacks: "sw",
    p4_sword_formation_guard_stacks: "sw",
    p5_sword_formation_guard_stacks: "sw",
    birdie_wind_stacks: "he1",
    astrology_stacks: "he4",
    heptastar_soulstat_stacks: "he4",
    astral_divination_hexagram_stacks: "he4",
    star_moon_folding_fan_stacks: "he5",
    act_underhand_stacks: "he5",
    rest_and_outwit_stacks: "he5",
    p2_divination_stacks: "he",
    p3_divination_stacks: "he",
    p4_divination_stacks: "he",
    p5_divination_stacks: "he",
    p2_stargaze_stacks: "he",
    p3_stargaze_stacks: "he",
    p4_stargaze_stacks: "he",
    p5_stargaze_stacks: "he",
    p2_astral_eclipse_stacks: "he",
    p3_astral_eclipse_stacks: "he",
    p4_astral_eclipse_stacks: "he",
    p5_astral_eclipse_stacks: "he",
    p2_post_strike_stacks: "he",
    p3_post_strike_stacks: "he",
    p4_post_strike_stacks: "he",
    p5_post_strike_stacks: "he",
    p2_rejuvenation_stacks: "he",
    p3_rejuvenation_stacks: "he",
    p4_rejuvenation_stacks: "he",
    p5_rejuvenation_stacks: "he",
    spirit_hexagram_evolves_stacks: "he6",
    fire_spirit_generation_stacks: "fe5",
    flame_soul_rebirth_stacks: "fe5",
    five_elements_explosion_stacks: "fe5",
    swift_burning_seal_stacks: "fe5",
    five_elements_pure_vase_stacks: "fe6",
    herbs_flourish_stacks: "fe6",
    five_elements_gather_qi_stacks: "fe6",
    forget_worries_fate_stacks: "fe6",
    mark_of_five_elements_stacks: "fe1",
    innate_wood_stacks: "fe2",
    innate_fire_stacks: "fe2",
    innate_earth_stacks: "fe2",
    innate_metal_stacks: "fe2",
    innate_water_stacks: "fe2",
    innate_mark_stacks: "fe2",
    five_elements_anima_stacks: "fe2",
    peach_branch_ruyi_stacks: "fe3",
    mark_of_water_spirit_stacks: "fe3",
    blossom_dance_stacks: "fe3",
    the_body_of_fierce_tiger_stacks: "fe4",
    p2_cycle_of_five_elements_stacks: "fe",
    p3_cycle_of_five_elements_stacks: "fe",
    p4_cycle_of_five_elements_stacks: "fe",
    p5_cycle_of_five_elements_stacks: "fe",
    p2_mutual_growth_stacks: "fe",
    p3_mutual_growth_stacks: "fe",
    p4_mutual_growth_stacks: "fe",
    p5_mutual_growth_stacks: "fe",
    p2_concentrated_element_stacks: "fe",
    p3_concentrated_element_stacks: "fe",
    p4_concentrated_element_stacks: "fe",
    p5_concentrated_element_stacks: "fe",
    unbounded_qi_stacks: "dx1",
    unwavering_soul_stacks: "dx1",
    courage_to_fight_stacks: "dx2",
    cracking_fist_stacks: "dx2",
    stance_of_fierce_attack_stacks: "dx2",
    entering_styx_stacks: "dx3",
    zen_mind_forging_body_stacks: "dx4",
    mind_body_resonance_stacks: "dx4",
    surge_of_qi_stacks: "dx5",
    mortal_body_stacks: "dx5",
    indomitable_will_stacks: "dx5",
    p2_firmness_body_stacks: "dx",
    p3_firmness_body_stacks: "dx",
    p4_firmness_body_stacks: "dx",
    p5_firmness_body_stacks: "dx",
    p2_regenerating_body_stacks: "dx",
    p3_regenerating_body_stacks: "dx",
    p4_regenerating_body_stacks: "dx",
    p5_regenerating_body_stacks: "dx",
    p2_full_of_force_stacks: "dx",
    p3_full_of_force_stacks: "dx",
    p4_full_of_force_stacks: "dx",
    p5_full_of_force_stacks: "dx",
    p2_mark_of_dark_heart_stacks: "dx",
    p3_mark_of_dark_heart_stacks: "dx",
    p4_mark_of_dark_heart_stacks: "dx",
    p5_mark_of_dark_heart_stacks: "dx",
}

export function guess_character(player) {
    const character_id_to_guess_count = {};
    const sect_id_to_guess_count = {};
    for (let id in CHARACTER_ID_TO_NAME) {
        character_id_to_guess_count[id] = 0;
    }
    for (let i=0; i<SECTS.length; i++) {
        sect_id_to_guess_count[SECTS[i]] = 0;
    }
    for (let i=0; i<player.cards.length; i++) {
        const card_id = player.cards[i];
        const character = swogi[card_id].character;
        if (character) {
            character_id_to_guess_count[character]++;
            const sect = character.substring(0, 2);
            sect_id_to_guess_count[sect]++;
        } else {
            const marking = swogi[card_id].marking;
            if (sect_id_to_guess_count[marking] !== undefined) {
                sect_id_to_guess_count[marking] += 0.01
            }
        }
    }
    for (let id in FATE_TO_CHARACTER_OR_SECT) {
        if (player[id] > 0) {
            const character_or_sect = FATE_TO_CHARACTER_OR_SECT[id];
            if (character_or_sect.length === 2) {
                sect_id_to_guess_count[character_or_sect]++;
            } else {
                character_id_to_guess_count[character_or_sect]++;
                const sect = character_or_sect.substring(0, 2);
                sect_id_to_guess_count[sect]++;
            }
        }
    }
    // if any character has nonzero count, return the first such character
    // with the highest count
    let max_character_count = 0;
    let max_character_id = "";
    for (let id in character_id_to_guess_count) {
        if (character_id_to_guess_count[id] > max_character_count) {
            max_character_count = character_id_to_guess_count[id];
            max_character_id = id;
        }
    }
    if (max_character_count > 0) {
        return max_character_id;
    }
    // return the first character belonging to
    // the first sect with the highest count
    let max_sect_count = -1;
    let max_sect_id = "";
    for (let id in sect_id_to_guess_count) {
        if (sect_id_to_guess_count[id] > max_sect_count) {
            max_sect_count = sect_id_to_guess_count[id];
            max_sect_id = id;
        }
    }
    return max_sect_id + "1";
}
