---
name: channels-video-publish
slug: channels-video-publish
displayName: 视频号发布助手
version: 1.3.0
description: 内容做好之后的视频号发布助手。成品视频 + 文案就绪后，默认上传、填短标题/描述、归入合集、声明原创并保存草稿；发表和定时发表必须显式开关。支持按天批量排期、对账和改期。当用户说「发视频号」「视频号发布」「上传视频号」「视频号定时发表」「视频号排期」「查一下哪些没发」「改一下发布时间」时使用。
agent_created: true
---

# 视频号自动发布

## 它接的是哪一段

**内容生产之后的那一段。**

你已经有成品 mp4 和写好的文案，接下来要在网页后台里做一堆重复动作：传文件、填短标题、写描述、选合集、勾原创、点日历设定时。这些动作每条视频都要重来一遍，跟内容质量毫无关系，但必须人肉完成。

本 skill 把这整段收敛成一条命令，**默认只保存草稿，绝不自动发表**。

## Agent 操作边界

除非用户明确要求「立即发表」或「定时发表/排期」，**永远不要添加 `--publish` 或 `--schedule`**。
用户只说上传、准备、保存、试跑、检查或未明确发表意图时，使用默认草稿模式；可先用 `--offline` 校验计划。

| 它负责 | 它不负责 |
|---|---|
| 上传成品视频 | 剪辑、合成、加字幕 |
| 填短标题、描述 | 写文案、想选题 |
| 归入合集 | 做封面、生成素材 |
| 声明原创 | 互动、评论、看数据 |
| 设定时 / 按天批量排期 | 删除已发布内容（不可逆，本 skill 不做） |
| 发完之后：对账、改期 | — |

## When to use

- 「把这条视频发到视频号」「视频号定时发 10-15 07:00」
- 「这十几条视频排一下，每天发一条」
- 「查一下视频号里哪些发了哪些没发」
- 「把已经排上的那条改到后天」

## 前置条件

1. Chrome 带远程调试端口、用独立 profile 启动（别污染常用浏览器）：
   ```bash
   /Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome \
     --remote-debugging-port=9222 --user-data-dir=/Users/jx/ChromeAutomation &
   ```
   在该浏览器里**手动扫码登录**视频号助手。会话会过期，脚本退出码 3 会提示。

   🔴 **在 WorkBuddy 沙箱里启动 Chrome 会连踩三层**（2026-11-21 实测，Chrome 157）：

   | 现象 | 原因 | 解法 |
   |---|---|---|
   | exit 21，`Failed to create a ProcessSingleton … Aborting` | profile 里有残留 `SingletonLock`（**只有 kill/崩溃等非正常退出才会留下**；CDP `Browser.close` 优雅退出会自动清理） | 把 profile 整个 `mv` 到 `/tmp` 再启动（`mv` 需提权） |
   | exit 133，`sandbox initialization failed` + `GPU process isn't usable. Goodbye.` | Chrome 子进程起不了自己的沙箱 | **必须 `dangerouslyDisableSandbox`**，且**前台**跑二进制（超时自动转后台，进程继续活着），加 `--disable-gpu` 更稳 |
   | 9222 一直不监听 | 用 `open -na … --args` 启动时参数丢失 | 别用 `open`，直接用二进制路径 |

   看到 `DevTools listening on ws://127.0.0.1:9222/…` 才算成功。收尾用 CDP `Browser.close`
   优雅退出（profile 才会落盘），确认端口关闭后再 `mv` 回原目录。
2. node 依赖 `ws`：`/Users/jx/.workbuddy/binaries/node/workspace/node_modules`
3. 跑之前必须清代理（否则 9222 流量被劫持到 80）：
   ```bash
   unset http_proxy https_proxy all_proxy HTTP_PROXY HTTPS_PROXY ALL_PROXY NODE_OPTIONS
   export NO_PROXY='127.0.0.1,localhost'
   ```
4. ⚠️ **开工先探登录态再传视频**：直接 `goto /platform/post/list`，若 3 秒内被重定向到 `/login.html`
   说明 cookie 过期（实测停用 16 天即失效），此时应打开登录页让人扫码，
   **不要在过期状态下开始上传**——传完 30MB 视频才发现白跑。
   Bash 工具里需要 `dangerouslyDisableSandbox: true`。

## Workflow

### Step 1 — 确认输入

- 成品视频（mp4）、**短标题 ≤16 字**、描述、合集名（默认「怎么活得更好」）
- 目标日期：**必须 ≤ 今天+14 天**（视频号硬限制，脚本会自动校验并中止）

### Step 2 — 先离线校验或 dry-run

