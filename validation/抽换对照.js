'use strict';
// 同一批回执比较抽换方案，按操作分组取绝对误差，避免首换与续换的偏差相互抵消。
const assert=require('node:assert/strict');
const fs=require('node:fs');
const [out,...files]=process.argv.slice(2);
const data=files.map(f=>JSON.parse(fs.readFileSync(f)));
const [first]=data,labels=data.map(x=>x.trial);
assert(data.length>=2&&new Set(labels).size===data.length);
const kinds=['发牌','同境首换','同境续换','突破轮首换','突破轮续换'];
for(const x of data){
  for(const field of ['stats','totals','cross','repeats','versions','added','allReceipts','scope'])assert.deepEqual(x[field],first[field]);
  assert.deepEqual(Object.keys(x.groups).sort(),Object.keys(first.groups).sort());
}
const result={次数:first.repeats,方案:labels,范围:first.totals,检查:first.cross,额外牌:first.added,
  全部可识别化神换牌:first.allReceipts,加权误差:{},明细:{},分堆:{},牌名偏差:{}};
for(const [key,m] of Object.entries(first.groups)){
  if(key.endsWith('/化神分堆')){
    const z=result.分堆[key]={};
    for(const group of ['门派堆','副职堆']){
      const h=group+'本境界',total=group+'张数';
      z[group]={张数:m[total].actual,实际:m[total].actual?m[h].actual/m[total].actual:null,
        模拟:data.map(x=>{
          const d=x.groups[key];
          assert.equal(d[total].actual,m[total].actual);assert.equal(d[h].actual,m[h].actual);
          return d[total].expected?d[h].expected/d[total].expected:null;
        })};
    }
    continue;
  }
  const z=result.明细[key]={};
  for(const [name,b] of Object.entries(m)){
    const xs=data.map(x=>x.groups[key][name]);
    assert(xs.every(x=>x.n===b.n&&x.actual===b.actual&&x.games===b.games));
    z[name]={局数:b.games,张数:b.n,实测:b.realRate,模拟:xs.map(x=>x.simRate),
      误差:xs.map(x=>x.delta),按局标准误:xs.map(x=>x.se)};
  }
}
// 误差单位为比例。保留所有分项、样本量和按局标准误。每种方案使用相同的实测张数加权。
for(const scope of ['估计/境界5','核对/境界5','境界5','去扩池/境界5','全程可比','全部','各境界分开']){
  const z=result.加权误差[scope]={};
  for(const name of ['本境界','门派']){
    const keys=scope==='各境界分开'?Object.keys(result.明细).filter(k=>/^[^/]+\/境界\d$/.test(k))
      :kinds.map(k=>scope==='全部'?k:k+'/'+scope);
    const parts=keys.map(k=>result.明细[k]?.[name]).filter(Boolean);
    if(!parts.length)continue;
    const n=parts.reduce((v,x)=>v+x.张数,0);
    z[name]={张数:n,组数:parts.length,平均绝对误差:labels.map((_,j)=>parts.reduce((v,x)=>v+x.张数*Math.abs(x.误差[j]),0)/n)};
  }
}
for(const kind of kinds){
  const ids=new Set(data.flatMap(x=>Object.keys(x.names[kind])));
  const n=first.groups[kind].本境界.n;
  const items=[...ids].map(id=>{
    const rows=data.map(x=>x.names[kind][id]||{}),actual=rows[0].实测||0;
    assert(rows.every(row=>(row.实测||0)===actual));
    return {牌号:+id,牌名:rows.find(v=>v.name).name,实测:actual,模拟:rows.map(v=>v.模拟||0)};
  });
  const tv=labels.map((_,j)=>items.reduce((v,row)=>v+Math.abs(row.模拟[j]-row.实测),0)/(2*n));
  result.牌名偏差[kind]={总变差距离:tv,牌号明细:items};
}
fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(result.加权误差));
