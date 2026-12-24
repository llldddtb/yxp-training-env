'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {matrix,create,applySchool,schoolRewards,refreshBalance,bundle,rand}=require('../src/env/自对局规则.js');
const {actions,settle,compareExit,historyOf,match,score}=require('../src/env/八人规则.js');
const deck=require('../src/env/演练牌堆.js');

function fighter(hp,exp,board=[10000001,10000001,10000001]){
  return {hero:4000004,job:1,tier:1,body:0,cap:6,life:100,hp,exp,board,hand:[],talents:[183],schools:[]};
}
async function fight(me,opp,extra={}){
  const res=await matrix({r:8,me,opp,tableSettlement:true,battleSeed:71,...extra});
  const v=res.values?.[0]?.[0];
  assert(v?.branches,res.error||v?.error);
  return v;
}

test('裁判到第64次单方行动比较血量，两种先后手及平血均正确',async()=>{
  const a=fighter(10000,3),b=fighter(9000,4);
  for(const [one,two] of [[a,b],[b,a],[a,a]]){
    const result=await fight(one,two);
    for(const [j,[first,outcome,hp,hp2,t]] of result.branches.entries()){
      const z=result.settlements[j];
      assert(z.atLimit);
      assert.equal(actions(t,z.firstOnly),64);
      assert.equal(outcome,hp===hp2?(first?'win':'lose'):hp>hp2?'win':'lose');
      if(one===two)assert.equal(hp,hp2);
    }
  }
  assert.equal(actions(32,true),63);
  assert.throws(()=>actions(33,false));
});
test('首次行动致死不再执行后手，复核模式可单独按实录指定先手',async()=>{
  const a=fighter(1,3),b=fighter(1,2);
  for(const first of [false,true]){
    const v=await fight(a,b,{replayFirst:first});
    assert.equal(v.branches[0][0],first);
    assert.equal(v.branches[0][4],1);
    assert(v.settlements[0].firstOnly);
    assert.equal(v.settlements[0].atLimit,false);
  }
});
test('轮到后手时内伤在回合开始致死，即使未出牌也计第二次行动',async()=>{
  // 瘴气符给对方两层内伤。后手只有一血，回合开始死亡，不能再打破空爪。
  const p=fighter(100,3,[3000008,10000001,10000001]),o=fighter(1,2,[10000007,10000001,10000001]);
  for(const first of [true,false]){
    const v=await fight(first?p:o,first?o:p,{replayFirst:first});
    const [,outcome,hp,hp2,t]=v.branches[0];
    assert.equal(actions(t,v.settlements[0].firstOnly),2);
    assert.deepEqual([outcome,hp,hp2],first?['win',100,-1]:['lose',-1,100]);
  }
});
test('千里神行符追击破空爪致死，两张牌合计一次行动',async()=>{
  const p={...fighter(100,3,[3000013,10000007,10000001]),tier:5};
  const v=await fight(p,fighter(10,2),{replayFirst:true});
  const [,outcome,hp,hp2,t]=v.branches[0];
  assert.deepEqual([outcome,hp,hp2,actions(t,v.settlements[0].firstOnly)],['win',100,-2,1]);
});
test('负修为用于整桌判先和战后结算，常规预测仍拒绝缺失或负值',async()=>{
  const {exitExp}=require('../src/env/八人规则.js');
  const p=fighter(30,-1),o=fighter(30,0);
  for(const first of [true,false]){
    const v=await fight(first?o:p,first?p:o);
    assert.deepEqual(v.branches.map(b=>b[0]),[first]);
    assert.equal(v.settlements[0].sides[Number(first)].exp,-1);
  }
  assert.equal(exitExp({...p,board:[9000015]},false,{exp:-1}),-2);
  for(const [exp,tableSettlement] of [[-1,false],[undefined,true],[-0.5,true]]){
    const res=await matrix({r:1,me:{...p,exp},opp:o,tableSettlement});
    assert.match(res.error||res.values[0][0].error,/cultivation/);
  }
});
test('新选的天衍卜卦无上场存卦，已持有时不猜缺失层数',async()=>{
  const {replay}=require('../validation/八席战斗复核.js');
  const side=(i,skills)=>({i,ok:true,hero:4000004,job:1,life:100,
    start:{level:1,exp:2-i,talents:[183],usedCards:[10000001,10000001,10000001],ownHand:[],
      xianMoStrategies:skills},result:{first:!i,won:!i,diff:1}});
  const me=side(0,[7024]),foe=side(1,[]);
  for(const [last,allowed] of [[null,false],[[7024],false],[[2011],true]]){
    const previous=last&&new Map([[0,side(0,last)]]);
    const result=await replay(6,me,foe,382,true,false,previous);
    if(allowed)assert(result.sides,result.reason);
    else assert.match(result.reason,/卜卦缺少上场保存卦象/);
  }
});
test('互镜像后隔轮重赛是可选项，仍不立即真人重赛',()=>{
  const recent=[[{i:1,j:2},{i:0,j:1,ghost:true}],[{i:0,j:2},{i:1,j:0,ghost:true}]];
  const h=historyOf(recent);
  assert(h.mutual);
  assert.equal(score(h,recent[0],3),0);
  assert(score(h,recent[1],3)>0);
  const random=rand(745,0,5,1);
  let repeat=0;
  for(let i=0;i<600;i++){
    const p=match([0,1,2],18,null,recent,random);
    assert.equal(score(h,p,3),0);
    if(p[0].i===1&&p[0].j===2)repeat++;
  }
  assert(repeat>345&&repeat<455);
  assert(!historyOf([[{i:1,j:2},{i:0,j:2,ghost:true}],recent[1]]).mutual);
});
test('雁影化身可以在战中命元已耗尽时保命，不能复用，开战已归零不触发',()=>{
  const p={life:1,talents:[65]},trace={destiny:-3,kindness:0};
  const z=settle(p,{},15,false,102,trace);
  assert.deepEqual([z.trigger,z.life,z.loss],[65,1,4]);
  assert(settle(p,{},15,false,102,trace,new Set([65])).life<0);
  assert.equal(settle({...p,life:0},{},15,false,102,trace).trigger,0);
  assert(compareExit({zeroStart:true,actions:64},{actions:1})<0);
  assert.equal(compareExit({zeroStart:true,actions:7},{zeroStart:true,actions:8}),0);
});
test('第10、12、13轮的保底抽牌各扣一次库存，已有同名牌不再扣',()=>{
  for(const [id,r,card] of [[6013,10,336],[14022,12,10000090],[6016,13,339]]){
    const p=create(13,1,{});p.round=1;applySchool(p,id);
    p.me.tier=5;p.me.exp=70;p.round=r;
    deck.sync(p,bundle.cards,rand(13,1,r,1));
    const left=p.pool.get(card);
    assert(left>0);
    schoolRewards(p,r-1);assert(!p.me.hand.includes(card));
    schoolRewards(p,r);schoolRewards(p,r+1);
    assert.equal(p.me.hand.filter(i=>i===card).length,1);
    assert.equal(p.pool.get(card),left-1);assert.equal(p.me.exp,69);
  }
  const p=create(14,0,{});p.round=1;applySchool(p,6013);p.me.hand=[336];
  const old=p.pool.get(336);schoolRewards(p,10);assert.equal(p.pool.get(336),old);
});
test('换牌之道和未刷新次数按时发放，全能副职增量只入副职堆',()=>{
  const p=create(12,1,{});p.round=1;applySchool(p,25005);
  schoolRewards(p,3);assert.equal(p.me.rolls,0);
  p.me.tier=3;schoolRewards(p,5);schoolRewards(p,6);assert.equal(p.me.rolls,9);
  assert.equal(refreshBalance([24011],13),3);
  assert.equal(refreshBalance([24011],12),0);
  assert.equal(refreshBalance([25013],13,3),2);
  const old=new Map(p.pool);applySchool(p,16002);
  assert.equal(p.me.rolls,19);
  assert(p.pool.size>old.size);assert.equal(p.pool.get(2000015),3);
  for(const [i,n] of p.pool)if(!old.has(i))assert(n===4&&!p.normal.has(i)&&bundle.cards[i].realm===5);
});
test('突破洗两堆保留余量，连续换牌耗尽同名牌后不出现负数',()=>{
  const p=create(42,1,{}),random=rand(42,1,2,1);p.round=2;
  for(let i=0;i<3;i++)deck.draw(p,'any',random,bundle.cards,i?'later':'first',null,10000001);
  assert.equal(p.pool.get(10000001),0);
  const before=new Map(p.pool);
  p.me.tier++;deck.sync(p,bundle.cards,random);
  assert.deepEqual(p.pool,before);assert.equal(p.deck.since,0);
  assert(!p.deck.stacks.flat().includes(10000001));
  assert.equal(deck.visible(p,3).first,false);
});
test('逍遥连音复制化神梦牌保留境界，曳影剑阵仙命可按原阵执行',async()=>{
  const p={...fighter(1200,3,[10341,0,10000001]),tier:5,schools:[{id:5005,stateKnown:true}]};
  const o={...fighter(1100,4,[213,1000001,1000001]),tier:5,hero:1000006,talents:[193]};
  const v=await fight(p,o);
  assert(v.branches.every(b=>b[4]>0&&b[4]<=32));
});
test('不同的准备期条目可以共用旧编号，相同百家编号仍应报错',async()=>{
  const p=fighter(100,50),o=fighter(110,44);
  for(const [a,b] of [[15016,25008],[15021,25004],[15014,25007]]){
    p.schools=[{id:a},{id:b}];
    const v=await fight(p,o);
    assert(v.branches.length>0);
    assert.equal(v.settlements[0].sides[0].exp,p.exp);
  }
  p.schools=[{id:15016},{id:15016}];
  const res=await matrix({r:7,me:p,opp:o,tableSettlement:true});
  assert.match(res.error||res.values[0][0].error,/重复/);
});
test('梦·神来之笔两境界都能抽到返虚，复制池限一级灵宠、法宝和秘术',async()=>{
  const {GameState,ready}=await import('../src/engine/gamestate_full.js');
  await ready;
  const {stages}=await import('../src/engine/database.js');
  const expected=new Set(stages.filter(s=>s.stage==='等级 1'&&s.layer!=='赛季'&&s.status!=='仅准备阶段'&&
    ['元婴','化神','返虚'].includes(s.realm)&&JSON.parse(s.tags).some(t=>['灵宠','法宝','秘术'].includes(t))).map(s=>s.engine_id));
  for(const source of ['D24014','D24015']){
    const g=new GameState(),seen=new Set();
    g.players[0].currently_triggering_card_id=source;
    g.trigger_card=id=>seen.add(id);
    for(let i=0;i<256;i++){
      g.random=()=>i/256;
      g.trigger_replay_card_from_next_random_outcome();
    }
    assert(seen.has('406011'),'应包含裂虚界元枪');
    assert.deepEqual(seen,expected);
  }
});
test('曳影剑阵仙命对四种剑牌判定均生效',async()=>{
  const {GameState,ready}=await import('../src/engine/gamestate_full.js');
  await ready;
  const g=new GameState();
  g.players[0].yeying_sword_formation=true;
  for(const key of ['is_cloud_sword','is_spirit_sword','is_unrestrained_sword','is_sword_formation'])
    assert(g[key]('615031'),key);
});
test('普通换牌逐境界核对首换、续换、自动发牌的重抽表及概率上限',()=>{
  const {reroll}=require('../src/env/ji_pool.js');
  const deal=[0,0,512,1024,2048,4096],later=[0,0,512,1024,1024,1024];
  for(let t=1;t<=5;t++)for(let v=1;v<=t;v++)for(const n of [2,80,300,1200,5000]){
    for(const mode of ['first','later','deal']){
      const cross=mode==='first'&&v<t&&v<=2;
      const p=v===t?0:cross?1:Math.min(1,n/(mode==='deal'?deal:later)[t]);
      assert.deepEqual(reroll(t,v,n,mode),{p,cross});
    }
  }
});
test('三种特殊丹药各三张，副职在第二轮两张门派之后启用',()=>{
  const {ledger}=require('../src/env/ji_pool.js');
  const p=create(607,0,{},true),random=rand(607,0,1,4);
  const counts=Array.from({length:5},()=>[0,0]);
  for(const [i,n] of p.pool)counts[bundle.cards[i].realm-1][Number(!p.normal.has(i))]+=n;
  assert.deepEqual(counts,[[96,24],[96,24],[96,24],[96,19],[72,12]]);
  p.round=1;
  for(const kind of deck.dealKinds(1))assert(p.normal.has(deck.draw(p,kind,random,bundle.cards)));
  assert.deepEqual(p.deck.stacks.map(x=>x.length),[91,0]);
  p.round=2;
  for(let j=0;j<2;j++)deck.draw(p,'sect',random,bundle.cards);
  assert.deepEqual(p.deck.stacks.map(x=>x.length),[89,0]);
  assert(!p.normal.has(deck.draw(p,'job',random,bundle.cards)));
  assert.deepEqual(p.deck.stacks.map(x=>x.length),[89,23]);
  const book=ledger(bundle,{me:p.me,r:2,pool:deck.visible(p,0)});
  const extra=new Set(['洗髓丹','锻体玄丹','悟道丹']);
  const live=create(607,0,{}).pool;
  for(const [id,n] of live){
    const c=bundle.cards[id],qty=extra.has(c.name)?3:c.realm===5?6:8;
    assert.equal(n,qty);assert.equal(book.cards.get(id).added,qty);
    assert.equal(p.deck.added.get(id),qty);
  }
});
test('三丹各三张后按累计加入数选堆，化神阶段不会固定按八成抽门派',()=>{
  for(const [tier,n,m] of [[3,288,72],[4,384,91],[5,456,103]]){
    for(const [bias,sect] of [[-1e-6,true],[1e-6,false]]){
      const p=create(137,0,{},true);p.round=12;p.me.tier=tier;
      deck.sync(p,bundle.cards,rand(137,0,12,8));
      assert.deepEqual(p.deck.stacks.map(s=>s.length),[n,m]);
      deck.removeFront(p,2000001,2);
      const values=[n/(n+m)+bias,.9999];
      const id=deck.draw(p,'any',()=>values.shift(),bundle.cards);
      assert.equal(p.normal.has(id),sect);
    }
  }
});
test('按总结先发后突破，第十一轮元婴发牌，前十轮用六次后可带二十九次上化神',()=>{
  const {income,budget}=require('../src/env/ji_pool.js');
  const {start}=require('../src/env/自对局规则.js');
  const p=create(81,0,{},true),random=rand(81,0,1,53);
  let grants=0,draws=0;
  for(let r=1;r<=15;r++){
    p.round=r;
    const gain=r<=9?3:r<=12?4:6;
    const b=budget({me:p.me,r:r-1,pool:deck.visible(p,0)});
    assert.equal(b.grant,gain);
    if(r<=10)grants+=gain;
    p.me.rolls=b.next;
    for(const kind of deck.dealKinds(r)){
      const id=deck.draw(p,kind,random,bundle.cards);
      assert(bundle.cards[id].realm<=p.me.tier);draws++;
    }
    if([3,5,8,11].includes(r)){
      p.me.tier++;deck.sync(p,bundle.cards,random);
    }
    if(r===9)p.me.rolls-=6;
    if(r===10)assert.deepEqual([grants,p.me.rolls],[31,25]);
    if(r===11)assert.deepEqual([p.me.tier,p.me.rolls,draws],[5,29,35]);
    if(r===12)assert.equal(draws,39);
  }
  assert.equal(draws,51);
  assert.deepEqual([income(12),income(13)],[4,6]);
  const q=create(82,0,{},true);q.schedule=[];q.me.tier=4;q.me.rolls=25;
  start(q,11);assert.equal(q.me.rolls,29);
  assert.equal(q.me.hand.length,3);assert(q.me.hand.every(i=>bundle.cards[i].realm<=4));
  q.me.rolls=0;q.me.tier=5;start(q,12);assert.equal(q.me.rolls,4);
  assert.equal(q.me.hand.length,7);
  start(q,13);assert.equal(q.me.rolls,10);
  for(const r of [12,13,20]){
    const next=n=>budget({me:{rolls:n,tier:5},r:r-1,pool:{guide:true}}).next;
    assert.equal(next(25),r===12?29:31);
    assert.equal(next(26),26);
  }
});
test('固定顺序前删，累计张数选堆，重抽只插回一次，空堆转另一堆',()=>{
  const cards={1:{realm:1},2:{realm:2},3:{realm:3},4:{realm:5},5:{realm:1}};
  function run(mode,values,top=2,out=1){
    const pool=new Map([[1,4],[2,1],[3,1],[4,1],[5,1]]);
    const p={round:11,me:{tier:5},pool,normal:new Set([1,2,3,4]),extraPool:[],deck:deck.init(pool)};
    Object.assign(p.deck,{job:true,level:5,stacks:[[1,top,1,top===2?3:2,4,1,1],[5]]});
    const id=deck.draw(p,'any',()=>{assert(values.length);return values.shift();},cards,mode,null,out);
    assert.equal(values.length,0);
    assert.equal(p.deck.record.length,1);
    return [id,...p.deck.stacks];
  }
  // 选堆概率仍为 7/8。删三张后实际门派堆长 4，不能按删前的 7 或两堆合计的 5 算。
  assert.deepEqual(run('first',[.85,.99,.75,.99]),[5,[3,4,1,2],[]]);
  assert.deepEqual(run('later',[.85,4.5/1024]),[2,[3,4,1],[5]]);
  assert.deepEqual(run('first',[.85,3.5/1024,.75],3),[2,[4,1,3],[5]]);
  assert.deepEqual(run('deal',[.85,7.5/4096],2,0),[1,[2,1,3,4,1,1],[5]]);
  assert.deepEqual(run('later',[.99,.99],2,5),[1,[2,1,3,4,1,1],[]]);
  const p=create(9,0,{},true);p.round=3;p.me.tier=2;
  deck.sync(p,bundle.cards,rand(9,0,3,1));
  const prev=p.deck.stacks[1].slice();
  assert.equal(deck.removeFront(p,2000001,2),2);
  for(let k=0;k<2;k++)prev.splice(prev.indexOf(2000001),1);
  assert.deepEqual(p.deck.stacks[1],prev);
});