```bash
node scripts/cdp-publish.js --offline --file /path/a.mp4 --title "标题"
node scripts/cdp-publish.js --file /path/a.mp4 --title "标题" --dry-run
```

`--offline` 不连接 Chrome，只校验本地参数、文件和定时窗口；`--dry-run` 会上传并填字段，
但**不保存草稿、不点发表**。

### Step 3 — 保存草稿或显式发表

- 默认：不带发表开关，保存草稿并核对后退出
- 定时发表：`--schedule --day/--hour`（可加 `--month`）
- 即时发表：`--publish`；旧 `--immediate` 不可单独使用
- 批量排期：维护 episodes.json，用 `--episodes <文件> --ep <编号> --schedule ...`

### Step 4 — 核对

- 到草稿箱/发表记录核对日期时间与原创标记
- 核查原创：`node scripts/check-original.js`

## 批量排期（最常用的姿势）

做一个系列时，真正省时间的用法是**一次配好，按天自动发**：

```bash
# episodes.json 里放好每一期的 file / title / desc / day
node scripts/cdp-publish.js --episodes episodes.json --ep 24 --schedule --day 15 --hour 07
```

完成后视频号里会排成一列「将于 X 月 X 日 07:00 发表」，你不用再管它。
注意视频号定时**最远只能选 14 天后**，超窗脚本直接中止（退出码 4），所以批量要按滚动窗口分批排。

## 发完之后

- **对账**：`node scripts/list-all.js` — 一次拉全量列表（标题/时间/原创状态），
  和本地文件一比就知道哪些没发、哪条漏了原创
- **改期**：`node scripts/reschedule.js <ep> <月> <日> <时> [分]` —
  默认只改时间并保存草稿/停在待发表；只有补 `--publish` 才走「修改并重新发表」

## CLI

```
node scripts/cdp-publish.js --file <mp4> --title <短标题> [--desc <描述>]
       [--album <合集>] [--duration <秒>] [--dry-run] [--offline]
       [--publish | --schedule --day <日> --hour <时> [--month <月>] [--minute <分>]]
node scripts/cdp-publish.js --episodes episodes.json --ep 24 --schedule --day 15 --hour 07
node scripts/check-original.js [--all]
node scripts/list-all.js
node scripts/reschedule.js <ep> <月> <日> <时> [分] [--publish] [--offline]
```

退出码：`0` 成功（含草稿/dry-run/offline）｜`1` 参数或执行失败（含单独 `--immediate`）｜`2` 需扫码确认且未发表｜`3` 登录态失效需重扫｜`4` 定时日期超窗口（**未发布**）

## 安全规则（不要跳过）

- 目标日超 14 天窗口 → **中止，不发布**（宁可少发不错发）
- **默认草稿、发表必须显式开关**：`--publish` 立即发表，`--schedule` 定时发表；`--day`、`--hour` 和旧 `--immediate` 都不能单独触发发表
- 日期/时间回填校验不符 → 中止
- **原创声明必须真实点击**，不要只改 DOM 属性
- 合集选中后**回读 `.post-album-display-wrap` 的文本**确认，不能只信「点击返回成功」
- 短标题 >16 字会让「发表/保存草稿/手机预览」按钮**静默变灰**，点之前先自检长度
- 🔴 **短标题禁止大多数标点**：后端提示「标题包含特殊字符，符号仅支持书名号、引号、冒号、加号、
  问号、百分号、摄氏度，逗号可用空格代替」。**中文逗号「，」判定违规**（同样会让三个按钮一起变灰）。
  文案里带「，」的标题必须改成「：」或空格再填（2026-11-05 系列四 ep11/ep15 因此发不出去）。
- 按钮变灰时先读 `.error-title` 的可见文本（`offsetHeight > 0` 才是真报错），比盲猜快
- 描述长度控制在 **950 字以内**（官方上限 1000，留余量；超出同样会让按钮变灰）
- 删除已发布条目不可逆且丢播放/赞数据，**必须用户明确确认**（本 skill 不含删除动作）
- 已发布条目**不能补声明原创**；>6 个月的连修改都不行，只能删旧重发
- 🔴 **已发布的时间不可改**：已发布行只有「置顶/分享/弹幕管理/评论管理/修改描述和封面/可见权限/删除」，
  没有「修改并重新发表」（那个只在定时/草稿上出现）。要改发布时间只能删了重传。
  ⚠️ 删除按钮的自动化尚未打通（DOM click / 父级 click / locator / 坐标换算均失败，
  也没有原生 confirm），目前需人工在后台删；待试「视频详情页删除」或抓 XHR 删除接口。

## 已知限制

