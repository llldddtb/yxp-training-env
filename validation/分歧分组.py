"""固定上一次的未标随机组，按桌、轮、席比较新旧结果，生成可抽查的分歧明细。"""
from pathlib import Path
from collections import Counter,defaultdict
import argparse,gzip,json
from itertools import zip_longest

def stream(path):
    with gzip.open(path,'rt',encoding='utf8') as file:
        for line in file:
            yield json.loads(line)

def walk(base,branch,latest=None):
    def source(root):
        return stream(root/branch/'validation-按版本.jsonl.gz')
    sources=[stream(base/branch/'validation.jsonl.gz'),source(base)]
    if latest:
        sources.append(source(latest))
    for game,*reports in zip_longest(*sources):
        gid,rounds=game
        maps=[]
        for key,items in reports:
            assert key==gid
            m={(r,i):b for r,i,b,_ in items}
            assert len(m)==len(items)
            maps.append(m)
        prev={}
        for group in rounds:
            r=group['r']
            ps={p['i']:p for p in group['players']}
            for i,a in ps.items():
                if a['paired'] and i>a['j']:
                    continue
                b=ps[a['j']]
                values=[m.pop((r,i)) for m in maps]
                yield gid,r,a,b,values,prev
            prev=ps
        assert all(not m for m in maps)

def delta(a,v):
    if not v.get('sides'):
        return None
    err=v['diff']*(1 if v['win'] else -1)-a['result']['diff']*(1 if a['result']['won'] else -1)
    assert v['exact']==(err==0 and v['win']==a['result']['won'])
    return err

def run(base,dst,branch,compare):
    st=defaultdict(Counter)
    path=dst/(branch+('-差额.jsonl.gz' if compare else '-复跑输入.jsonl.gz'))
    with gzip.open(path,'xt',encoding='utf8',compresslevel=2) as out:
        for gid,r,a,b,values,prev in walk(base,branch,dst if compare else None):
            old,v=values[0],values[-1]
            if not old.get('sides') or old.get('random'):
                continue
            k='原精确' if old['exact'] else '原分歧'
            z=st[k]
            z['场']+=1
            for tag,y in [('原',old),('现',v)]:
                e=delta(a,y)
                if e is None:
                    z[tag+'未判']+=1
                    continue
                z[tag+'胜负']+=y['win']==a['result']['won']
                z[tag+'精确']+=y['exact']
                z[tag+'血差绝对值和']+=abs(e)
                z[tag+'标记随机']+=bool(y.get('random'))
            if compare:
                if old['exact'] and v.get('exact'):
                    continue
                row=[gid,r,a['i'],delta(a,old),delta(a,v),old['exact'],v.get('exact'),v.get('random',False)]
            else:
                row=[gid,r,a,b,[prev[i] for i in (a['i'],b['i']) if i in prev],old]
            out.write(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n')
    print(branch,dict(st))
    if compare:
        with (dst/(branch+'-原组统计.json')).open('x',encoding='utf8') as fp:
            json.dump(st,fp,ensure_ascii=False,indent=2)

def details(base,dst,branch):
    """只列旧错和新增退化，分境界分母保留旧未标随机组的全部可比场。"""
    from csv import writer
    labels={i:s for i,s in enumerate(['未知','炼气','筑基','金丹','元婴','化神'])}
    changes={(z['桌'],z['轮'],z['席']):z for z in stream(dst/(branch+'-逐项归因.jsonl.gz'))}
    tables={}
    tiers=defaultdict(Counter)
    rows=[]
    for gid,r,a,b,(old,v),_ in walk(base,branch,dst):
        num=tables.setdefault(gid,len(tables)+1)
        if not old.get('sides') or old.get('random'):
            continue
        assert v.get('sides')
        x,y=(p['start'].get('level',0) for p in [a,b])
        lo,hi=sorted([x,y])
        for k in [(lo,hi),(-1,hi)]:
            s=tiers[k]
            s['场']+=1
            s['原分歧']+=not old['exact']
            s['修好']+=not old['exact'] and v['exact']
            s['退化']+=old['exact'] and not v['exact']
            s['现分歧']+=not v['exact']
            s['胜负仍错']+=v['win']!=a['result']['won']
        if old['exact'] and v['exact']:
            continue
        z=changes.pop((gid,r,a['i']))
        before,after=delta(a,old),delta(a,v)
        assert (before,after)==(z['原差'],z['现差'])
        impact=z['分别撤去后的差']
        real=a['result']['diff']*(1 if a['result']['won'] else -1)
        if v['exact']:
            cause=' + '.join(sorted(impact))
            status='已吻合'
        elif old['exact']:
            cause=' + '.join(k for k,val in impact.items() if val==0)
            status='新增退化'
        else:
            cause='未确定'
            status='误差未变' if before==after else ('误差缩小' if abs(after)<abs(before) else '误差扩大' if abs(after)>abs(before) else '误差反向')
        rows.append([num,r,a['i'],b['i'],int(not a['paired']),labels[x],labels[y],status,cause,real,real+before,real+after,before,after,
                     int(a['result']['won']==v['win']),v['actions'],int(bool(v.get('conditional'))),int(bool(v.get('random'))),
                     '、'.join(k+' '+str(val) for k,val in sorted(impact.items()))])
    assert not changes
    with (dst/(branch+'-逐场明细.csv')).open('x',encoding='utf-8-sig',newline='') as file:
        out=writer(file)
        out.writerow(['桌序','轮','本席','对席','镜像','本席境界','对席境界','状态','必要修正或退化触发项','实录有向血差','原有向血差','现有向血差','原误差','现误差','现胜负吻合','行动数','条件标记','随机标记','单独撤去各项后的有向误差'])
        out.writerows(rows)
    with (dst/(branch+'-境界对阵.csv')).open('x',encoding='utf-8-sig',newline='') as file:
        out=writer(file)
        cols=['场','原分歧','修好','退化','现分歧','胜负仍错']
        out.writerow(['较低境界','较高境界',*cols])
        for (lo,hi),s in sorted(tiers.items()):
            assert s['原分歧']-s['修好']+s['退化']==s['现分歧']
            row=['全部' if lo<0 else labels[lo],labels[hi],*[s[k] for k in cols]]
            out.writerow(row)
            if lo<0:print(branch,*row)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('base',type=Path)
    p.add_argument('dst',type=Path)
    mode=p.add_mutually_exclusive_group()
    mode.add_argument('--compare',action='store_true')
    mode.add_argument('--details',action='store_true')
    opt=p.parse_args()
    opt.dst.mkdir(parents=True,exist_ok=True)
    for branch in ('主样本','互战'):
        if opt.details:
            details(opt.base,opt.dst,branch)
        else:
            run(opt.base,opt.dst,branch,opt.compare)
