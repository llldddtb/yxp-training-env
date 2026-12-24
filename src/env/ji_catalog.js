'use strict';
// 基础牌池只依赖门派、职业牌编号段和例外张数。职业未选时不引入任何副职牌。
const dan=Object.freeze({sect:4,profession:2});
const copies=new Map([[2000012,3],[2000014,3],[2000015,3]]);
const snapshot=require('../engine/database_snapshot.json');
const retired=new Set(snapshot.retiredSeasonEngineIds);
const normal=new Map();
for(const s of snapshot.stages){
  if(s.stage!=='等级 1'||s.retiredSeason||retired.has(s.engine_id))continue;
  const m=/^1([1-4])\d{4}$/.exec(String(s.engine_id));
  if(!m)continue;
  const sect=+m[1];
  if(!normal.has(sect))normal.set(sect,[]);
  normal.get(sect).push(+s.gameId);
}
function draws(bundle,r,tier,pool=null,spec=dan) {
  const ids=new Set((normal.get(spec.sect)||[]).filter(id=>bundle.cards[id]?.sect===spec.sect));
  if(r>1&&spec.profession)for(let i=1;i<=15;i++)ids.add(spec.profession*1000000+i);
  const candidates=[];
  for(const id of ids) {
    const c=bundle.cards[id];
    if(!c?.engine||!c.realm||c.realm>tier||c.l!==1)continue;
    // 这里只提供基础数量。重抽按实际选中堆的删后总量计算，不能再乘历史倾斜系数。
    const count=pool?pool.get(id):copies.get(id)??(c.realm===5?6:8);
    if(!(count>0))continue;
    candidates.push([id,count]);
  }
  return candidates;
}
module.exports={dan,draws};