- ✅ 已覆盖：上传、短标题、描述、合集、原创、保存草稿、显式发表/定时、改期
- ⚠️ 时间面板的小时点选偶发失效 → 脚本已内置「校验 + 重试 + 面板自动重开」
- ℹ️ **Chrome 版本差异**：playwright-core 的 `connectOverCDP` 在 Chrome 153 会握手卡死
  （所以主脚本用原生 CDP）；**Chrome 155 / 157 实测可用**，上传→合集→原创→发表全链路正常
  （2026-11-04 / 2026-11-21 两次验证）。
  不要绝对化「必须原生 CDP」——先试 playwright，卡住再退回 CDP。
- ⚠️ **合集计数只统计已发布视频**：合集管理页/下拉里显示「共 N 个内容」不含定时中的条目，
  「共 1 个内容」不代表定时稿没选上合集。验证定时稿的合集绑定：
  列表行悬浮「修改并重新发表」打开编辑页，看合集字段是否回显目标合集名。

> 视频号助手新版是 SPA，发布表单藏在 **0×0 的 iframe** 里，鼠标坐标点击全部失效，
> 这也是为什么必须用 CDP 直连而不是普通的浏览器自动化。全部踩坑记录在
> `references/troubleshooting.md`，**改脚本前先读它**。

## 相关

- **抖音**发布见 skill `douyin-video-publish`（同一套思路，但 DOM 结构完全不同，脚本不可互换）

## 创建新合集（发布页内可完成）

「添加到合集」下拉里自带「创建新合集」入口（`.create`），流程：
点下拉 → 点「创建新合集」→ 弹窗输入标题（**上限 20 字；创建后标题每年只能改 5 次**）→ 点「创建」→
出现「已创建合集」提示 → 重新打开下拉选中新合集 → Escape 关闭。

> 2026-11-05 后台实测更正：旧文档写的「上限 10 字、创建后不可修改」是错的。
> 创建弹窗的计数器是 `0/20`，说明区写明「合集创建之后，标题每年只能修改 5 次」。
> 因此命名可以放宽到 20 字，但一年只有 5 次改名机会，仍建议一次定死。
参考实现：`macros/ch-ep01-publish.js` 第 4 节。立即发布 = radio 保持 value=0（不定时，默认值）。

## 文件

- `scripts/cdp-publish.js` — 主发布脚本（上传 / 填字段 / 合集 / 原创 / 定时 / 批量）
- `scripts/list-all.js` — 全量列表导出，用于对账「哪些发了哪些没发」
- `scripts/reschedule.js` — 改已排期条目的时间
- `scripts/check-original.js` — 原创声明状态核查
- `references/troubleshooting.md` — **踩坑清单，改代码前必读**
- `assets/episodes.example.json` — 批量排期配置模板

## 更新日志

### v1.3.0（2026-12-02）
- 默认改为保存草稿并核对；发表与定时发表分别必须显式传 `--publish`、`--schedule`
- 新增 `--offline` 本地计划校验；改期默认不再点最终发表

### v1.2.2（2026-11-04）
- 安全规则补两条：合集选中后回读 `.post-album-display-wrap` 文本；短标题 >16 字会让按钮静默变灰
- 已知限制更正 Chrome 版本结论：153 卡死、**155 实测 playwright 全链路可用**，不必一律退回原生 CDP
- 验证来源：系列三第 16 期立即发布（96 条，合集计数 16，原创 ✅）

### v1.2.1（2026-10-20）
- 🔴 定时/改期必须**回读校验日期**：只校验时间会静默按旧日期发出，
  `references/troubleshooting.md` 新增第 13 条（含防御代码）
- 新增第 14 条：已定时条目走「修改并重新发表」改期，比删了重传快且不产生重复条目
- 已知限制补充：合集计数只统计已发布视频，定时稿的合集绑定要看编辑页回显

### v1.2.0（2026-10-11）
- 定位重写：明确为「内容做好之后的发布环节」，主线是自动发布与批量排期，
  对账/改期降为发完之后的辅助能力
- 新增「它负责 / 不负责」边界表，避免被当成剪辑或文案工具调用
- 批量排期提升为独立章节（系列内容一次配好、按天自动发）

### v1.1.0（2026-10-10）
- 新增 `reschedule.js`：已排期未发布条目可直接改时间，不用删稿重传
- 新增 `list-all.js`：一次性拉全量列表，用于对账
- 时间面板 hour/minute 点选加「校验 + 重试 + 面板自动重开」，修掉偶发不生效
- 时间戳对账要用北京时区换算（`toISOString()` 是 UTC，差 8 小时）
