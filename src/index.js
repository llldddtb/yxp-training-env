'use strict';
const {game}=require('./env/自对弈.js');
const {bundle}=require('./env/core.js');
const {preparationOnly}=require('./battle/ji_duel.js');
const base=require('./env/baseline.js');

// 对外只交给策略可见信息的副本，绝不传入玩家对象、牌堆顺序或本轮对手阵容。
function card(id){
  if(!Number.isSafeInteger(id))return null;
  const info=bundle.cards[id];
  return info?{...structuredClone(info),playable:!!info.engine&&!preparationOnly(id)}:null;
}
function publicView(p){
  if(!p)return null;
  const {hero,job,tier,life,board,exp,hp,body,cap,talents,schools}=p;
  return {hero,job,tier,life,board,exp,hp,body,cap,talents,schools:schools?.map(s=>({id:s.id}))};
}
function ownView(me){
  const {field,...own}=me;
  return {...own,field:(field||[]).map(publicView)};
}
function legal(q){
  if(q.phase===4)return {line:true};
  const options={...q.allowed};
  if(q.phase!==2||q.me.rolls<=0)options.roll=[];
  if(q.phase===5)options.ready=q.me.hand.length<=12;
  else options.skip=true;
  return options;
}
function assertMove(q,move){
  if(!move||typeof move!=='object')throw Error('动作应为对象');
  const allowed=legal(q),{action,id}=move;
  if(typeof action!=='string'||!Object.hasOwn(allowed,action))throw Error('当前阶段不可使用该动作');
  if(action==='line'){
    const {board,hand}=move;
    if(!Array.isArray(board)||!Array.isArray(hand)||board.length!==q.me.board.length||
       !board.some(Boolean)||board.some(i=>i!==0&&(!Number.isSafeInteger(i)||!card(i)?.playable))||
       hand.some(i=>!Number.isSafeInteger(i)||i<=0))
      throw Error('定阵需要合法槽位和手牌');
    // 具体的牌号与持有数量守恒由环境在写入时再次核对。
  }else if(Array.isArray(allowed[action])?!allowed[action].includes(id):allowed[action]!==true){
    throw Error('该动作或所选牌号不可用');
  }
}
function attach(p,policy,events){
  p.selectChoice=(bundle,q)=>{
    const view=structuredClone({seat:p.seat,round:q.r,kind:q.kind,stage:q.stage,options:q.options,me:ownView(p.me)});
    const pending=events?structuredClone(view):null;
    const id=policy?.choose?.(view)??base.choice(bundle,q).id;
    if(!Number.isSafeInteger(id)||!q.options.includes(id))throw Error('选择不在本轮候选中');
    if(events)events.push({view:pending,move:{id}});
    return {id};
  };
  p.selectAction=async(bundle,q)=>{
    const view=structuredClone({seat:p.seat,round:q.r,kind:'prepare',phase:q.phase,me:ownView(q.me),
      prev:publicView(q.prev),allowed:legal(q),spent:q.spent,startTier:q.startTier});
    const pending=events?structuredClone(view):null;
    const chosen=await policy?.act?.(view);
    const move=structuredClone(chosen??base.action(bundle,q));
    assertMove(q,move);
    if(events)events.push({view:pending,move:structuredClone(move)});
    return move;
  };
}

// 引擎在一段计算中临时设置进程内随机源。禁止并行重入，避免两个种子相互污染。
let running=false;
async function runTable({seed=51001,mode='normal',makePolicy,trace=false}={}){
  if(running)throw Error('同一进程请依次等待每桌结束');
  if(makePolicy!==undefined&&typeof makePolicy!=='function')throw TypeError('makePolicy 必须是函数');
  const events=trace?[]:null;
  running=true;
  try{
    const result=await game(seed,mode,p=>{
      const policy=makePolicy?.(p.seat);
      if(policy!=null&&(typeof policy!=='object'||typeof policy.then==='function'))throw TypeError('每席策略工厂需要同步返回对象');
      attach(p,policy,events);
    });
    if(result.error)throw Error('种子 '+seed+' 第 '+result.round+' 轮未完成，'+result.error);
    if(result.record.undecided||!result.players?.every(p=>p.rank>=1&&p.rank<=8)||
       new Set(result.players.map(p=>p.rank)).size!==8)throw Error('本桌有未判战斗或缺少名次');
    if(events)result.events=events;
    return result;
  }finally{running=false;}
}
module.exports={runTable,card};
