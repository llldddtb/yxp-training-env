"""核对五个境界的同批样本并分项输出，概率来自实际回执和独立抽取。"""
import argparse
import csv
import json
from pathlib import Path

REALMS = ['炼气','筑基','金丹','元婴','化神']
KINDS = ['发牌','同境首换','同境续换','突破轮首换','突破轮续换']
VERSIONS = ['', '4','5','11']

def load(path):
    return json.loads(path.read_text('utf8'))

def pct(x):
    return '' if x is None else f'{x*100:.2f}'

def tables(folder, scope, csvout):
    data = load(folder/f'{scope}-分层对照.json')
    assert data['方案']==['current','ladder']
    prior = [load(folder/f'{scope}-{t}-前序.json') for t in data['方案']]
    assert all(d['无库存入手']==0 and d['发牌重洗次数']==data['次数'] for d in prior)
    rows = []
    title = '扩展样本' if scope=='extended' else '固定样本'
    summary = [f'## {title}', '', '| 境界 | 操作 | 局 | 张 | 实测 % | 总结 % | 天梯估计 % | 误差标准误¹ | 前序总结 % | 前序估计 % |',
               '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|']
    for t,realm in enumerate(REALMS,1):
        line = []
        for kind in KINDS:
            split_n = 0
            for version in VERSIONS:
                key = kind+(f'/版本{version}' if version else '')+f'/境界{t}'
                if key not in data['明细']:
                    continue
                m = data['明细'][key]['本境界']
                n = m['张数']
                rates = []
                for i,d in enumerate(prior):
                    p = d['各境界'][key]
                    assert p['张数']==n and abs(p['实测']/n-m['实测'])<1e-10
                    assert abs(p['跨轮模拟']/n-m['模拟'][i])<1e-10
                    rates.append(p['按前序余量']/n)
                if t<5:
                    assert m['模拟'][0]==m['模拟'][1] and rates[0]==rates[1]
                label = '1.8.'+version if version else '合并'
                csvout.writerow([title,label,realm,kind,m['局数'],n,p['实测'],
                                 *map(pct,[m['实测'],*m['模拟'],*m['误差'],*m['按局标准误'],*rates])])
                if version:
                    split_n += n
                    continue
                z=[realm,kind,m['局数'],n,*map(pct,[m['实测'],*m['模拟'],m['按局标准误'][1],*rates])]
                summary.append('| '+' | '.join(map(str,z))+' |')
                line.append((n,m['误差'],[m['实测']-x for x in rates]))
            key = f'{kind}/境界{t}'
            assert split_n==data['明细'].get(key,{}).get('本境界',{}).get('张数',0)
        rows.extend(line)
        print(title,realm,sum(x[0] for x in line),*[pct(sum(n*abs(err[i]) for n,err,_ in line)/sum(x[0] for x in line)) for i in (0,1)])
    check=data['加权误差']['各境界分开']['本境界']
    assert len(rows)==check['组数'] and sum(x[0] for x in rows)==check['张数']
    for i in (0,1):
        assert abs(sum(n*abs(err[i]) for n,err,_ in rows)/check['张数']-check['平均绝对误差'][i])<1e-10
    return summary+['']

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    root=parser.parse_args().folder
    output=['# 各境界抽到当前境界牌的比例','',
            '先发牌再突破。发牌按轮初境界，换牌按发生时的境界。首换指本轮第一次普通换牌，突破轮与同境轮分开。无对应操作的组省略。各组局数有重叠。','',
            '总结和天梯估计两列从第一轮连续独立模拟。前序两列每次先按已发生的真实操作还原余量，再按顺序可交换的近似计算，不读取本次结果。两种算法分别回答整段分布和给定余量的单次分布问题。','',
            '¹ 按局聚类计算实测减天梯估计的标准误，单位为百分点。只涉及一局时留空。分版本的局数、命中张数、两种误差及标准误见[明细](分境界明细.csv)。','']
    with (root/'分境界明细.csv').open('x',encoding='utf-8-sig',newline='') as fp:
        out=csv.writer(fp)
        out.writerow(['样本','版本','境界','操作','局数','张数','本境界张数','实测%','总结%','估计%','实减总结百分点','实减估计百分点','总结标准误百分点','估计标准误百分点','前序总结%','前序估计%'])
        for scope in ('extended','strict'):
            output.extend(tables(root,scope,out))
    with (root/'分境界核验.md').open('x',encoding='utf8') as fp:
        fp.write('\n'.join(output))

if __name__=='__main__':
    main()
