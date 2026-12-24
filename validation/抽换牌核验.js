'use strict';
// 保留真人的轮次、轮初境界、操作数和换出牌。独立洗牌跨轮推进，换入结果只用于记分。
// 这是给定换出动作的牌堆实验，不能据此假定合成手牌恰好能执行整套真人策略。
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {create,bundle,rand,refreshBalance,schoolPool}=require('../src/env/自对局规则.js');
const deck=require('../src/env/演练牌堆.js');
const events=require('../src/env/抽换事件.js');
const {budget,special,reroll}=require('../src/env/ji_pool.js');
const [source,output,num='64',trial='current',scope='strict']=process.argv.slice(2),repeats=Number(num);
assert(['strict','extended'].includes(scope));
// 只在回执对照中改变一个重抽条件。普通演练仍用项目重抽表。
const diagnostics=new Set(['双堆','续换半数','发牌半数','同除数','双倍','半数','合计余量','合计初始','分段对照','发牌合计','化神发牌','化神续换','元婴发牌']);
assert(diagnostics.has(trial)||['base','late','tier5','half','fiveEighths','sum','firstHalf','summary','current','uniform','ladder'].includes(trial));
// uniform 仅用于隔离三种丹药库存差异。操作与重抽公式同 current。
const probability=['current','summary','base','uniform','ladder'].includes(trial)?undefined:historical;
function historical(tier,realm,n,mode,total){
  if(diagnostics.has(trial)){
    const orig=reroll(tier,realm,n,mode);
    if(!orig.p||mode==='first')return orig;
    if(trial==='化神发牌'||trial==='化神续换'||trial==='元婴发牌'){
      const target=trial==='元婴发牌'?4:5,action=trial==='化神续换'?'later':'deal';
      return tier===target&&mode===action?{cross:false,p:.5}:orig;
    }
    if(trial==='双堆')return reroll(tier,realm,total,mode);
    if(trial==='合计余量')return {cross:false,p:Math.min(1,total/1024)};
    // 仅对照姬方生炼丹基础库存，三丹各三张，忽略扩池和已取牌。
    if(trial==='合计初始')return {cross:false,p:[0,120,240,360,475,559][tier]/1024};
    if(trial==='分段对照'||trial==='发牌合计'){
      if(mode==='later')return tier>2?{cross:false,p:.5}:orig;
      if(trial==='发牌合计')return {cross:false,p:Math.min(1,total/1024)};
      if(tier===5)return {cross:false,p:.5};
      return reroll(tier,realm,n,'later');
    }
    if(trial==='同除数')return reroll(tier,realm,n,'later');
    if(trial==='双倍')return reroll(tier,realm,n*2,mode);
    if(trial==='半数'||trial==='发牌半数'&&mode==='deal'||trial==='续换半数'&&mode==='later')return {cross:false,p:.5};
    return orig;
  }
  if(trial==='firstHalf'&&tier===5&&realm<5&&(mode!=='first'||realm>2))
    return {p:0.5,cross:false};
  if(tier===5&&realm<5&&mode!=='first'){
    if(trial==='tier5')return {p:Math.min(1,n/768),cross:false};
    if(trial==='half')return {p:0.5,cross:false};
    if(trial==='fiveEighths')return {p:0.625,cross:false};
    if(trial==='sum')return {p:Math.min(1,total/1024),cross:false};
  }
  const retry=reroll(tier,realm,n,mode);
  if(trial==='late'&&tier>=4&&realm<tier&&mode!=='first')
    retry.p=Math.min(1,n/(mode==='deal'?1024:768));
  return retry;
}
assert(Number.isInteger(repeats)&&repeats>0);
const {stats,games}=JSON.parse(fs.readFileSync(source));
// 当前核验与普通演练共用真实初始库存。仅两种历史对照使用按境界等量的丹药。
const {pool,normal}=create(1,0,{},true),catalog=bundle.cards;
const uniform=trial==='uniform'||trial==='summary';
const simulated=uniform?events.uniformPool:pool;
const applied={},extended=scope==='extended';
const base=i=>catalog[i]?.base??i;
const totals={},cross={},groups={},ledger={},versions={},examples=[],outliers={},names={},added={},allReceipts={};
function inc(o,k,v=1){o[k]=(o[k]||0)+v;}
function verify(k,ok){const z=cross[k]??={n:0,hit:0};z.n++;z.hit+=Number(ok);}
function metric(obj,key,real,sim){
  const z=obj[key]??={n:0,actual:0,expected:0};
  z.n++;z.actual+=Number(real);z.expected+=sim;
}
function score(byGame,key,ids,batches,tier,checkCard){
  const n=ids.length;
  const weight=n/batches.length;
  const tests={本境界:i=>catalog[i].realm===tier,门派:i=>normal.has(i)};
  for(let j=1;j<=tier;j++)tests['境界'+j]=i=>catalog[i].realm===j;
  const z=byGame[key]??={};
  for(const [label,test] of Object.entries(tests)){
    const real=ids.filter(test).length,p=batches.filter(test).length*weight;
    metric(z,label,real,p);z[label].n+=n-1;
  }
  if(checkCard){
    const k=key.split('/')[0];
    const cards=names[k]??={};
    for(const i of ids)inc(cards[i]??={name:catalog[i].name},'实测');
    for(const i of batches)inc(cards[i]??={name:catalog[i].name},'模拟',weight);
  }
}
function merge(group){
  for(const [key,metrics] of Object.entries(group))for(const [name,row] of Object.entries(metrics)){
    const part=groups[key]??={};
    const a=part[name]??={n:0,actual:0,expected:0,games:0,squares:[]};
    a.games++;a.n+=row.n;a.actual+=row.actual;a.expected+=row.expected;
    a.squares.push([row.actual-row.expected,row.n]);
  }
}
function finish(){
  for(const [key,metrics] of Object.entries(groups))for(const x of Object.values(metrics)){
    if(key.endsWith('/化神分堆')){
      // 分堆的两项都是张数，实际和模拟各用各自的堆内总张数作分母。
      delete x.squares;delete x.n;continue;
    }
    const n=x.games,diff=(x.actual-x.expected)/x.n;
    x.realRate=x.actual/x.n;x.simRate=x.expected/x.n;x.delta=diff;
    // 按桌聚类，避免把一桌的连换当成相互独立。少于两桌时不给标准误。
    x.se=n<2?null:Math.sqrt(n/(n-1)*x.squares.reduce((s,[e,m])=>s+(e-m*diff)**2,0))/x.n;
    delete x.squares;
  }
}
function processGame(g){
  const version=String(+g.version.slice(-2)),byGame={};
  const paths=Array.from({length:repeats},(_,k)=>{
    const seed=parseInt(g.key.slice(0,7),16);
    return {p:{pool:new Map(simulated),uniform,ladderEstimate:trial==='ladder',normal,extraPool:[],deck:deck.init(simulated),me:{tier:1}},
      random:rand(seed,k,1,79)};
  });
  const stock=new Map(pool);
  let last=0,prefix=true,clean=true,plain=true;
  const full=g.rows.length===g.length&&g.rows.every((y,i)=>y.r===i+1);
  if(full)inc(totals,'轮次连续至终局');
  for(const a of g.rows){
    const {r,tier,level,deal,job}=a;
    const rolls=extended?a.rolls.map((pair,k)=>pair||a.recovered?.[k]||null):a.rolls;
    inc(versions,version+'/轮');inc(versions,version+'/换牌回执',rolls.filter(Boolean).length);
    const budgetInput={r:r-1,me:{rolls:a.prevEnd,schools:a.prevSchools.map(id=>({id})),talents:a.prevTalents,tier},
      pool:{cap:a.cap}};
    // 上轮的生命不可读时，依赖低命元的换牌奖励不参与比较。
    if(!a.prevSchools.includes(23075)&&a.cap>0){
      const initial=budget(budgetInput).next,bonus=refreshBalance(a.prevSchools,r);
      const guide=budget({...budgetInput,pool:{...budgetInput.pool,guide:true}}).next;
      const period=r<12?'前11轮':r===12?'第12轮':'第13轮起';
      verify('演练发放含折算',guide+bonus===a.start);
      verify('演练发放/'+period,guide+bonus===a.start);
      verify('赛季发放/'+period,initial+bonus===a.start);
      verify('常规发放',initial===a.start);verify('含未刷新折算',initial+bonus===a.start);
      if(initial+bonus!==a.start)examples.push([g.key,r,a.prevEnd,a.cap,initial+bonus,a.start,a.prevSchools]);
    }
    const {auto,kinds,standard,reason}=events.batch(a,extended);
    const original=(deal||[]).concat(r===2?job:[]);
    verify('轮初牌数符合基准',!!deal&&original.length===deck.dealKinds(r).length);
    if(r===2)verify('先门派再副职',deal?.length===2&&deal.every(i=>normal.has(i))&&job.length===1);
    if(standard&&!reason){
      const sect=auto.filter(i=>normal.has(i)).length;
      const ok=r===1?sect===5:r>=12?[2,3].includes(sect):sect===2;
      verify('常规发牌组成',ok);
      if(!ok)inc(outliers,'发牌/'+version+'/'+r);
    }
    if(last+1!==r)prefix=false;
    last=r;
    // 只用轮初实际报出的键核对。战绩中的轮末字典可能保留牌离手前的余量。
    if(prefix&&standard){
      for(const i of auto)stock.set(i,stock.get(i)-1);
      for(const [key,n] of Object.entries(a.pool)){
        const i=+key;
        if(!stock.has(i))continue;
        verify('连续余量',stock.get(i)===n);
        verify('连续余量/版本'+version,stock.get(i)===n);
        if(stock.get(i)!==n)inc(ledger,stock.get(i)-n);
      }
    }
    const all=rolls.every(Boolean);
    const ordinary=rolls.filter(b=>b&&!special.has(base(b[0])));
    const extras=new Map(a.prevSchools.flatMap(id=>schoolPool(id,r).map(([card])=>[card,id])));
    const boosted=a.schools.some(i=>i===25012||i===16002||i===2016);
    // 额外牌只按上轮已选的仙命和本轮轮号追溯。最窄一组去掉已知扩池和突破抽牌的整个后续前缀。
    if(boosted||a.schools.some(id=>id===31049||schoolPool(id,r).length))plain=false;
    for(const [k,pair] of rolls.entries()){
      if(!pair||special.has(base(pair[0])))continue;
      const [i,j]=pair,t=k<(a.beforePromotion??0)?tier:level;
      verify('换入不超轮末境界',catalog[j]?.realm<=level);
      verify('按已知时点不越境',catalog[j]?.realm<=t);
      verify('基础两堆可解释',pool.has(j));
      verify('含先前已选仙命的牌种',pool.has(j)||extras.has(j));
      if(!pool.has(j))inc(added,(extras.get(j)??'未知')+'/'+(catalog[j]?.name||j));
      if(!pool.has(j))inc(outliers,'换入/'+(catalog[j]?.name||j));
      if(t===5&&pool.has(j)&&pool.has(base(i))&&!boosted&&all&&ordinary.length===rolls.length){
        const kind=(tier===level?'同境':'突破轮')+(k?'续换':'首换');
        const row=allReceipts[kind]??={张数:0,本境界:0};
        row.张数++;row.本境界+=Number(catalog[j].realm===5);
      }
    }
    if(!prefix||!standard){prefix=false;clean=false;continue;}
    if(reason)inc(totals,'扩展/'+reason);
    if(extended)inc(totals,'恢复换牌',rolls.filter((pair,k)=>pair&&!a.rolls[k]).length);
    const batch=[];
    for(const {p,random} of paths){
      p.round=r;p.me.tier=tier;
      for(const kind of kinds)batch.push(deck.deal(p,kind,random,catalog,probability));
      if(p.deck.emptyDeals){
        inc(applied,'轮初空堆转抽',p.deck.emptyDeals);
        p.deck.emptyDeals=0;
      }
    }
    assert(batch.every(Boolean));
    const record=(kind,ids,sim,t,detail)=>{
      // 实录仅计基础牌。模拟也按相同条件对完整一批计分，扩池抽取仍会实际推进牌堆。
      const size=ids.length;
      if(sim.some(i=>!pool.has(i))){
        const keep=[];
        for(let j=0;j<sim.length;j+=size){
          const row=sim.slice(j,j+size);
          if(row.every(i=>pool.has(i)))keep.push(...row);
        }
        assert(keep.length>0,'本轮普通抽取无可比分支，请增加复算次数');
        inc(applied,'条件外批次',(sim.length-keep.length)/size);
        sim=keep;
      }
      score(byGame,kind,ids,sim,t,true);
      const split=version==='11'?'核对':'估计';
      if(kind==='发牌'&&t>=4){
        // 分清发牌时的境界和本轮突破后的境界，按实际发生的批次分层。
        const key=kind+'/版本'+version+'/境界'+t+'/';
        for(const cut of ['第'+r+'轮',tier===level?'未突破':'当轮突破',plain?'无扩池等事件':'含扩池等事件'])
          score(byGame,key+cut,ids,sim,t,false);
        for(const [group,test] of [['门派堆',i=>normal.has(i)],['副职堆',i=>!normal.has(i)]]){
          const raw=ids.filter(test),drawn=sim.filter(test);
          if(raw.length&&drawn.length)score(byGame,key+group,raw,drawn,t,false);
        }
      }
      for(const key of ['第'+r+'轮','境界'+t,'版本'+version,'版本'+version+'/境界'+t,split+'/境界'+t,detail,...(full?['完整桌']:[])])
        score(byGame,kind+'/'+key,ids,sim,t,false);
      if(t===5){
        if(plain)score(byGame,kind+'/去扩池/境界5',ids,sim,t,false);
        // 分母也要按各自模拟抽中的堆计算，不能用真人换入的堆来指定模拟结果。
        for(const [group,test] of [['门派堆',i=>normal.has(i)],['副职堆',i=>!normal.has(i)]]){
          const raw=ids.filter(test),batch=sim.filter(test);
          const out=byGame[kind+'/'+split+'/化神分堆']??={};
          metric(out,group+'本境界',raw.filter(i=>catalog[i].realm===5).length,batch.filter(i=>catalog[i].realm===5).length*size/sim.length);
          metric(out,group+'张数',raw.length,batch.length*size/sim.length);
        }
      }
    };
    if(auto.length)record('发牌',auto,batch,tier,r>=12?'后期':'前期');
    if(!all){prefix=false;clean=false;continue;}
    // 以弹窗相对回执的位置定位突破。缺主日志的突破轮继续单列，不能用换入结果推断先后。
    const before=a.beforePromotion??0;
    assert(Number.isInteger(before)&&before>=0&&before<=rolls.length);
    const todo=trial==='current'||trial==='uniform'||trial==='ladder'||diagnostics.has(trial)?events.actions(a):[];
    const applyAt=(k,early=false)=>{
      for(const step of todo)if(step.k===k&&!!step.early===early){
        inc(applied,step.name,step.n??1);
        for(const {p,random} of paths)events.execute(p,step,random);
      }
    };
    applyAt(0,true);
    const promote=()=>{for(const {p,random} of paths){p.me.tier=level;deck.sync(p,catalog,random);}};
    if(!before)promote();
    for(const [k,[id,j]] of rolls.entries()){
      if(k===before&&k>0)promote();
      applyAt(k);
      const current=k<before?tier:level;
      const i=base(id);
      if(special.has(i)){inc(totals,'前缀特殊置换');continue;}
      if(pool.has(i))stock.set(i,Math.max(0,stock.get(i)-(normal.has(i)?3:2)));
      if(pool.has(j))stock.set(j,stock.get(j)-1);
      const batch=paths.map(({p,random})=>deck.draw(p,r===1?'sect':'any',random,catalog,k?'later':'first',null,i,probability));
      assert(batch.every(Boolean));
      if(!pool.has(j)||!pool.has(i)||boosted||rolls.some(b=>special.has(base(b[0])))){
        inc(totals,'特殊或非基础');continue;
      }
      const kind=(tier===level?'同境':'突破轮')+(k?'续换':'首换');
      record(kind,[j],batch,current,r>=12?'后期':'前期');
      if(tier!==level)score(byGame,kind+'/'+(a.beforePromotion==null?'未定序':k<before?'突破前':'突破后')+'/境界'+current,[j],batch,current,false);
    }
    if(before&&before===rolls.length)promote();
    applyAt(rolls.length);
    for(const {p} of paths){
      const expected=[0,0];
      for(const [i,n] of p.pool){
        assert(n>=0);
        const job=!normal.has(i)&&!p.extraPool.includes(i);
        if(catalog[i].realm<=level&&(!job||r>1))expected[Number(job)]+=n;
      }
      assert(p.deck.stacks.every((pile,g)=>pile.length===expected[g]));
    }
    inc(totals,'连续轮');if(level!==tier)inc(totals,'突破轮');
  }
  if(full&&clean){
    inc(totals,'发牌数及回执完整到终局');
    inc(totals,'全程可比轮',g.rows.length);
    inc(totals,'全程可比换牌回执',g.rows.reduce((n,a)=>n+a.rolls.length,0));
    inc(versions,version+'/全程可比桌');
    // 到本人终局才知道是否全程可比。不把仅前缀完整的局混入这一组。
    for(const [kind,metrics] of Object.entries(byGame))if(!kind.includes('/'))
      byGame[kind+'/全程可比']=metrics;
  }
  if(byGame.发牌)inc(totals,'从首轮连续演练');
  merge(byGame);
}
for(const game of games)processGame(game);
finish();
const result={stats,trial,scope,applied,repeats,totals,versions,cross,ledger,examples,outliers,added,allReceipts,groups,names};
fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({totals,cross,examples}));
for(const [id,z] of Object.entries(groups))if(!id.includes('/')||id.endsWith('境界5'))
  console.log(id,z.门派.n,...[z.本境界,z.门派].map(x=>[x.realRate,x.simRate,x.se].map(y=>y?.toFixed(4))));
