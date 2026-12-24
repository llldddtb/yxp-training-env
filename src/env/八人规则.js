'use strict';
// 1.8.10 百家天梯。按头两轮构成的八人环重编号后，训练组的完整开局为同一张表。
// 每行是各位置的对手位置，位置与玩家、实力及终局名次无关。
const opening=[
  [1,0,3,2,5,4,7,6],[7,2,1,4,3,6,5,0],[5,4,7,6,1,0,3,2],
  [3,6,5,0,7,2,1,4],[2,7,0,5,6,3,4,1],[4,5,6,7,0,1,2,3],[6,3,4,1,2,7,0,5]
];
function shuffle(items,random) {
  const a=items.slice();
  for(let i=a.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}
function openingPairs(seats,r){
  return opening[r-1].flatMap((j,i)=>i<j?[{i:seats[i],j:seats[j],ghost:false}]:[]);
}

// 减员或满七轮后只比较最近两轮。镜像不占用源玩家的交手机会。
// 编码仅限桌内 0..7，互战双向记账，镜像只记挑战者单向记录。
function historyOf(recent){
  const real=new Uint8Array(64),copy=new Uint8Array(64);
  for(let k=0;k<Math.min(2,recent.length);k++){
    for(const {i,j,ghost} of recent[recent.length-1-k]){
      if(ghost)copy[i*8+j]||=k+1;
      else real[i*8+j]=real[j*8+i]=real[i*8+j]||k+1;
    }
  }
  // 连续两轮三人局，若两位挑战者互打过对方的镜像，第三轮会出现隔轮真人重赛。
  const [prev,last]=recent.slice(-2);
  const solo=pairs=>pairs?.length===2&&pairs.find(p=>p.ghost);
  const a=solo(prev),b=solo(last);
  return {real,copy,mutual:!!(a&&b&&a.i===b.j&&a.j===b.i)};
}
function penalty(h,i,j,ghost,n){
  const a=h.real[i*8+j],b=h.copy[i*8+j];
  if(ghost)return n===3?0:(a===1||b===1?2:a||b?1:0);
  return a===1?100:a===2&&!(n===3&&h.mutual)?10:0;
}
function score(h,pairs,n){
  return pairs.reduce((v,p)=>v+penalty(h,p.i,p.j,p.ghost,n),0);
}
function match(alive,r,order,recent,random) {
  const n=alive.length;
  if(n<2||n>8||new Set(alive).size!==n||alive.some(i=>!Number.isInteger(i)||i<0||i>7))
    throw Error('存活席位异常');
  if(n===8&&r<=7)return openingPairs(order,r);
  const h=historyOf(recent),stack=[];
  let best=Infinity,ways=0,chosen;
  // 连续三人互镜像后，训练组中隔轮重赛 112 次、其余 55 次。用约 2:1 的经验权重。
  function add(cost){
    if(cost<best){best=cost;ways=0;}
    if(cost!==best)return;
    const weight=n===3&&h.mutual&&h.real[stack[0].i*8+stack[0].j]===2?2:1;
    ways+=weight;
    if(random()*ways<weight)chosen=stack.slice();
  }
  function visit(free,cost,solo){
    if(cost>best)return;
    if(!free.length){
      if(solo==null)return add(cost);
      for(const j of alive)if(j!==solo){
        stack.push({i:solo,j,ghost:true});
        add(cost+penalty(h,solo,j,true,n));
        stack.pop();
      }
      return;
    }
    const [i,...rest]=free;
    for(const j of rest){
      stack.push({i,j,ghost:false});
      visit(rest.filter(x=>x!==j),cost+penalty(h,i,j,false,n),solo);
      stack.pop();
    }
  }
  if(n%2)for(const i of alive)visit(alive.filter(j=>i!==j),0,i);
  else visit(alive,0,null);
  return chosen;
}

function damage(r,d) {
  if(!Number.isInteger(r)||r<1||!Number.isFinite(d)||d<0)throw Error('轮次或生命差无效');
  return r+(d<=20?1+Math.ceil(d/5):5+Math.min(Math.ceil((d-20)/10),2+Math.floor(r/2)))-Number(r<10);
}
const guards=[7,65,83,154];
function school(p,id){
  return p.schools?.some(s=>(s.id??s)===id&&s.enabled!==false);
}
// 点数变化分战中直接变化、败方伤害和一次性保命。胜方、镜像分支都不应消耗本体的保命次数。
function settle(p,opponent,r,won,d,trace,used=new Set()){
  const life=trace.destiny;
  if(!Number.isFinite(life)||!Number.isFinite(trace.kindness)||typeof won!=='boolean')
    throw Error('缺少战斗结算值');
  const has=id=>p.talents.includes(id)&&!used.has(id);
  let loss=0,trigger=0;
  if(!won){
    loss=Math.max(1,damage(r,d)-trace.kindness-Number(!!school(opponent,2011)));
    if(has(45)&&loss%2===0)loss/=2;
    if(has(27))loss=Math.min(loss,20);
    if(has(105)&&loss>=15){loss=0;trigger=105;}
    const guard=guards.find(has);
    // 裂虚界元枪等可能在战中已扣至非正。保命按战前仍在局、结算将耗尽判定。
    if(guard&&(p.life??life)>0&&loss>=life){loss=life-1;trigger=guard;}
  }
  return {loss:Math.abs(loss),life:life-loss,trigger,rolls:(trace.rolls||0)+Number(!!(won&&school(p,2011)))+
    (trigger===7?3:0),body:Math.floor((trace.layers||0)/2),hp:Number(trace.layers>=10)+(trigger===154?4:0)};
}

// endTurn 记一整轮双方行动。先手结束的同一轮，比后手结束少一次行动。
function actions(turn,firstOnly){
  if(!Number.isInteger(turn)||turn<=0||turn>32||typeof firstOnly!=='boolean')throw Error('战斗结束时点不完整');
  return 2*turn-Number(firstOnly);
}
// 同轮排名用结算修为。战斗内修为取实际分支，战后被动与已发动的灵宠牌分开。
const passiveCost=new Map([[9000015,1],[9010015,1],[9020015,2],[202,1],[10202,2],[20202,3],
  [350,1],[7030087,1],[7040087,1]]);
function exitExp(p,won,trace){
  const cost=p.board.reduce((n,i)=>n+(passiveCost.get(i)||0),0)+(trace.animalCost||0);
  const gain=won?0:p.talents.includes(30072)?2:Number(p.talents.includes(20072));
  // 低修为时仍会实际扣费，天梯存在 0 到 -1 及 -1 到 -2 的战后记录。
  return (trace.exp??p.exp)+gain-cost;
}
function compareExit(a,b){
  // 战前已归零者和当场战败者同轮离场时，前者在后。多位战前归零的先后未知。
  if(a.zeroStart||b.zeroStart)return Number(!!b.zeroStart)-Number(!!a.zeroStart);
  return a.actions-b.actions||a.exp-b.exp;
}
function eliminate(results,random){
  const ids=new Set(results.map(x=>x.i));
  if(ids.size!==results.length||!results.length||results.some(x=>!Number.isFinite(x.life)))
    throw Error('参战者缺失、重复或命元无效');
  const alive=results.filter(x=>x.life>0).map(x=>x.i);
  const lost=results.filter(x=>x.life<=0);
  if(lost.some(x=>!Number.isInteger(x.actions)||!Number.isFinite(x.exp)))
    throw Error('淘汰排序缺少行动数或结算修为');
  // 两项相同保留名次区间；合成对局仅为兼容逐席排名，独立随机打破平局。
  const out=shuffle(lost,random).sort(compareExit);
  const ranks=[];
  for(let i=0;i<out.length;){
    let j=i+1;
    while(j<out.length&&!compareExit(out[i],out[j]))j++;
    for(let k=i;k<j;k++)ranks.push({i:out[k].i,rank:results.length-k,
      low:results.length-j+1,high:results.length-i});
    i=j;
  }
  if(alive.length===1)ranks.push({i:alive[0],rank:1,low:1,high:1});
  return {alive,ranks};
}

module.exports={opening,shuffle,openingPairs,historyOf,score,match,damage,settle,guards,
  actions,compareExit,eliminate,exitExp};
