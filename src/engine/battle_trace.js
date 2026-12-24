// 推荐和托管共用观察器。只记录真实执行，不改变引擎状态或增减模拟次数。
const setupFields=[['qi',2],['increase_atk',3],['sword_intent',2],['star_power',2],['hexagram',2],['force',2],['physique',1]];
// 玄心斩魄只复制自身已有的种类。辟邪等可能抵消施加，必须对照对方结算前后的实际层数。
const slashTypes=['decrease_atk','weaken','entangle','internal_injury','flaw','wound','styx'];
const slashIds=new Set(['145061','145062','145063']);
// 保留原首圈口径。化神托管另记第二圈与我方实际行动次数，跳牌、追击不按槽位数推算。
// 托管专用的逐动观察。按玩家对象归属，先后手反转、追击和内伤不会换边或凭空多算一动。
function observeVitals(g,stats){
  const sides=g.players.slice(),hp=sides.map(p=>p.hp),lost=sides.map(p=>p.hp_lost||0);
  const frames=[],curve=stats.curve={start:hp.slice(),frames};
  let step=0,current;
  function begin(){
    if(!(step%2)){
      current=hp.map(h=>({hp:h,low:h,power:0,blocked:0,hurt:0,heal:0}));
      frames.push(current);
    }
  }
  function end(){
    for(let i=0;i<2;i++){
      const p=sides[i],f=current[i],drop=(p.hp_lost||0)-lost[i];
      // 生命净变化加实际扣血才是有效回补。满血时溢出的恢复没有存活收益。
      f.heal+=Math.max(0,p.hp-hp[i]+drop);
      f.hurt+=Math.max(0,drop);
      f.low=Math.min(f.low,p.hp);
      f.hp=hp[i]=p.hp;
      lost[i]=p.hp_lost||0;
    }
    curve.partial=++step%2;
  }
  g.observePilotHit=(source,target,damage,blocked)=>{
    if(!current||source===target)return;
    current[Number(source!==sides[0])].power+=Math.max(0,damage);
    current[Number(target!==sides[0])].blocked+=Math.max(0,blocked);
  };
  const take=g.reduce_idx_hp;
  g.reduce_idx_hp=function(i,amount,...args){
    const p=this.players[i],before=p.hp;
    const value=take.call(this,i,amount,...args);
    if(current){
      const row=current[Number(p!==sides[0])];
      // 以实际扣血量捕捉同次结算内立刻回升之前的最低点。护体、转疗及二次减免均按本次实扣计算。
      row.low=Math.min(row.low,p.hp,before-value);
      if(!args[0])row.blocked+=Math.max(0,amount-value);
    }
    return value;
  };
  return {begin,end};
}

