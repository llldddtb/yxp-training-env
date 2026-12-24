'use strict';
// 仅用于本次 1.8.10 回放的逐条对照。只在独立 Node 进程加载模块时切换这批改动。
// 若执行代码改变，文本锚点或新旧结果校验失败就中止，防止把其它版本当作该批对照。
const {registerHooks}=require('node:module');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createGzip}=require('node:zlib');
const {finished}=require('node:stream/promises');
const config=[
 ['gamestate_full','(!me.replay1810 && x === "weaken")',"(x === \"weaken\" && (!me.replay1810 || !check('蛇影')))"],
 ['fate_strategies',"if(p.replay1810&&(id.startsWith('14412')||id.startsWith('N418_')))return 2;",
  "if(p.replay1810&&((id.startsWith('14412')&&check('凌空飞扫'))||(id.startsWith('N418_')&&check('极·盛气凌人'))))return 2;"],
 ['gamestate_full','me.replay1810 && me.crash_fist_stygian_night_stacks > 0',"me.replay1810 && me.crash_fist_stygian_night_stacks > 0 && check('崩拳·冥夜')"],
 ['gamestate_full','!this.players[0].replay1810 || dmg > 0',"!this.players[0].replay1810 || dmg > 0 || !check('硬枝竹')"],
 ['gamestate_full','!me.replay1810 || me.hp > prev_hp',"!me.replay1810 || me.hp > prev_hp || !check('雁栖')"],
 ['gamestate_full','!me.replay1810 && me.wood_thorn + me.hp > me.max_hp',"me.wood_thorn + me.hp > me.max_hp && (!me.replay1810 || !check('木刺'))"],
 ['gamestate_full','me.replay1810 ? 4 : 3, true',"me.replay1810 && check('幻·崩拳缠') ? 4 : 3, true"],
 ['gamestate_full','me.replay1810?Math.floor(damage_actually_dealt_to_hp/5)',"me.replay1810&&check('强化水灵泉涌')?Math.floor(damage_actually_dealt_to_hp/5)"],
 ['hundred_schools','if(p.replay1810)p.hundred_copy_free=idx;',"if(p.replay1810&&check('逍遥连音'))p.hundred_copy_free=idx;"],
 ['hundred_schools','if(p.replay1810&&p.hundred_upgrade_count>0&&',"if(p.replay1810&&p.hundred_upgrade_count>0&&check('升级次数')&&"],
 ['hundred_schools','if(!p.replay1810&&p.hundred_upgrade_count>0)',"if(p.hundred_upgrade_count>0&&(!p.replay1810||!check('升级次数')))"],
 ['season_cards','if(p.replay1810)g.increase_idx_max_hp(0,n[0]);',"if(p.replay1810&&check('龟之力'))g.increase_idx_max_hp(0,n[0]);"]
];
const found=new Set(),used=new Set();
let exclude=null;
globalThis.__ladderCheck=k=>{used.add(k);return exclude!=='全部'&&exclude!==k;};
registerHooks({load(url,ctx,next){
 const m=next(url,ctx),rules=config.filter(([file])=>url.endsWith('/'+file+'.js'));
 if(!rules.length)return m;
 let source=String(m.source);
 for(const [,from,to] of rules){
   assert.equal(source.split(from).length,2,from);
   source=source.replace(from,()=>to.replaceAll('check(','globalThis.__ladderCheck('));found.add(from);
 }
 return {...m,source};
}});
const {read,replay}=require('./八席战斗复核.js');
const root=process.argv[2]||__dirname;
async function one(group){
 const file=name=>path.join(root,group+'-'+name);
 const diff=new Map();
 for await(const [gid,r,i,...d] of read(file('差额.jsonl.gz')))diff.set([gid,r,i].join('/'),d);
 const rows=[],summary={样本:0,单项必要:0,多项必要:0,未隔离:0,单项:{},组合:{}};
 for await(const [gid,r,a,b,last,old] of read(path.join(process.argv[3]||root,group+'-复跑输入.jsonl.gz'))){
   const key=[gid,r,a.i].join('/'),d=diff.get(key);if(!d)continue;
   const [before,after,was,now]=d,previous=new Map(last.map(p=>[p.i,p]));
   const run=async tag=>{
    exclude=tag;used.clear();
    const v=await replay(r,a,b,parseInt(gid.slice(0,7),16)+r*8+a.i,true,false,previous);
    assert(v.sides);
    return [v.diff*(v.win?1:-1)-a.result.diff*(a.result.won?1:-1),v.exact];
   };
   assert.deepEqual(await run(null),[after,now]);
   const seen=[...used];
   assert.deepEqual(await run('全部'),[before,was]);
   const dependence=[],delta={};
   for(const tag of seen){
     const [e,exact]=await run(tag);
     if(e===after&&exact===now)continue;
     delta[tag]=e;
     const z=summary.单项[tag]??={单独必需:0,与其它项共同必需:0,退化:0,仅改变偏差:0};
     if(now&&!exact)dependence.push(tag);
     else if(was&&exact)z.退化++;
     else z.仅改变偏差++;
   }
   summary.样本++;
   if(now){
     const n=dependence.length;
     summary[n===1?'单项必要':n?'多项必要':'未隔离']++;
     for(const tag of dependence)summary.单项[tag][n===1?'单独必需':'与其它项共同必需']++;
     const label=dependence.sort().join('+')||'未隔离';
     summary.组合[label]=(summary.组合[label]||0)+1;
   }
   rows.push({桌:gid,轮:r,席:a.i,原差:before,现差:after,原吻合:was,现吻合:now,分别撤去后的差:delta});
   diff.delete(key);
 }
 assert.equal(found.size,config.length);assert.equal(diff.size,0);
 const out=fs.createWriteStream(file('逐项归因.jsonl.gz'),{flags:'wx'});
 const zip=createGzip();zip.pipe(out);zip.end(rows.map(x=>JSON.stringify(x)).join('\n')+'\n');await finished(out);
 fs.writeFileSync(file('逐项归因.json'),JSON.stringify(summary,null,2)+'\n',{flag:'wx'});
 console.log(group,summary.样本,summary.单项必要,summary.多项必要,summary.未隔离);
}
(async()=>{for(const group of ['主样本','互战'])await one(group);})().catch(e=>{console.error(e);process.exitCode=1;});
