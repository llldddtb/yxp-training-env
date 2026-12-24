'use strict';
// 保留战斗校验和结算，不加载桌面端的推荐和交互入口。
const engine=import('../engine/hud_adapter.js');
function toSlot(card) {
  if (card == null) return null;
  if(card.ignored) return {...card,ignored:true};
  if (typeof card.name !== 'string' || !card.name || !Number.isInteger(card.level) || card.level < 1 || card.level > 5) {
    throw new Error('卡牌名称或等级无效');
  }
  return { name: card.name, level: card.level, phase: card.level, isDream: card.name.startsWith('梦') };
}
async function sanitizeRequest(j,knownOpponent) {
  const Y=await engine;await Y.ready();
  const ignored=[...(j.ignored||[]),...(j.warnings||[]).filter(w=>String(w).startsWith('忽略：')).map(w=>w.slice(3))];
  function player(raw,label,opponent=false) {
    if(!raw) return raw;
    const inspect=(c,position,preparation=false)=>{
      if(c==null) return null;
      if(c.ignored) return {...c};
      try {
        if(c.faceKnown===false) throw Error('卡面未确认');
        const slot=toSlot(c),stage=Y.resolveStage(slot,preparation);
        if(!preparation&&!Array.isArray(raw.hand)&&/手牌|留牌/.test(stage.effect)&&!(opponent&&['灵猫乱剑','五行阵旗'].includes(stage.name))) throw Error('手牌数量未知');
        if(slot.name==='澄心剑胚'&&!Number.isSafeInteger(raw.extra?.swordGrowth)) throw Error('剑胚累计成长未读取');
        if(slot.name==='五行忘忧梦'&&!Array.isArray(raw.extra?.vase)&&!raw.extra?.allowVaseInference) throw Error('玉瓶槽位未知');
        if(!preparation&&slot.name==='镜像鲛珠'&&!raw.playerState?.sideJob) throw Error('副职尚未读取，不能推定可复制范围');
        return {...c};
      } catch(error) {
        const name=c.name||String(c.id||'未知卡');
        ignored.push(label+position+' '+name+'（'+error.message+'）');
        return preparation?null:{name,level:c.level||1,ignored:true};
      }
    };
    const extra={...raw.extra};
    if(Array.isArray(extra.vase)) extra.vase=extra.vase.map((c,i)=>{const checked=inspect(c,'玉瓶第'+(i+1)+'格',true);return checked?.ignored?null:checked;});
    return {...raw,extra,board:Array.isArray(raw.board)?raw.board.map((c,i)=>inspect(c,'第'+(i+1)+'格')):raw.board,
      hand:Array.isArray(raw.hand)?raw.hand.map(c=>inspect(c,'手牌',true)).filter(Boolean):raw.hand};
  }
  const trial=j.extra?.pilotPublicTrial===true&&!!j.extra.pilotHiddenHero&&!Array.isArray(j.hand);
  const request=player(j,'我方',trial);
  // 初选沿用已完整检查过的对方快照。复评切换对手牌序后必须重新检查。
  if(j.opponent) request.opponent=j.opponent===knownOpponent?knownOpponent:player(j.opponent,'对手',true);
  request.ignored=[...new Set(ignored)];return request;
}
function deck(player) {
  const count = player.deckSlots;
  if (!Number.isInteger(count) || count < 1 || count > 8 || !Array.isArray(player.board)) throw new Error('牌面或槽位无效');
  if (player.board.slice(count).some(Boolean)) throw new Error('存在超出解锁槽位的牌');
  return Array.from({length: count}, (_, i) => toSlot(player.board[i]));
}
function state(player,realm) {
  const s = player.playerState;
  for (const key of ['hp', 'maxHp', 'physique', 'maxPhysique', 'cultivation']) {
    // 整桌回放中主动取牌可使修为降到负数。保留其实际判先值，不改变一般推荐的校验。
    if (key==='cultivation' && player.extra?.tableSettlement===true && Number.isSafeInteger(s?.cultivation)) continue;
    if (!s || !Number.isFinite(s[key]) || s[key] < 0) throw new Error('玩家状态缺失：' + key);
  }
  if (s.hp <= 0 || s.maxHp < s.hp || s.maxPhysique < s.physique) throw new Error('玩家生命或体魄上限无效');
  const known=s.realm??realm;
  return {...s,realm:Number.isInteger(known)&&known>=1&&known<=5?known:null};
}
function buildOpts(j) {
  if (!['solo', 'matchup'].includes(j.mode)) throw new Error('必须明确选择单人或对战模式');
  const profile=j.mode==='solo'&&j.kind==='simulate'&&j.evaluationHorizon!==undefined;
  if(profile&&(!Number.isInteger(j.evaluationHorizon)||j.evaluationHorizon<3||j.evaluationHorizon>12))
    throw Error('数值观察窗口必须为3～12回合');
  const opts = {mode: j.mode, deckSlots: j.deckSlots,
    maxTurns:profile?j.evaluationHorizon:64,
    rollMode: 'single', playerState: state(j,j.context?.realms?.me), talents: j.talents || [], plantStacks: j.plantStacks || {},
    hand: j.hand, extra: j.extra,
    turnOrder: 'me-first', lastStandSecond: false,
    tacticalAnalysis:j.tacticalAnalysis===true,
    mechanicAnalysis:false,
    evaluationTrace:['live','spectate','review'].includes(j.context?.sessionMode)};
  const override=j.turnOrderOverride||'auto';
  if(!['auto','me-first','opp-first'].includes(override)) throw Error('手动先后手参数无效');
  opts.turnOrderOverride=override;
  if (j.mode === 'matchup') {
    if (!j.opponent) throw new Error('对手未读取，不能降级为单人模拟');
    opts.opponentSlots = deck(j.opponent);
    opts.opponentState = state(j.opponent,j.context?.realms?.opponent);
    opts.opponentTalents = j.opponent.talents || [];
    opts.opponentPlantStacks = j.opponent.plantStacks || {};
    opts.opponentHand = j.opponent.hand;
    opts.opponentExtra = j.opponent.extra;
    const a = opts.playerState.cultivation, b = opts.opponentState.cultivation;
    const order = a > b ? 'me-first' : a < b ? 'opp-first' : 'tied';
    if (j.turnOrder && j.turnOrder !== order) throw new Error('先手参数与双方修为不一致');
    opts.turnOrder = order;
    opts.lastStandSecond = a === b;
  }
  return opts;
}
async function simulate(j,searchOnly=false) {
  const Y = await engine;
  const slots = deck(j), opts = buildOpts(j);
  opts.searchOnly=searchOnly;
  let metadata;
  try { metadata=await Y.describeCards(slots.concat(opts.opponentSlots || [])); }
  catch (error) { return {error: error.message || String(error), mode: opts.mode}; }
  const result = await Y.simulate(slots, opts);
  if (result.error) return {error: result.error, mode: opts.mode};
  const ignored=[...(j.ignored||[])];
  for (const [label, integration] of [['我方', result.talentIntegration], ['对手', result.opponentTalentIntegration]])
    ignored.push(...[...(integration?.ignored||[]),...(integration?.fateStrategies?.ignored||[])].map(s=>label+s));
  const trim = (items) => (items || []).slice(0, 8).map(Math.round);
  // 斩杀后冻结定长观察窗口，仅补齐数值，不再虚构出牌、加攻、治疗或承伤记录。
  const series=values=>{
    if(opts.mode!=='solo'||opts.maxTurns>12||!values.length||values.length>=opts.maxTurns)return values;
    return values.concat(Array(opts.maxTurns-values.length).fill(values.at(-1)));
  };
  const unverified=metadata.filter(m=>!m.verified).map(m=>m.id);
  return {full: result.first8Turns, cumulative: trim(result.cumulativeDamage),
    ...(opts.maxTurns<=12?{profileHorizon:opts.maxTurns,profileDamage:series(result.cumulativeDamage).slice(0,opts.maxTurns)}:{}),
    cumulativeTaken: trim(result.cumulativeTaken), myHpSeries: trim(series(result.myHpSeries)),
    oppHpSeries: trim(result.oppHpSeries), mode: opts.mode, turnOrder: result.turnOrder,
    lastStandSecond: result.lastStandSecond, initiative: result.initiative, outcome: result.outcome, endTurn: result.endTurn,
    deterministic: result.deterministic, sampleCount: result.sampleCount, verdict: result.verdict,
    orderBranches:result.orderBranches.map(b=>({...b,myHpSeries:trim(b.myHpSeries),oppHpSeries:trim(b.oppHpSeries)})),
    talentIntegration: result.talentIntegration, opponentTalentIntegration: result.opponentTalentIntegration,
    myHp: result.myHp, oppHp: result.oppHp, myMaxHp:result.myMaxHp,oppMaxHp:result.oppMaxHp,databaseSha256:result.databaseSha256,
    myPhysique:result.myPhysique,myMaxPhysique:result.myMaxPhysique,myPhysiqueGain:result.myPhysiqueGain,
    turnOrderOverride:opts.turnOrderOverride, inputDependencies:result.inputDependencies,clientUpdateSha256:result.clientUpdateSha256,
    ...(result.tactical?{tactical:result.tactical}:{}),
    ignored:[...new Set(ignored)],approximate:ignored.length>0,
    warnings:[...ignored.map(s=>'忽略：'+s),...(unverified.length?['部分阶段尚未完成全部语义核验：'+[...new Set(unverified)].join('、')]:[])], error: null};
}

async function handle(input,trial=false){
  if(input.kind!=='simulate'||input.mode!=='matchup')throw new Error('训练环境仅支持双边战斗');
  return simulate(await sanitizeRequest(input),trial===true);
}
module.exports={handle,engine};
