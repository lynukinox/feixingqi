# 云端飞行棋 · 新对话交接

更新于 2026-12-17。接手时先读本目录的 `AGENTS.md`，再运行 `git status --short --branch` 和 `git log -1 --oneline`。联机优化已上线并完成公网验收，尚未指定下一项功能。

## 当前版本

- 工作目录为 `E:\Documents\ChatGPT\飞行棋`。GitHub 为 [lynukinox/feixingqi](https://github.com/lynukinox/feixingqi)，主分支为 `main`。本次先用 Railway CLI 发布，再本地提交，未推送 GitHub。保存时本机跟踪的 `origin/main` 为 `0eb94e0`。用 `git log -1 --oneline --grep=5144dc49` 定位本次提交。
- [正式游戏](https://feixingqi-production-27ec.up.railway.app/) · [本次版本入口](https://feixingqi-production-27ec.up.railway.app/?v=5144dc49) · [健康检查](https://feixingqi-production-27ec.up.railway.app/health)。版本参数取自部署 ID，不能指定历史版本。
- Railway 部署 `5144dc49-1173-415f-9cfb-f751e77639a2` 于 12 月 17 日报告 `SUCCESS`。首页入口为 `/assets/index-D31EWVtR.js`，样式为 `/assets/index-B0w-K8sq.css`。本地保存前核对过本次发布包的 63 个文件，内容均与工作区一致。
- 公网验收通过。两个独立手机尺寸的 Edge 页面完成健康检查、建房、邀请加入、回合权限校验、真实掷骰和起飞同步、刷新重连、退出测试房间。本次按改动选测，未重跑全部测试。
- 现用米白底、深蓝主按钮、暖橙飞机和传统四色棋盘。用户明确不喜欢夜空主题。手机优先，保留掷骰时上下滑动、棋盘与操作区跳转、卡面紧凑和手牌数量可见。
- `README.md` 已更新联机说明。`PROGRESS.md` 仅作历史记录，旧临时网址已失效。当前规则以 `src/engine.js`、`server/index.js` 和对应测试为准。

## 本次故障与恢复

- 发布前，旧部署 `b8ccdf7f-196b-4636-9be1-d58cbe79f2f5` 因启动时抛出「房间存档损坏」而崩溃。旧版在等待房间最后一人离线超时后仍会写入空房间。新版在该情形下移除空房间，并把删除结果写入存档。
- 新版启动日志确认已把原文件完整备份至持久卷的 `/app/data/rooms.json.recovery-1797501942186.bak`，跳过 1 个空房间，过期筛选前没有其他房间。未清空卷。备份含潜在私人信息，禁止提交或公开。
- `server/room-store.js` 会在跳过无效房间号、成员列表缺失或为空的记录前备份原文件。JSON 无法解析、存档版本不符或备份写入失败时仍会停止启动。遇到此类问题先核对部署日志、卷挂载和备份，保留原件，在副本上排查。不要用空文件覆盖存档。

## 联机行为

- 服务器裁定点数和落点。掷骰收到结果即可选机，超过 400 毫秒才显示等待提示。选机先播放本机预测路线，若被拒绝则回到权威局面。默认时限 30 秒，自己的最后 5 秒高亮。操作请求超时会重连核对，不自动重发。
- 同一连接回到前台时带上房间版本。版本一致只回传确认和服务器时间，不增加版本、不重置时限。新连接凭席位令牌恢复。重连、切后台或更新追上移动动画时直接应用最新局面，旧动画不能覆盖新回合。
- 房间广播按席位过滤手牌，仅带最近 4 条用卡动态和最多 4 条补牌提示。连续用卡时加快提示播放。存档复用未变化房间的序列化结果，仍在广播前原子替换整个文件。
- 本机四人技能局连续出牌后的单次掷骰，单席位房间 JSON 从 7,162 字节降到 3,237 字节，约减少 55%。这是特定场景的数据量对比，公网延迟受实际网络影响。

## 启动与验证

在项目根目录使用 PowerShell。首次安装或锁文件变化时执行 `npm ci`。单端口运行游戏用下面两条命令。

```powershell
npm run build
npm start
```

打开 [本机游戏](http://127.0.0.1:3001/)。若 3001 已在运行，先看 [本机健康检查](http://127.0.0.1:3001/health)，不要重复启动。前端更新后重新构建并刷新即可。改服务端需重启，注意本机正在进行的对局。需要前端热更新时另开终端执行 `npm run dev`，使用 Vite 打印的地址，Socket.IO 代理到 3001。

平衡分析工具使用 `npm run balance`，默认仅监听 [本机 3100 端口](http://127.0.0.1:3100/)。`balance/` 下的工具源码随 Git 保存，报告写入忽略目录 `data/balance/`。两者均不进游戏发布包。

按改动选测，用户不希望反复跑全套。规则测试可用 `node --test tests/board-position.test.js` 等，完整单元测试为 `npm test`。浏览器脚本使用 Playwright 和 Edge，通常自建临时服务。

| 改动 | 对应检查 |
|---|---|
| 手机排版、手牌稳定性 | `scripts/mobile-polish-check.mjs`、`scripts/hand-stability-check.mjs` |
| 联机延迟、重连 | `scripts/response-check.mjs`、`scripts/reconnect-resilience-check.mjs` |
| 建房、权限、手牌隔离、存档恢复 | `npm run test:online`、`node --test tests/online.test.js tests/recovery.test.js` |
| 切后台、连续用卡、电脑接管 | `scripts/animation-check.mjs`、`scripts/card-playback-check.mjs`、`scripts/rejoin-check.mjs` |
| 技能、组队、快捷信号 | `scripts/skills-check.mjs`、`scripts/team-check.mjs`、`scripts/signals-check.mjs` |
| 创意投稿、收藏 | `scripts/idea-inbox-check.mjs`、`scripts/idea-library-check.mjs` |

命令示例为 `node scripts/team-check.mjs`。旧脚本可能还在断言飞行日志，当前动态只记用卡。先核对真实行为。构建时 Phaser 单独分包超过 500 kB 的提示已知。

## 代码地图

| 入口 | 职责 |
|---|---|
| `index.html`、`src/main.js` | 页面、回合调度、本地人机、联机移动预测与动画中断 |
| `src/local-match.js`、`src/guide.js` | 本机继续上局、规则检索与卡池概率 |
| `src/move-preview.js` | 有落点计算及界面组件，主入口尚未调用 `mountMovePreview`，不能据此认定路线切换已开放 |
| `src/engine.js` | 前后端共享规则、移动、卡池、胜负与 AI |
| `src/board.js`、`src/board-position.js`、`src/board-picker.js` | Phaser 棋盘、叠机坐标、选目标预览。不可直接修改共享的 RING 坐标 |
| `src/game-view.js`、`src/hand-view.js`、`src/skills-ui.js` | 回合信息、复用手牌节点、选择目标和弃牌 |
| `src/theme.css`、`src/mobile-polish.css`、`src/card-detail.css` | 日间主题、手机布局、卡牌细节。入口以 index.html 的模块引用为准 |
| `src/online.js`、`server/index.js` | Socket.IO、席位、房主、掉线恢复、操作校验。服务器裁定联机状态 |
| `src/idea-inbox.js`、`server/idea-inbox.js` | 统一创意投稿与管理员审核。房间创意和归档另见 skill-ideas.js、idea-store.js |
| `src/match-history.js`、`server/room-store.js` | 浏览器最近 30 局战绩、服务端房间快照 |

## 玩法基线

- 经典、技能自由对战和技能 2v2，支持人机、同屏和好友联机。开局四架全部停在机场。正常掷出 2、4、6 可起飞，仅正常掷出 6 可追加行动。进度 -1 为机场，0 为起飞区，1–50 为公共航道，51–56 为最终航道，56 归航。
- 标准局一人归航 4 架获胜，快速局为 3 架。2v2 红蓝对角、黄绿对角，按红黄蓝绿逐人行动。任一队员达标全队获胜。队友普通移动互不撞机，手牌互相可见，开局前和结算后换位需对方同意。
- 技能开局每人 2 张，掷骰前可连续用卡。每人独立完成 4 个完整回合补 1 张。归航、被撞毁有补牌，正常撞机按击毁数奖励，普通技能击杀不奖，怪兽另计。手牌上限 6，支持主动弃牌和满手时放弃新牌或替换旧牌。
- 联机默认行动时限 30 秒，确认掉线后有 15 秒重连宽限期，电脑可接管。重连依赖同一浏览器保存的席位凭据。不要为排障随意清除站点数据。支持五种快捷信号、再来一局、转让房主、邀请链接与二维码。

### 技能卡

讨论时优先用原名。全卡池总权重 108，各卡可重复抽取。单次概率等于卡的权重除以本局启用卡的总权重。自定义卡池会改变概率。

| 原名 / 当前显示名 | 代码键 | 权重 | 关键效果 |
|---|---|---:|---|
| 定点骰子 | dice | 15 | 指定己机和 1–6 点立即行动，保留正常掷骰 |
| 路障 / 城墙 | barrier | 5 | 公共空格放置，首架经过或落下的飞机撞毁，跳飞跨过不触发 |
| 导弹 / 爆爆爆 | missile | 10 | 选己方公共航道飞机，沿道路 3 格，含最终航道、其他友机和城墙，发射机免疫 |
| 护盾 | shield | 10 | 2v2 可保护自己或队友已起飞且未归航的飞机，不叠加。抵一次撞机、范围攻击、奶龙或城墙。普通撞机时攻击者停在目标前一格 |
| 干扰 / 精准拆牌 | disrupt | 5 | 确认后消耗，私下查看一名对手的手牌并指定弃 1 张。仅一张时直接拆，超时由电脑代选 |
| 回收 / 他就堵了 | recycle | 10 | 抽 2 张并结束本回合，飞机不移动 |
| 全机起飞 / 一起起飞 | double | 10 | 机场内全部起飞，无可起飞机时换抽 1 张 |
| 三倍推进 / 强行顶 | triple | 10 | 下次实际移动乘 3，两层乘 9，起飞不消耗 |
| 倒退四格 / 退退退退 | retreat | 10 | 自己或对手航道内飞机倒退 4 格，可叠至 12 或 36 格，支持反向跳跃和飞跃 |
| 双倍巡航 | cruise | 8 | 仅己机，持续翻倍，可叠三倍，进最终航道或被击毁后清除 |
| 窃取 / 顺手牵羊 | steal | 5 | 随机拿走指定对手的 1 张手牌 |
| 奶龙变身（原牺牲） | sacrifice | 2.5 | 公共航道原机变身，每人一只。选中才移动，不加速、不跳飞，沿途或被落格时吃敌我飞机，敌机每架奖一张。吃满两架原地恢复，进终道自动恢复并走完余步 |
| 定时炸弹 | bomb | 7.5 | 放在己机所在公共格或外环前后 3 格内。计自己 2 个完整回合，放置当回合计入，6 点额外行动不计。沿路 5 格内引爆，波及敌我飞机、怪兽和城墙，含最终航道，护盾可挡一次 |

## 技能卡心愿单

以下为候选效果，尚未加入卡池。数值为初步设想，保留候选不代表授权开发。

| 卡名 | 效果设想 |
|---|---|
| 传送门 | 在公共航道放置两个互通的传送门。任何飞机落在其中一个门上时，传送到另一个门。持续 3 轮。 |
| 巨型飞机 | 将一架飞机变大，同时占据前方一格、当前格和后方一格。移动时撞击范围覆盖这 3 格。 |
| 黑洞 | 在指定格生成黑洞。每轮将前后 5 格内的飞机向中心吸引 2 格，进入中心则坠机。 |

## 发布与后续约定

1. 默认只改本机。“git”按本地提交处理。明确要求推送、上线时再操作。GitHub 与 Railway 有关联，推送前核实是否会触发部署。不要把本机数据、密钥、令牌、日志或测试产物提交或上传。
2. 当前是 Railway Free，用户不愿绑卡。项目 `vigilant-motivation`，环境 `production`，服务 `feixingqi`，单实例。持久卷 `feixingqi-volume` 挂在 `/app/data`，保存房间和创意等数据。不要删除卷、清空数据或重建域名。Render 曾要求绑卡，未创建服务。
3. 发布前核对账户、项目和目标服务。可用 `npx --offline --yes @railway/cli status`。使用本次提交重新生成干净发布目录，只包含 Dockerfile、.dockerignore、railway.json、package.json、package-lock.json、index.html、vite.config.js、src、server、public。不要复用旧的 .tools 发布快照。检查 Railway 当前配置支持情况，CLI 曾提示旧配置格式将弃用。
4. 明确授权后，可从项目根目录执行 `npx --offline --yes @railway/cli up <干净发布目录> --path-as-root --service feixingqi --environment production --detach`。等待新部署成功，核对启动日志和卷挂载。用本次发布源码构建本地 `dist`，再执行 `node scripts/public-check.mjs https://feixingqi-production-27ec.up.railway.app`。脚本会核对首页入口、健康检查、双端同步和刷新重连，并退出测试房间。
5. 用户希望中文简短沟通。可能影响帧率、增加等待或加大规则联动风险的功能，先提示具体影响与简化方案。心愿单只记录候选。自有域名、前后端分离和独立数据库都只讨论过，尚未决定实施。