export function observeOpening(g,extended=false,match=false,conditions=false) {
  const self=g.players[0],played=new Set(),records=[];
  const stats={waits:0,early:0,chaseWaits:0,records};
  const vitals=match?observeVitals(g,stats):null;
  // 记录本方战斗中真实走到的被动结算点，不能把携带仙命或上阵普攻等同于发动。
  if(match&&self.hundred_schools?.size)g.reportSchool=(actor,id)=>{
    if(actor===self)(stats.triggered??={})[id]=true;
  };
  // 在结算位置取实际回复，保留同一动追击的逐段取整，不把其他治疗计给汲取。
  if(match){
    stats.drain=0;
    g.observePilotDrain=(source,amount)=>{if(source===self)stats.drain+=amount;};
  }
  // 记录开局和体魄实际变化的时点。追击仍算同一动，卡灵和第二圈按真实行动累计。
  const body=match&&!extended?(stats.bodyTrace={points:[],end:0}):null;
  const replayed=extended?new Set():null;
  let lastPlay=null;
  if(extended){
    stats.repeat=[];stats.turns=0;
    // 身法在出牌结算之后才扣。只记录确实增加追击次数的消耗，免费再动、捆缚等不计入。
    const chase=g.process_this_card_chases;
    g.process_this_card_chases=function(...args){
      if(this.players[0]!==self||!lastPlay)return chase.apply(this,args);
      const before=self.agility,count=self.chases,event=lastPlay;
      lastPlay=null;
      const value=chase.apply(this,args);
      if(self.chases>count&&before>self.agility)event.agilityLeft=self.agility;
      return value;
    };
    // 护体按每次扣血实际消耗的层数记录，多段小伤不能合计为一次大伤。
    stats.wardHits=0;stats.wardPeak=0;stats.wardTotal=0;
    const reduce=g.reduce_idx_hp;
    g.reduce_idx_hp=function(i,damage,...rest){
      const mine=this.players[i]===self,guards=self.guard_up;
      const value=reduce.call(this,i,damage,...rest);
      if(mine&&damage>0&&self.guard_up<guards){
        stats.wardHits++;
        stats.wardPeak=Math.max(stats.wardPeak,damage);
        stats.wardTotal+=damage;
      }
      return value;
    };
  }
  let turn=0,ended=false,depth=0,lostAtk=0,lostWeak=0;
  // 同一段依次还原减攻、虚弱，取整与最低伤害都按原规则。这里的差额在抵挡和护体之前。
  g.observeAttackLoss=(p,raw,pct,min,dec,weak)=>{
    // 防御、护体之前，同一击只撤掉虚弱倍率作对照，保留减攻。双方都记，跨回合累计。
    if(match&&weak>0){
      const diff=Math.max(0,Math.max(min,Math.floor(raw*(pct+weak)/100))-Math.max(min,Math.floor(raw*pct/100)));
      const key=p===self?'weakSelf':'weakEnemy';
      stats[key]=(stats[key]||0)+diff*2**(p.dream_revitalized_doublings||0);
    }
    if(p!==self||!depth)return;
    const hit=(v,k)=>Math.max(min,Math.floor(v*k/100));
    const restored=hit(raw+dec,pct);
    lostAtk+=Math.max(0,restored-hit(raw,pct));
    lostWeak+=Math.max(0,hit(raw+dec,pct+weak)-restored);
  };
  const sim=g.sim_turn,wait=g.gain_qi_to_afford_card,play=g.play_card;
  g.sim_turn=function(...args){
    if(body&&!body.points.length)body.points.push([0,self.physique]);
    if(this.players[0]===self)turn++;
    if(extended)stats.turns=turn;
    vitals?.begin();
    const playedTurn=sim.apply(this,args);
    vitals?.end();
    if(body){
      body.end=turn;
      if(body.points.at(-1)[1]!==self.physique)body.points.push([turn,self.physique]);
    }
    return playedTurn;
  };
  g.gain_qi_to_afford_card=function(...args){
    if(this.players[0]===self&&!ended&&!played.has(self.next_card_index)){
      stats.waits++;
      if(turn<=4)stats.early++;
      if(self.chases>0)stats.chaseWaits++;
    }
    return wait.apply(this,args);
  };
  // 仅在预测库存的单人试摆中旁听战斗引擎实际进行的判断，包括仙命、相生与临时激活。
  let gate=null;
  if(conditions){
    for(const key of ['if_cloud_hit','if_wood_spirit','if_fire_spirit','if_earth_spirit','if_metal_spirit','if_water_spirit']){
      const test=g[key];
      if(typeof test!=='function')continue;
      g[key]=function(...args){
        const pass=test.apply(this,args);
        if(gate&&this.players[0]===self&&self.currently_playing_card_idx===gate.slot)gate[key]=!!pass;
        return pass;
      };
    }
  }
  g.play_card=function(id,slot){
    if(this.players[0]!==self||depth||ended&&!extended)return play.call(this,id,slot);
    lastPlay=null;
    if(!ended&&played.has(slot)){
      // 在首次重放前截取首圈血线，同一动内的跨圈追击也要分开。
      if(match)stats.loopEnd={turn,hp:this.players[1].hp};
      ended=true;
    }
    if(ended&&(!extended||replayed.has(slot)))return play.call(this,id,slot);
    (ended?replayed:played).add(slot);
    const record=ended?stats.repeat:records;
    const before=self.agility,prevAtk=lostAtk,prevWeak=lostWeak;
    // play_card 在费用支付后调用。记录本张结算期内的血量变化，累计加血与净增加分别保留。
    const bodyBefore=self.physique,gainedBody=self.physique_gained,healedBefore=self.hp_gained;
    const hp=self.hp,decrease=self.decrease_atk,weak=self.weaken;
    const enemy=this.players[1].hp,shield=self.def,hpLost=self.hp_lost||0,water=self.force_of_water||0;
    const qi=self.qi,force=self.force,negative=this.get_debuff_count(0),atk=self.increase_atk;
    const target=extended&&slashIds.has(String(id))?this.players[1]:null;
    const initial=target?slashTypes.map(k=>self[k]>0?target[k]:null):null;
    if(conditions&&!ended)gate={slot,star:!!self.is_star_point[slot],hex:self.hexagram||0,
      swords:self.unrestrained_sword_count||0,music:self.has_played_musician_card||0};
    depth++;
    try{return play.call(this,id,slot);}
    finally{
      depth--;
      record.push({slot,id,turn,qi,force,negative,after:this.get_debuff_count(0),
        attack:self.increase_atk-atk,physique:self.physique,bodyBefore,decrease,weak,
        lostAtk:lostAtk-prevAtk,lostWeak:lostWeak-prevWeak,
        agility:self.agility-before,remaining:self.agility,
        qiAfter:self.qi,defNet:self.def-shield,waterNet:(self.force_of_water||0)-water,
        heal:Math.max(0,self.hp-hp+(self.hp_lost||0)-hpLost),dealt:Math.max(0,enemy-this.players[1].hp),
        ...(extended?{gainedBody,healedBefore,atkBefore:atk,healNet:self.hp-hp}:{} )});
      if(gate){
        gate.chase=self.this_card_chases>0;
        record[record.length-1].gate=gate;
        gate=null;
      }
      if(extended){
        lastPlay=record[record.length-1];
        if(initial){
          let applied=0,control=0;
          for(const [j,k] of slashTypes.entries()){
            if(initial[j]==null)continue;
            const n=Math.max(0,Math.min(2,target[k]-initial[j]));
            applied+=n;
            if(j<3)control+=n;
          }
          lastPlay.slashApplied=applied;
          lastPlay.slashControl=control;
        }
      }
    }
  };
  return stats;
}

