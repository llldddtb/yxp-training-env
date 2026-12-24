'use strict';
// 仅为离线整桌运行提供一个无权重策略。所有取舍都只用自己的牌和当前候选。
const {preparationOnly}=require('../battle/ji_duel.js');
const {possession}=require('./core.js');

function choice(bundle,{options}) {
  return {id:options[0]};
}

function action({cards},{me,allowed,phase,spent}) {
  const score=id=>{
    const c=cards[id];
    if(!c?.engine||preparationOnly(id))return -100;
    return 5*c.realm+3*c.l+Number(c.tags.includes(1));
  };
  const low=list=>list.reduce((a,b)=>score(a)<=score(b)?a:b);
  const stock=possession(me);
  const size=me.board.length;
  if(phase===0||phase===2||phase===5){
    if(allowed.merge.length&&(stock.length>size||me.hand.length>12))
      return {action:'merge',id:allowed.merge[0]};
    if(phase===2&&me.rolls>0&&spent<(me.tier===5?6:2)&&allowed.roll.length)
      return {action:'roll',id:low(allowed.roll)};
    if(allowed.eat.length&&stock.length>size&&(me.hand.length>12||me.tier<5||phase===5))
      return {action:'eat',id:low(allowed.eat)};
    return {action:phase===5?'ready':'skip'};
  }
  if(phase!==4)throw Error('未定义的准备阶段');
  const sorted=stock.sort((a,b)=>score(b)-score(a));
  const board=[],hand=[];
  for(const id of sorted){
    if(board.length<size&&score(id)>=0)board.push(id);
    else hand.push(id);
  }
  while(board.length<size)board.push(0);
  return {action:'line',board,hand};
}
module.exports={action,choice};