test('首次换牌跨堆重抽只扣一次机会，炼化和合牌不动牌库',()=>{
  const {apply}=require('../src/env/自对局规则.js');
  const p=create(52,0,{},true);p.round=11;
  const out=10000001,top=10000002;
  Object.assign(p.me,{tier:5,hand:[out],rolls:2});
  deck.sync(p,bundle.cards,rand(52,0,11,5));
  const [sect,job]=p.deck.stacks,received=job[0];
  const k=sect.indexOf(top);assert(k>=0&&bundle.cards[top].realm<=2);
  [sect[0],sect[k]]=[sect[k],sect[0]];
  const values=[0,.9,.5,.99];
  assert(apply(p,{action:'roll',id:out},{roll:[out]},()=>values.shift(),0));
  assert.deepEqual(values,[]);assert.deepEqual(p.me.hand,[received]);
  assert.equal(p.me.rolls,1);assert.equal(p.deck.since,1);
  assert.equal(p.pool.get(out),5);assert.equal(p.pool.get(top),8);
  assert.deepEqual([sect.length,job.length],[453,102]);
  const saved=[new Map(p.pool),structuredClone(p.deck)];
  p.me.hand.push(out,out);
  assert(apply(p,{action:'merge',id:out},{merge:[out]}));
  assert(apply(p,{action:'eat',id:received},{eat:[received]}));
  assert.deepEqual([p.pool,p.deck],saved);
});

