'use strict';
const fs=require('node:fs');
const {runTable}=require('./src/index.js');

function parse(args){
  const opts={seed:51001,count:1,mode:'normal',trace:false};
  for(let k=0;k<args.length;k++){
    const flag=args[k];
    if(flag==='--trace'){opts.trace=true;continue;}
    if(flag==='--help')return null;
    if(!['--seed','--count','--mode','--out'].includes(flag))throw Error('未知选项 '+flag);
    const value=args[++k];
    if(!value||value.startsWith('--'))throw Error('缺少参数 '+flag);
    opts[flag.slice(2)]=['--count','--seed'].includes(flag)?Number(value):value;
  }
  if(!Number.isSafeInteger(opts.count)||opts.count<1||!Number.isSafeInteger(opts.seed)||opts.seed<0||
     opts.seed+opts.count-1>0xffffffff)throw Error('桌数应为正整数，所有种子应在 0 到 4294967295 之间');
  if(!['normal','ladder'].includes(opts.mode))throw Error('模式必须是 normal 或 ladder');
  return opts;
}
async function main(args){
  const opts=parse(args);
  if(!opts){
    console.log('node cli.js [--seed 51001] [--count 1] [--mode normal|ladder] [--trace] [--out 文件.jsonl]');
    return;
  }
  // 指定文件时独占创建。多桌依次落盘，中断前已完成的桌次可单独读取。
  const fd=opts.out?fs.openSync(opts.out,'wx'):null;
  try{
    for(let i=0;i<opts.count;i++){
      const row=await runTable({...opts,seed:opts.seed+i});
      const line=JSON.stringify(row)+'\n';
      if(fd===null)process.stdout.write(line);
      else fs.writeFileSync(fd,line);
      const seats=row.players.map(p=>p.rank).join(' ');
      console.error('种子 '+row.seed+'，'+row.round+' 轮，'+row.record.fights+' 战，各席名次 '+seats);
    }
  }finally{if(fd!==null)fs.closeSync(fd);}
}
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={parse};
