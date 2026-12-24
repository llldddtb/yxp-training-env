// 仅处理炼化产生的“下场战斗”效果；永久属性、抽牌和升级由战前输入反映。
const levels = {
    '归元草': ['life', [1, 3, 5]], '金梭兰': ['damage', [1, 3, 5]],
    '愈甘菊': ['regen', [0, 1, 2]], '神力草': ['increase_atk', [0, [0, 1], 1]],
    '飞枭灵芝': ['speed', [0, 1, 2]], '穿肠紫蕨': ['enemy_internal_injury', [0, 1, 2]],
    '归岩草': ['def', [4, 8, 16]], '火梭兰': ['enemy_max_hp', [2, 4, 8]],
    '失力草': ['enemy_decrease_atk', [0, [0, 1], 1]], '清甘菊': ['hexproof', [1, 2, 3]],
    '影枭灵芝': ['shadow_owl', [35, 25, 15]],
};
export function refinementEffect(stage) {
    if (stage.name === '梦·飞枭灵芝' && stage.stage === '化神') return {kind:'dream_owl', amount:3};
    const rule = levels[stage.name];
    const level = Number(stage.stage.slice(-1));
    if (!rule || !/^等级 [123]$/.test(stage.stage)) throw new Error(`不能作为下场战斗炼化输入：${stage.name} ${stage.stage}；永久变化请直接填写最终战前状态`);
    return {kind:rule[0], amount:rule[1][level - 1]};
}
export function applyRefinements(game, index) {
    const p = game.players[index], enemy = 1 - index;
    for (const effect of p.refinements) {
        let amount = effect.amount;
        if (Array.isArray(amount)) {
            game.used_randomness = true;
            amount = amount[0] + Math.floor(game.random() * (amount[1] - amount[0] + 1));
        }
        switch (effect.kind) {
        case 'speed': break; // 判先手前已经加入。
        case 'dream_owl':
            if (index === 1) {
                game.increase_idx_x_by_c(index, 'increase_atk', 1);
                game.increase_idx_debuff(index, 'wound', 1);
            }
            break;
        case 'life': game.increase_idx_max_hp(index, amount); game.increase_idx_hp(index, amount); break;
        case 'damage': game.deal_damage_inner(amount, false, index); break;
        case 'enemy_max_hp': game.reduce_idx_max_hp(enemy, amount); break;
        case 'enemy_internal_injury': game.increase_idx_debuff(enemy, 'internal_injury', amount); break;
        case 'enemy_decrease_atk': game.increase_idx_debuff(enemy, 'decrease_atk', amount); break;
        case 'shadow_owl': game.reduce_idx_hp(index, amount); p.flying_brush_stacks++; break;
        default: game.increase_idx_x_by_c(index, effect.kind, amount);
        }
    }
}