test('融汇宝珠只在指定轮次加池一次，副职扩池包含命理师',()=>{
  const {schoolPool}=require('../src/env/自对局规则.js');
  const p=create(305,0,{});p.round=9;p.me.tier=5;
  deck.sync(p,bundle.cards,rand(305,0,9,1));
  applySchool(p,17022);schoolRewards(p,9);
  assert.deepEqual(schoolPool(17022,9),[]);assert(!p.pool.has(421));
  p.round=10;schoolRewards(p,10);schoolRewards(p,11);
  assert.deepEqual(schoolPool(17022,10),[[421,4]]);
  assert.equal(p.pool.get(421),4);assert.equal(p.deck.stacks[0].filter(i=>i===421).length,4);
  assert.equal(p.me.hand.filter(i=>i===140).length,1);
  applySchool(p,16002);
  for(const id of [11000018,11000019,11000020,11000021]){
    assert.equal(p.pool.get(id),4);assert.equal(p.deck.stacks[1].filter(i=>i===id).length,4);
  }
  assert(!p.pool.has(11000001));
  assert.deepEqual(schoolPool(14022,1),[[10000090,6]]);
  assert.deepEqual(schoolPool(2016,1),[]);
});

test('兼修同一副职只从所选境界加池，副职转换重置余量和选堆权重',()=>{
  const {actions,execute}=require('../src/env/抽换事件.js');
  const p=create(321,0,{},true),random=rand(321,0,5,9);
  p.round=5;p.me.tier=3;deck.sync(p,bundle.cards,random);
  const a={r:5,tier:2,level:3,schools:[],prevSchools:[],talents:[183,184,10188],prevTalents:[183,184],
    profession:1,prevProfession:1,secondary:[[3,1]],prevSecondary:[],beforePromotion:0};
  const extra=actions(a);
  assert.equal(extra.length,1);
  assert.equal(actions({...a,secondary:[[3,2]]}).length,0);
  execute(p,extra[0],random);
  assert.equal(p.pool.get(2000001),8);
  assert.equal(p.pool.get(2000008),16);
  assert.equal(p.pool.get(2000015),6);
  assert.equal(p.deck.stacks[1].length,96);
  p.me.tier=5;deck.sync(p,bundle.cards,random);
  const b={...a,r:11,tier:5,level:5,secondary:[],refreshAt:[1],schools:[16001],uses:{16001:1}};
  const [change]=actions(b);
  assert.equal(change.k,1);
  assert.equal(actions({...b,refreshAt:[0,1]}).length,0);
  execute(p,change,random);
  assert.equal(p.pool.get(2000008),0);
  assert.equal(p.deck.added.get(2000015),3);
  assert.equal(p.pool.get(2000011),8);
  assert.equal(p.deck.stacks[1].length,31);
  assert(p.deck.stacks[1].every(i=>bundle.cards[i].realm>=4));
});
test('元婴修行与元婴之道分别计数，按单张入手的时间分配额外抽取',()=>{
  const {activeDraws}=require('../src/env/抽换事件.js');
  const {confirmed}=require('../validation/抽换余量复核.js');
  const a={r:8,tier:4,level:4,schools:[25007,15014],uses:{25007:4,15014:4},
    received:Array.from({length:8},(_,j)=>[j?1:0,[10000035]])};
  assert.deepEqual(activeDraws(a).map(e=>[e.k,e.n]),[[0,1],[1,7]]);
  assert.equal(confirmed(a,[]).length,8);
  assert.deepEqual(activeDraws({...a,prevUses:{25007:4,15014:4}}),[]);
  const b={...a,r:15,schools:[15013],uses:{15013:15},received:[[0,[10000021]],[10,[10000106]]]};
  assert.equal(activeDraws(b)[0].k,null);
  assert.deepEqual(confirmed(b,[]).map(x=>x.i),[10000106]);
});

