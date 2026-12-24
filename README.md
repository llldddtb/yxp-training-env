# 弈仙牌八人训练环境

离线运行八席姬方生炼丹师的完整对局。每席有独立的手牌、牌堆、换牌机会和命元。所有人定阵后统一结算战斗、镜像、淘汰和名次。内置一套简单的规则策略，也可以按席位替换决策函数。

## 第一次运行

使用 Node.js 24.19.0 或兼容的更高版本。在仓库根目录执行下面两条命令。使用 Node.js 内置模块，无需安装第三方依赖、启动游戏或准备模型。

```sh
node examples/demo.js
npm test
```

示例按名次显示每席的末轮、最高境界和获胜场数。在本次验证环境中，默认种子 51001 的常规模式打完 18 轮，1 号席获胜。席位按 0 到 7 编号。

## 生成对局

```sh
node cli.js --seed 51001 --count 8 --mode normal --out games.jsonl
node cli.js --seed 51001 --mode ladder --trace --out decisions.jsonl
node examples/policy.js
```

每桌一行 JSON。连续运行时种子逐桌加一。省略 `--out` 时写到标准输出，摘要写到标准错误。输出文件已存在时停止，避免覆盖旧轨迹。加 `--trace` 会额外保存每次决策可见的信息和选择，文件明显增大。

| 模式 | 适用范围 |
|---|---|
| `normal` | 默认使用项目总结中的发牌和换牌规则。第 12 轮给 4 次换牌机会，第 13 轮起每轮 6 次。洗髓丹、锻体玄丹、悟道丹各 3 张。 |
| `ladder` | 仅作抽牌概率对照。化神普通发牌和续换抽到低境界牌时，以 50% 概率在原堆重抽一次。首换规则不变，50% 是实验参数。 |

## 接入自己的策略

```js
const {runTable, card} = require('./');

async function main() {
  const game = await runTable({
    seed: 51001,
    mode: 'normal',
    makePolicy(seat) {
      if (seat !== 0) return;
      return {
        act({allowed, spent}) {
          const id = allowed.roll?.find(x => card(x).realm === 1);
          if (id && spent === 0) return {action: 'roll', id};
        }
      };
    }
  });
  console.log(game.players.map(p => p.rank));
}
main().catch(console.error);
```

策略只收到决策时可见状态的副本。对手只提供上一轮公开状态。未实现的决策会交给示例策略。先看[策略示例](examples/policy.js)，再按[接口与记录格式](docs/接口.md)接入。内置策略用于测试规则和数据流程，未加载任何训练权重，不代表实战托管强度。

## 目录

| 位置 | 用途 |
|---|---|
| [src/index.js](src/index.js) | 对外接口、动作检查和可见信息隔离 |
| [src/env](src/env/) | 八人匹配、准备、抽换、突破、仙命、结算与示例策略 |
| [src/battle](src/battle/) 和 [src/engine](src/engine/) | 战斗输入转换、执行引擎及规则快照 |
| [data](data/) | 卡表、仙命映射、规则与候选组合的汇总频次 |
| [test](test/) | 规则、边界、版本和整桌回归测试 |
| [validation](validation/) | 可选的本地天梯回放与抽换牌核验工具 |

## 验证范围

战斗按 1.8.10 历史口径，每场最多 64 次单方行动。回合开始计入行动，追击不另计。双方各 32 动后比较剩余生命，平血按先手胜。准备期仍有部分简化效果，候选组合按项目已有的汇总频次采样。

导出时用 764 桌历史记录做了对照。独立版和同日项目源码的 49,452 条战斗输出一致。与天梯实录相比，可判定的 49,408 场中有 41,928 场同时吻合胜负和血差。详见[核验方法和限制](docs/核验.md)。

仓库不含真实天梯回放、玩家记录、训练权重、强化学习任务、客户端或桌面托管程序。默认运行只做模拟，不执行模型训练。
