// 仅在对手玉瓶未知时采用的确定性假设；不能覆盖已读取的槽位。
const elements=['wood','fire','earth','metal','water'];
const labels={wood:'木',fire:'火',earth:'土',metal:'金',water:'水'};
export function inferVase(player,selected,swogi,stages,estimate=null) {
  const elementOf=id=>elements.find(e=>swogi[id]?.[`is_${e}_spirit`]);
  const board=selected.map(s=>({stage:s,element:elementOf(s.engine_id)}));
  const active=new Set(elements.filter(e=>player[`activate_${e}_spirit_stacks`]>0||player[`innate_${e}_stacks`]>0));
  const needed=[];
  // 依次检查进入每张五行牌前的启动条件；不把单纯相生误当成自动激活。
  for(let i=0;i<board.length;i++) {
    const {stage,element}=board[i],effect=stage.effect||'';
    if(!element&&player.herbs_flourish_stacks>0) active.add('wood');
    for(const e of elements) if(new RegExp(`激活${labels[e]}灵`).test(effect)) active.add(e);
    if(/激活所有五行|激活全部五行/.test(effect)) elements.forEach(e=>active.add(e));
    if(element&&!active.has(element)&&!needed.includes(element)) needed.push(element);
    const next=board[(i+1)%board.length]?.element;
    if(next&&/激活下[一1]张牌的五行|激活后[一1]格牌的五行/.test(effect)) active.add(next);
  }
  const present=new Set(board.map(c=>c.element).filter(Boolean));
  const first=board[0]?.element;
  const base=first&&!active.has(first)?first:needed[0]||elements.find(e=>!present.has(e))||elements[0];
  const choice=estimate?estimate.vase(base):base;
  if(!choice)return {cards:[],assumption:{kind:'opponent-vase',source:'天梯条件估计',corrected:true,
    element:null,card:null,reason:'首格按无额外五行激活估算',detail:'未知首格不提供额外激活或复制，未将对手玉瓶标为已知空瓶。'}};
  const corrected=choice!==base;
  const reason=corrected?'按相近天梯牌阵修正首格五行':
    needed.includes(choice)?`补足${labels[choice]}灵启动`:'卡组五行已有启动途径，选择缺少的五行争取聚灵';
  const existing=board.find(c=>c.element===choice)?.stage;
  const representative=existing||stages.find(s=>s.stage==='等级 1'&&s.status!=='仅准备阶段'&&elementOf(s.engine_id)===choice&&typeof swogi[s.engine_id]?.card_actions==='function');
  if(!representative) throw Error('玉瓶推测缺少可用五行牌');
  return {cards:[representative.engine_id],assumption:{kind:'opponent-vase',...(corrected?{corrected:true,source:'天梯条件估计'}:{source:'按用户规则推测'}),
    element:labels[choice],card:representative.name,reason,
    detail:'只推测第一格，另两格按空；若触发复制，采用该代表牌，不代表对手真实瓶内卡牌。'}};
}
