'use strict';
// 每席可使用不同策略。返回 undefined 的分支交给示例策略。
const {runTable,card}=require('..');
async function main(){
  const result=await runTable({
    seed:51001,mode:'normal',trace:true,
    makePolicy(seat){
      if(seat!==0)return;
      return {
        choose({kind,options}){
          if(kind==='fate')return options.at(-1);
        },
        act({allowed,spent}){
          const id=allowed.roll?.find(x=>card(x).realm===1);
          if(id&&spent===0)return {action:'roll',id};
        }
      };
    }
  });
  const log=result.events.filter(e=>e.view.seat===0);
  console.log('0 号席名次',result.players[0].rank,'记录决策数',log.length);
  console.log('前五次决策',log.slice(0,5).map(e=>[e.view.round,e.view.kind,e.move]));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
