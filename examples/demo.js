'use strict';
const {runTable}=require('..');

async function demo(){
  const data=await runTable({seed:51001});
  console.log('种子 '+data.seed+'，模式 '+data.drawMode+'，共 '+data.round+' 轮、'+data.record.fights+' 场战斗、'+(data.record.ghost||0)+' 次镜像');
  console.table(data.players.map(p=>({
    席位:p.seat,名次:p.rank,末轮:p.turns.at(-1)[0],最高境界:['','炼气','筑基','金丹','元婴','化神'][p.turns.at(-1)[2]],
    获胜场数:p.turns.filter(t=>t[9]===1).length
  })).sort((a,b)=>a.名次-b.名次));
}
demo().catch(e=>{console.error(e);process.exitCode=1;});