async function historical(old,choices=[],state={}){
  const Y=await import('../src/engine/hud_adapter.js');
  await Y.ready();
  const {applyHundredSchools}=await import('../src/engine/hundred_schools.js');
  const g=new Y.GameState();g.log=()=>{};
  for(const p of g.players)Object.assign(p,{replay1810:old,hp:600,max_hp:1000,max_physique:100,
    cards:Array(8).fill('601011'),hand_known:true});
  Object.assign(g.players[0],state);
  applyHundredSchools(g.players[0],choices.map(c=>typeof c==='number'?{id:c,stateKnown:true}:c));
  applyHundredSchools(g.players[1],[]);g.start_of_game_setup();
  return g;
}
function playAtThird(g,id){
  g.players[0].cards[2]=id;
  g.play_card(id,2);
}
test('离线估计仅改化神低境界自动发牌和续换，牌堆、可见余量和概率使用同一开关',()=>{
  const {reroll,ladderReroll,ledger,distribution}=require('../src/env/ji_pool.js');
  for(let t=1;t<=5;t++)for(let c=1;c<=t;c++)for(const k of ['first','later','deal']){
    const expected=t===5&&c<5&&k!=='first'?{p:.5,cross:false}:reroll(t,c,100,k);
    assert.deepEqual(ladderReroll(t,c,100,k),expected);
  }
  const p=create(17,0,{},true);p.round=13;p.me.tier=5;
  deck.sync(p,bundle.cards,rand(17,0,13,1));
  function top(enabled,mode){
    p.ladderEstimate=enabled;
    const book=ledger(bundle,{me:p.me,r:13,pool:deck.visible(p,0)});
    assert.equal(!!book.ladderEstimate,enabled);
    const dist=distribution(book,0,mode);
    assert(Math.abs(dist.reduce((s,[,x])=>s+x,0)-1)<1e-9);
    return dist.filter(([id])=>bundle.cards[id].realm===5).reduce((s,[,x])=>s+x,0);
  }
  assert.equal(top(true,'first'),top(false,'first'));
  for(const mode of ['later','deal'])assert(top(true,mode)>top(false,mode));
});
test('轮初副职空堆转门派只扣一张，主动指定副职不能转堆，双空不造牌',()=>{
  const p=create(91,0,{},true);p.round=21;p.me.tier=5;
  const random=rand(91,0,21,1);
  deck.sync(p,bundle.cards,random);
  for(const id of p.pool.keys())if(!p.normal.has(id))deck.removeFront(p,id,Infinity);
  assert.equal(deck.draw(p,'job',random,bundle.cards),0);
  assert(p.normal.has(deck.deal(p,'job',random,bundle.cards)));
  assert.deepEqual(p.deck.stacks.map(s=>s.length),[455,0]);
  assert.equal(p.deck.emptyDeals,1);
  for(const id of p.normal)deck.removeFront(p,id,Infinity);
  assert.equal(deck.deal(p,'job',random,bundle.cards),0);
  assert.equal(p.deck.emptyDeals,1);
});
test('历史费用和耗血张数同源，现行配置保持原值',async()=>{
  const {battleHpCost}=await import('../src/engine/fate_strategies.js');
  for(const old of [true,false])for(const [id,cost] of [['144121',6],['N418_1',0]]){
    const g=await historical(old),p=g.players[0];
    const hp=old?2:cost;
    assert.equal(battleHpCost(p,id),hp);
    p.cards[0]=id;g.sim_turn();
    assert.equal(p.hp,600-hp);assert.equal(p.hp_cost_card_count,Number(hp>0));
  }
});
test('历史硬枝竹零段不触发最低伤害，够四防后正常结算',async()=>{
  for(const old of [true,false]){
    const g=await historical(old),[p,q]=g.players;
    p.hard_bamboo_stacks=2;p.def=3;g.do_hard_bamboo();
    assert.equal(q.hp,old?600:599);
    p.def=8;g.do_hard_bamboo();assert.equal(q.hp,old?596:595);
  }
});
test('1.8.10 蛇影叠加内伤外伤，虚弱、破绽与减攻不额外叠层',async()=>{
  for(const old of [true,false]){
    const g=await historical(old),p=g.players[1];p.snake_shadow=2;
    for(const key of ['internal_injury','wound','weaken','flaw','decrease_atk']){
      g.increase_idx_debuff(1,key,1);
      assert.equal(p[key],key==='internal_injury'||key==='wound'||(!old&&key==='weaken')?3:1);
    }
  }
});
test('旧版崩拳冥夜逐段重算，幻崩拳缠追加两次四攻不继承冥夜',async()=>{
  const g=await historical(true),[p,q]=g.players;
  p.currently_triggering_card_id='745051';p.currently_triggering_card_idx=2;
  p.crash_fist_stygian_night_stacks=5;p.internal_injury=3;
  g.do_pre_crash_fist('745051');g.atk(2);p.internal_injury=1;g.atk(2);
  assert.equal(q.hp,592);
  p.stygianPerHit=false;p.this_card_m_crash_fist_entangle_stacks=1;
  g.do_m_crash_fist_entangle('745051');assert.equal(q.hp,584);
  playAtThird(g,'745051');assert(!p.stygianPerHit);
});
test('旧版木刺溢出封顶、龟之力分级加上限、雁栖只响应实际回血',async()=>{
  for(const old of [true,false]){
    const g=await historical(old),[p,q]=g.players;
    p.currently_triggering_card_id='601011';p.currently_triggering_card_idx=0;
    p.hp=p.max_hp;p.wood_thorn=2;g.atk(1);
    assert.equal(q.hp,597);assert.equal(p.max_hp,old?1000:1002);
    for(let i=1;i<=3;i++){
      const t=await historical(old);playAtThird(t,'60137'+i);
      assert.equal(t.players[0].max_hp,old?1000+i:1000);
    }
  }
  const g=await historical(true,[7053]),p=g.players[0];
  p.hp=p.max_hp;g.increase_idx_hp(0,3);assert(!p.strategy_counts.first_heal);
  p.hp=600;g.increase_idx_hp(0,3);assert.equal(p.hp,803);
  g.increase_idx_hp(0,1);assert.equal(p.hp,804);
});
test('旧版逍遥连音首次按普攻付费，再次走到复制牌正常扣灵气',async()=>{
  const g=await historical(true,[5005]),p=g.players[0];
  p.cards[0]='134021';p.next_card_index=1;p.qi=2;
  g.sim_turn();assert.equal(p.cards[1],'134021');assert.equal(p.qi,2);
  p.next_card_index=1;g.sim_turn();assert.equal(p.qi,1);
});
test('旧版谋定后动满级不占次数，强化泉涌只按首段足额击伤向下取整',async()=>{
  const g=await historical(true),p=g.players[0];p.hundred_upgrade_count=2;
  playAtThird(g,'142803');assert.equal(p.hundred_upgrade_count,2);
  playAtThird(g,'142801');assert.equal(p.hundred_upgrade_count,1);assert.equal(p.cards[2],'142802');
  for(const old of [true,false]){
    const h=await historical(old,[31030],{round_number:11});
    h.players[0].currently_triggering_card_id='601011';h.players[0].currently_triggering_card_idx=0;
    h.atk(14);assert.equal(h.players[0].force_of_water,0);
    h.atk(19);h.atk(20);assert.equal(h.players[0].force_of_water,old?3:4);
  }
});
test('天梯普通换牌按动作计数，额外获得、换出和重抽分别核对',()=>{
  const {actions,batch}=require('../src/env/抽换事件.js');
  const {confirmed}=require('../validation/抽换余量复核.js');
  const a={r:5,level:3,tier:2,talents:[183,184,10144],prevTalents:[183,184],
    schools:[23021],prevSchools:[23021],received:[[0,[10000027,10000031,10000004]]],dao4:2000014};
  const steps=actions(a);
  assert.equal(steps.length,1);
  assert.deepEqual(confirmed(a,steps).map(x=>x.i),[10000031,10000004]);
  const p=create(111,0,{},true);
  p.me.tier=3;p.me.exp=21;applySchool(p,23021);
  schoolRewards(p,5);schoolRewards(p,6);
  assert.deepEqual(p.me.hand,[10000027]);
  assert.deepEqual([p.me.exp,p.pool.get(10000027)],[20,8]);
  assert.equal(actions({...a,received:[[0,[10000015]]]}).at(0).n,2);
  const gift={r:10,deal:[10000018,10000020,2000006,140],tier:4,prevSchools:[17022]};
  assert(!batch(gift).standard);
  assert.deepEqual(batch(gift,true).auto,gift.deal.slice(0,3));
  assert(!batch({...gift,prevSchools:[]},true).standard);
  const coupon=batch({r:6,deal:[10000031,10000014,99020003],tier:3,prevSchools:[]},true);
  assert(coupon.standard);
  assert.deepEqual(coupon.kinds,['sect','sect']);
  const full={r:12,deal:[],tier:5,hand:Array(13).fill(10000001),prevSchools:[]};
  assert(!batch(full).standard);assert(batch(full,true).standard);
  assert(!batch({...full,hand:full.hand.slice(1)},true).standard);
});
test('牌池主动操作要求使用计数递增及唯一动作目标，不读真实换入和实报余量',()=>{
  const {actions}=require('../src/env/抽换事件.js');
  const a={r:6,tier:3,level:3,schools:[25009],prevSchools:[25009],uses:{25009:3},prevUses:{25009:2},
    targets:[[0,2000001,10000027,10000004],[0,2000001,2000004,10000027]]};
  assert.deepEqual(actions(a).map(x=>x.seal),[2000001]);
  assert.deepEqual(actions({...a,uses:a.prevUses}),[]);
  assert.deepEqual(actions({...a,targets:[...a.targets,[0,2000003,0,0]]}),[]);
  const b={...a,schools:[25014],prevSchools:[25014],uses:{25014:1},targets:[[11,81,10000047,10000039]]};
  assert.deepEqual(actions(b).map(x=>[x.k,x.add,x.n]),[[11,10000047,4],[11,10000039,4]]);
  const c={...a,schools:[2016],prevSchools:[2016],uses:{2016:1},targets:[[3,10000052,10000038,81]],tier:4,level:5,talents:[]};
  assert.equal(actions(c).length,15);assert(actions(c).every(x=>x.k===3&&x.n===4&&bundle.cards[x.add].realm===5));
  assert.deepEqual(actions({...c,beforePromotion:3}),[]);
});
test('高境界传承抽牌限制筑基以上，云巅雷劫为额外任意抽取',()=>{
  const {fateDraw}=require('../src/env/自对局规则.js');
  assert.equal(fateDraw(3,10144).forced(bundle.cards[10000004]),true);
  assert.equal(fateDraw(4,20144).forced(bundle.cards[10000004]),false);
  assert.equal(fateDraw(4,20144).forced(bundle.cards[10000027]),true);
  assert.equal(fateDraw(4,20143).forced(bundle.cards[10000001]),false);
  assert.equal(fateDraw(4,20143).forced(bundle.cards[10000015]),true);
  assert.equal(fateDraw(4,20005).forced(bundle.cards[2000002]),false);
  assert.equal(fateDraw(4,20009).n,4);
  assert.equal(fateDraw(4,20009).kind,'any');
  assert.equal(fateDraw(5,187),null);
});
test('旧版极·螳螂捕蝉每轮两段三攻，后招享受本次加攻',async()=>{
  for(const level of [1,2,3]){
    const g=await historical(true);
    g.players[0].increase_atk=1;
    playAtThird(g,'N4000101_'+level);
    assert.equal(600-g.players[1].hp,8);
    g.players[0].increase_atk=0;
    playAtThird(g,'N4000101_'+level);
    assert.equal(600-g.players[1].hp,8+6+2*(3+level+1));
  }
});
test('旧版梦·狂剑零式只消耗一次且跳过二级狂剑',async()=>{
  const g=await historical(true),p=g.players[0];
  p.cards=['D11095','112112','112111','112111'];
  g.do_dream_unrestrained_sword_zero_setup();
  for(const i of [1,2,3])g.do_dream_unrestrained_sword_zero_upgrade(i);
  assert.deepEqual(p.cards,['D11095','112112','112112','112111']);
  assert.equal(p.hp,592);
});
test('旧版强化之音在实际使用时升级，满级不占次数',async()=>{
  const {prepareHundredCard}=await import('../src/engine/hundred_schools.js');
  const g=await historical(true,[1007]),p=g.players[0];
  playAtThird(g,'142803');assert(p.hundred_upgrade_first);
  p.cards[0]='142801';prepareHundredCard(g,0);assert.equal(p.cards[0],'142801');
  g.play_card(p.cards[0],0);assert.equal(p.cards[0],'142802');
  playAtThird(g,'142801');assert.equal(p.cards[2],'142801');
});
test('旧版双生刻纹的一级体魄牌也触发猛攻，原格不降级',async()=>{
  const g=await historical(true,[{id:5009,stateKnown:true,temp:{5009:2}}]);
  g.players[0].stance_of_fierce_attack_stacks=1;
  playAtThird(g,'142803');
  assert.equal(g.players[0].cards[2],'142803');
  assert.equal(g.players[0].qi,4);
  assert.equal(600-g.players[1].hp,4+5);
});
test('天衍存卦先到账，六爻八卦术只对后续卦象结算伤害',async()=>{
  const g=await historical(true,[{id:7024,stateKnown:true,battleBuffs:{10037:6}},31021],{cards:['125033','601011','601011']});
  assert.equal(g.players[0].hexagram,6);
  assert.equal(g.players[0].hexagram_formacide_stacks,1);
  assert.equal(g.players[1].hp,600);
  g.increase_idx_hexagram(0,2);assert.equal(g.players[1].hp,598);
});
test('无尽棍势在普通仙命初始化后仍锁定棍，切换架势改为加体魄与防',async()=>{
  const g=await historical(true,[7111],{mortal_body_stacks:1});
  assert(g.if_stick_stance());g.switch_stance();assert(g.if_stick_stance());
  assert.equal(g.players[0].physique,3);assert.equal(g.players[0].def,3);
});
test('移星刻纹和七星连珠再点亮已有星位补灵气，水木刻纹至多转两层',async()=>{
  const slot=id=>({id,stateKnown:true,temp:{[id]:2}});
  const g=await historical(true,[slot(13010)]);
  playAtThird(g,'601011');
  assert.equal(g.players[0].qi,1);
  const h=await historical(true,[7056]);
  h.players[0].is_star_point[3]=true;
  playAtThird(h,'124011');assert.equal(h.players[0].qi,1);
  const z=await historical(true,[slot(13018)]);
  z.players[0].increase_atk=3;playAtThird(z,'131011');
  assert.equal(z.players[0].wood_thorn,2);
  assert.equal(z.players[0].increase_atk,1);
});
test('天髓逆克诀限定两种五行，两种克制方向都可再次行动',async()=>{
  const {afterHundred}=await import('../src/engine/hundred_schools.js');
  for(const [previous,id,third,expected] of [['131011','131051',false,1],['131051','131011',false,1],
    ['131011','131031',false,0],['131011','131051',true,0]]){
    const g=await historical(true),p=g.players[0];
    p.cards=[previous,id,third?'131071':'601011'];p.last_card_id=previous;
    p.hundred_counter_chase=true;afterHundred(g,id,1);assert.equal(p.this_card_chases,expected);
  }
});
test('1.8.10 神龙摆尾从后继格退回前一张，修罗玄气斩按整张击伤取整',async()=>{
  for(const old of [false,true]){
    const g=await historical(old);playAtThird(g,'123811');
    g.players[0].next_card_index=3;g.do_skip_next_card();
    assert.equal(g.players[0].next_card_index,old?1:2);
    const h=await historical(old);playAtThird(h,'145871');
    assert.equal(h.players[0].hp,old?603:602);
    assert.equal(h.players[1].hp,590);
  }
});
test('历史牌级与临时复制不改槽内原牌，现行分支仍按原配置',async()=>{
  for(const old of [true,false]){
    const g=await historical(old,[{id:5009,stateKnown:true,temp:{5009:2}}]);
    playAtThird(g,'111013');
    assert.equal(g.players[0].cards[2],'111013');assert.equal(600-g.players[1].hp,old?18:24);
    for(const [id,n] of [['614032',6],['614033',7]]){
      const h=await historical(old);h.players[0].hand_count=3;playAtThird(h,id);
      assert.equal(600-h.players[1].hp,n*(old?2:1));
    }
  }
});
test('1.8.10 体魄牌能触发猛攻之姿，逍遥消耗首张普攻仍有本次伤害',async()=>{
  for(const [id,damage] of [['142801',4],['144821',9]]){
    const g=await historical(true);g.players[0].stance_of_fierce_attack_stacks=1;
    playAtThird(g,id);assert.equal(600-g.players[1].hp,damage);
  }
  for(const id of [5007,5008,5011]){
    const g=await historical(true,[id]);playAtThird(g,'601011');
    assert.equal(600-g.players[1].hp,id===5008?6:3);assert.equal(g.players[0].can_play[2],false);
  }
});
test('版本和双方私有输入只在指定版本的整桌裁判生效',async()=>{
  const a={...fighter(100,10),
    hero:1000006,talents:[191]},b=fighter(100,14);
  const core={r:8,me:a,opp:b,battleSeed:71,recordedInputs:true};
  for(const [tableSettlement,replayVersion,first] of [[false,'1.8.10',true],[true,'1.8.11',true],[true,'1.8.10',false]]){
    const result=await matrix({...core,tableSettlement,replayVersion});
    const cell=result.values[0][0];
    assert.deepEqual(cell.branches.map(b=>b[0]),[first]);
  }
});