export function observeBattle(g,rootEvents=false,mechanics=false) {
  const owners=g.players.slice();
  const trace={events:[],turns:[],skips:[],deadCirculations:0,wastedChases:0,qiWaits:0,minHp:owners[0].hp,
    finishAction:0,turn:0,actor:0,action:0,fireGeneration:owners[0].fire_spirit_generation_stacks>0};
  let current=null;
  const value={defence:owners[0].def,healing:0,guards:owners[0].guard_up};
  const offered=[0,0];
  const actualHeal=[0,0],actualDef=owners.map(p=>p.def),recoveries=[];
  let previousRecovery={defence:0,healing:0,healingDemand:0};
  // 只观察实际增加值，不写回玩家，也不把嵌套复制重复计入。
  if(rootEvents) {
    for(const [method,field,total] of [['increase_idx_def','def','defence'],['increase_idx_hp','hp','healing']]) {
      const original=g[method];
      const depths=new WeakMap();
      g[method]=function(idx,...args) {
        const p=this.players[idx],before=p[field],depth=depths.get(p)||0;
        depths.set(p,depth+1);
        try {return original.call(this,idx,...args);}
        finally {
          depths.set(p,depth);
          if(depth===0&&p===owners[0])value[total]+=Math.max(0,p[field]-before);
          if(depth===0)(field==='hp'?actualHeal:actualDef)[owners.indexOf(p)]+=Math.max(0,p[field]-before);
          // 记录原始治疗请求供节奏分析，不将其冒充实际回复生命。
          if(depth===0&&field==='hp'&&args[0]>0&&!p.season_heal_def&&!p.prevent_gain_hp_stacks&&
            !p.metal_spirit_chokehold_stacks&&!p.m_metal_spirit_seal_stacks)offered[owners.indexOf(p)]+=args[0];
        }
      };
    }
    const increase=g.increase_idx_x_by_c;
    g.increase_idx_x_by_c=function(idx,field,...args) {
      const p=this.players[idx],before=p.guard_up;
      const result=increase.call(this,idx,field,...args);
      if(p===owners[0]&&field==='guard_up')value.guards+=Math.max(0,p.guard_up-before);
      return result;
    };
  }
  const play=g.play_card;
  g.play_card=function(id,slot) {
    const p=this.players[0],q=this.players[1],actor=owners.indexOf(p),before=q.hp;
    const event={actor,turn:trace.turn,action:trace.action,slot,id,damage:0,maxHit:0,
      bindingBefore:p.entangle,permanentChaseLockBefore:p.predicament_for_immortals_stacks,
      weakenBefore:p.weaken,targetWeakenBefore:q.weaken,
      attackSuppressed:p.weaken>0||p.decrease_atk>0||q.water_spirit_dive_stacks>0||q.counter_move_stacks>0,
      victimNext:q.next_card_index,guardBefore:q.guard_up,guardAfter:0};
    const beforeOwn={def:p.def,hp:p.hp,guard:p.guard_up,ignore:p.ignore_def,agility:p.agility,mitigation:p.water_spirit_dive_stacks+p.counter_move_stacks};
    const beforeSetup=setupFields.map(([field])=>p[field]||0);
    const offeredBefore=offered[actor];
    const resourceState=()=>({qi:p.qi||0,increase_atk:p.increase_atk||0,sword_intent:p.sword_intent||0,
      star_power:p.star_power||0,hexagram:p.hexagram||0,force:p.force||0,def:p.def||0,
      water_force:p.water_force||0,agility:p.agility||0,physique:p.physique||0,entangle:p.entangle||0});
    if(mechanics)event.resourcesBefore=resourceState();
    const beforeEnemy={entangle:q.entangle,permanentLock:q.predicament_for_immortals_stacks,lock:q.predicament_for_immortals_stacks+q.dream_predicament_for_immortals_stacks,skip:q.skip_next_card_stacks,cards:q.cards.slice()};
    event.targetDefBefore=q.def;
    event.mitigationBefore=q.water_spirit_dive_stacks>0||q.counter_move_stacks>0;
    const saved=current;
    event.topLevel=saved===null;
    current=event;
    try {return play.call(this,id,slot);} finally {
      event.damage=Math.max(0,before-q.hp);event.guardAfter=q.guard_up;
      event.healingDemand=offered[actor]-offeredBefore;
      event.weakenAfter=p.weaken;event.targetWeakenAfter=q.weaken;
      event.targetDefAfter=q.def;
      event.setupValue=setupFields.reduce((sum,[field,weight],i)=>sum+weight*Math.max(0,(p[field]||0)-beforeSetup[i]),0);
      if(mechanics)event.resourcesAfter=resourceState();
      if(mechanics){event.agilityGain=Math.max(0,p.agility-beforeOwn.agility);event.agilityAfter=p.agility;}
      event.targetHpAfter=q.hp;
      event.requestedChase=!!event.requestedChase||p.this_card_chases>0||p.agility>=(p.fate_strategies?.has(348)?9:10);
      event.chaseAtLimit=p.chases>=p.max_chases;
      event.chaseBlocked=event.requestedChase&&!p.hundred_owl&&p.prevent_anti_chase===0&&
        (p.predicament_for_immortals_stacks>0||p.dream_predicament_for_immortals_stacks>0||p.entangle>0);
      event.attacked=!!p.this_card_attacked;
      event.defenceGain=Math.max(0,p.def-beforeOwn.def);
      event.healingGain=Math.max(0,p.hp-beforeOwn.hp);
      event.ownGuardGain=Math.max(0,p.guard_up-beforeOwn.guard);
      event.ownMitigationGain=Math.max(0,p.water_spirit_dive_stacks+p.counter_move_stacks-beforeOwn.mitigation);
      event.appliedEntangle=Math.max(0,q.entangle-beforeEnemy.entangle);
      event.appliedChaseLock=Math.max(0,q.predicament_for_immortals_stacks+q.dream_predicament_for_immortals_stacks-beforeEnemy.lock);
      event.appliedPermanentChaseLock=Math.max(0,q.predicament_for_immortals_stacks-beforeEnemy.permanentLock);
      event.appliedSkip=Math.max(0,q.skip_next_card_stacks-beforeEnemy.skip);
      event.ignoreDefUsed=event.attacked&&p.ignore_def<beforeOwn.ignore;
      event.appliedDowngrade=beforeEnemy.cards.filter((id,i)=>id!==q.cards[i]&&id&&q.cards[i]&&
        id.slice(0,-1)===q.cards[i].slice(0,-1)&&Number(id.at(-1))>Number(q.cards[i].at(-1))).length;
      trace.minHp=Math.min(trace.minHp,owners[0].hp);
      if(trace.events.length<1024) trace.events.push(event);
      current=saved;
    }
  };
  const activate=g.increase_idx_activate;
  g.increase_idx_activate=function(idx,field,amount) {
    const p=this.players[idx];
    if(current&&idx===0&&amount>0&&p.ultimate_world_formation_stacks>0&&p.chases<p.max_chases)
      current.requestedChase=true;
    return activate.call(this,idx,field,amount);
  };
  const reduce=g.reduce_idx_hp;
  g.reduce_idx_hp=function(idx,amount,...rest) {
    const before=this.players[idx].hp;
    const result=reduce.call(this,idx,amount,...rest);
    if(current&&owners.indexOf(this.players[idx])!==current.actor)
      {current.maxHit=Math.max(current.maxHit,before-this.players[idx].hp);
       if(mechanics&&before>this.players[idx].hp)current.hitCount=(current.hitCount||0)+1;}
    trace.minHp=Math.min(trace.minHp,owners[0].hp);
    return result;
  };
  const circulation=g.do_five_elements_circulation;
  g.do_five_elements_circulation=function(...args) {
    const p=this.players[0],i=p.currently_playing_card_idx;
    if(p===owners[0]&&!this.cards_have_generating_interaction(p.cards[this.get_prev_idx(i)],p.cards[this.get_next_idx(i)]))
      trace.deadCirculations++;
    return circulation.apply(this,args);
  };
  const chase=g.process_this_card_chases;
  g.process_this_card_chases=function(...args) {
    const p=this.players[0];
    const before=p.chases;
    const agility=p.agility;
    if(p===owners[0]&&p.this_card_chases>0&&p.chases>=p.max_chases) trace.wastedChases++;
    const result=chase.apply(this,args);
    const event=trace.events.findLast(e=>e.actor===owners.indexOf(p)&&e.action===trace.action);
    if(event&&mechanics){event.agilitySpent=Math.max(0,agility-p.agility);event.agilityAfterChase=p.agility;}
    if(event&&p.chases>before){event.chaseBlocked=false;event.chaseGranted=true;}
    return result;
  };
  // 记录真实跳过的槽位，不按须弥所在格或固定等级推测废位。
  if(mechanics){
    let skipping=null;
    const skip=g.do_skip_next_card,advance=g.advance_next_card_index;
    g.do_skip_next_card=function(...args){
      const saved=skipping;skipping=this.players[0].skip_next_card_stacks>0?this.players[0]:null;
      try{return skip.apply(this,args);}finally{skipping=saved;}
    };
    g.advance_next_card_index=function(...args){
      if(skipping===this.players[0]&&trace.skips.length<1024)
        trace.skips.push({actor:owners.indexOf(skipping),turn:trace.turn,slot:skipping.next_card_index});
      return advance.apply(this,args);
    };
  }
  trace.begin=(turn,actor)=>{trace.turn=turn;trace.actor=actor;trace.action++;};
  trace.end=()=>{
    if(trace.actor===1){
      const now={defence:actualDef[1],healing:actualHeal[1],healingDemand:offered[1]};
      recoveries.push({turn:trace.turn,defence:now.defence-previousRecovery.defence,
        healing:now.healing-previousRecovery.healing,healingDemand:now.healingDemand-previousRecovery.healingDemand});
      previousRecovery=now;
    }
    if(trace.actor===0&&trace.events.at(-1)?.action!==trace.action) trace.qiWaits++;
    trace.finishAction=trace.action;
    if(trace.actor===0) {
      const p=owners[0];
      trace.turns.push({turn:trace.turn,hp:p.hp,qi:p.qi,attackBuff:p.increase_atk,waterForce:p.force_of_water,
        ...(rootEvents?{def:p.def,defenceGained:value.defence,healingGained:value.healing,guardsGained:value.guards}:{}),
        activeSlots:p.can_play.reduce((sum,v)=>sum+Number(!!v),0)});
    }
  };
  trace.result=()=>({events:trace.events,turns:trace.turns,recoveries,skips:trace.skips,deadCirculations:trace.deadCirculations,wastedChases:trace.wastedChases,
    qiWaits:trace.qiWaits,minHp:Math.max(0,trace.minHp),finishAction:trace.finishAction,fireGeneration:trace.fireGeneration});
  return trace;
}
