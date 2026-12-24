// 每次从仍有层数的负面种类等概率选择；合并全部路径后取最终状态的众数。
// 相同清除容量的种类按对称状态合并，避免把路径数误当成单种结果概率。
const cache=new Map();
const factorial=n=>{let value=1;for(let i=2;i<=n;i++)value*=i;return value;};

// 托管仅复评本方第一次存在多种结果的清除。等概率抽取仍未清空的种类，按最终清除次数合并路径。
// 只展开短链的小分布。未启用、分支过多、后续清除均沿用手动模拟的联合众数。
function alternatives(counts,amount,times){
  const cap=counts.map(v=>Math.ceil(v/amount));
  if(times>8||cap.filter(v=>v>0).length<2||cap.reduce((a,b)=>a+b,0)<=times)return null;
  let rows=[{hits:counts.map(()=>0),p:1}];
  for(let j=0;j<times;j++){
    const next=new Map();
    for(const {hits,p} of rows){
      const n=cap.reduce((a,b,i)=>a+Number(b>hits[i]),0);
      for(let i=0;i<cap.length;i++)if(cap[i]>hits[i]){
        const v=hits.slice();v[i]++;
        const key=v.join();
        const t=next.get(key);
        if(t)t.p+=p/n;else next.set(key,{hits:v,p:p/n});
      }
    }
    if(next.size>32)return null;
    rows=[...next.values()];
  }
  return rows.length<=4?rows:null;
}
export function mostLikelyDebuffRemoval(counts,amount,times,probe=null) {
  const main=mode(counts,amount,times);
  if(!probe||probe.seen||amount<=0||times<=0||counts.filter(v=>v>0).length<2||
      counts.reduce((s,v)=>s+Math.ceil(v/amount),0)<=times)return main;
  probe.seen=true;
  const rows=alternatives(counts,amount,times);
  if(!rows){probe.limited=true;return main;}
  const pos=rows.findIndex(t=>t.hits.every((n,i)=>n===main[i]));
  if(pos<0)throw Error('清除众数不在实际可达分支中');
  rows.unshift(...rows.splice(pos,1));
  probe.probabilities=rows.map(t=>t.p);
  if(!rows[probe.index])throw Error('清除分支已变化');
  return rows[probe.index].hits;
}
function mode(counts,amount,times) {
  const hits=counts.map(()=>0);
  if(amount<=0||times<=0)return hits;
  const selected=counts.map((n,i)=>({i,capacity:Math.ceil(n/amount)})).filter(x=>x.capacity>0)
    .sort((a,b)=>a.capacity-b.capacity||a.i-b.i);
  if(!selected.length)return hits;
  const total=selected.reduce((sum,x)=>sum+x.capacity,0);
  const n=Math.min(times,total);
  if(n===total){for(const x of selected)hits[x.i]=x.capacity;return hits;}
  if(n<=selected[0].capacity){
    // 尚不会提前清空任何种类时退化为普通多项分布，众数是尽量均分。
    selected.forEach((x,i)=>{hits[x.i]=Math.floor(n/selected.length)+(i<n%selected.length?1:0);});
    return hits;
  }
  const capacities=selected.map(x=>Math.min(n+1,x.capacity)),key=capacities.join(',')+':'+n;
  let mode=cache.get(key);
  if(!mode){
    const groups=[];
    for(let i=0;i<capacities.length;){
      let end=i+1;while(end<capacities.length&&capacities[end]===capacities[i])end++;
      groups.push([i,end]);i=end;
    }
    let states=new Map([['0',{used:capacities.map(()=>0),mass:1}]]);
    for(let step=0;step<n;step++){
      const next=new Map();
      for(const {used,mass} of states.values()){
        const active=used.reduce((sum,v,i)=>sum+Number(v<capacities[i]),0);
        for(const [start,end] of groups)for(let i=start;i<end;){
          let until=i+1;while(until<end&&used[until]===used[i])until++;
          if(used[i]<capacities[i]){
            const moved=used.slice();moved[until-1]++;
            const code=moved.join(','),probability=mass*(until-i)/active;
            const old=next.get(code);
            if(old)old.mass+=probability;else next.set(code,{used:moved,mass:probability});
          }
          i=until;
        }
      }
      states=next;
    }
    let best=-1;
    for(const {used,mass} of states.values()){
      let permutations=1;
      for(const [start,end] of groups){
        let ways=factorial(end-start);
        for(let i=start;i<end;){let until=i+1;while(until<end&&used[until]===used[i])until++;ways/=factorial(until-i);i=until;}
        permutations*=ways;
      }
      // 组内排列分别是不同的最终状态，必须除去排列数才能比较单个状态的概率。
      const probability=mass/permutations;
      if(probability>best+1e-12){best=probability;mode=used;}
    }
    // 缓存只保存容量与清除次数，不保存玩家、卡序或完整概率分布。
    if(cache.size>=256)cache.delete(cache.keys().next().value);
    cache.set(key,mode);
  }
  selected.forEach((x,i)=>{hits[x.i]=mode[i];});
  return hits;
}
