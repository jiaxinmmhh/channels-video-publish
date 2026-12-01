# channels-video-publish · 视频号发布助手

**内容做好之后，把它发出去的这一段。**

你的成品视频和文案已经就绪，接下来要在网页后台里重复这些动作：传文件、填短标题、
写描述、选合集、勾原创、点日历设定时。每条视频都要重来一遍，跟内容质量毫无关系，
但必须人肉完成。

这个 skill 把整段收敛成一条命令。**默认只保存草稿，绝不自动发表**；立即发表或按天排期
必须在命令里明确授权。

支持 WorkBuddy / QClaw / ima / Claude Code / Cursor。

## 它做什么

```bash
node scripts/cdp-publish.js --file output.mp4 --title "短标题" \
  --desc "描述" --album "怎么活得更好" --duration 516
```

默认流程：上传视频 → 填短标题 → 写描述 → 归入合集 → 声明原创 → 保存草稿并核对 → 停止。

批量排期（做系列内容时最省时间的用法）：

```bash
node scripts/cdp-publish.js --episodes episodes.json --ep 24 --schedule --day 15 --hour 07
```

`--schedule` 才会提交为定时稿；不带它只会保存草稿。

| 负责 | 不负责 |
|---|---|
| 上传成品视频 | 剪辑、合成、加字幕 |
| 填短标题、描述 | 写文案、想选题 |
| 归入合集 | 做封面、生成素材 |
| 声明原创 | 互动、评论、看数据 |
| 设定时 / 按天批量排期 | 删除已发布内容（不可逆，本 skill 不做） |
| 发完之后：对账、改期 | — |

## 为什么自己写脚本很麻烦

视频号助手新版是 SPA，**真正的发布表单藏在一个宽高为 0×0 的 iframe 里**：

- 鼠标坐标点击全部失效 → 只能用合成 DOM 事件或直接走 CDP
- 表单 iframe 的 URL 是 `empty.html` → 靠 URL 匹配定位的老脚本全废
- file chooser 在 0×0 iframe 里根本不触发 → 必须 `objectId` + `DOM.setFileInputFiles`
- ant-design / weui 组件基本只认真实点击事件 → DOM 层 `element.click()` 大面积无效

每一个都能耗掉一小时。全部解法固化在 `references/troubleshooting.md`。

## 安装

把整个目录放到 skills 目录下即可：

```
~/.workbuddy/skills/channels-video-publish/     # WorkBuddy
~/.claude/skills/channels-video-publish/        # Claude Code
```

依赖：`ws`（`npm i ws`）。

## 前置条件

1. 带远程调试端口启动 Chrome（用独立 profile，别污染常用浏览器）：

```bash
/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome \
  --remote-debugging-port=9222 --user-data-dir=/Users/jx/ChromeAutomation &
```

在该浏览器里**手动扫码登录**视频号助手。会话会过期，脚本会以退出码 3 提示。

2. 跑之前清代理（否则 9222 的流量会被劫持到 80）：

```bash
unset http_proxy https_proxy all_proxy HTTP_PROXY HTTPS_PROXY ALL_PROXY NODE_OPTIONS
export NO_PROXY='127.0.0.1,localhost'
```

## 用法

```bash
# 默认：保存草稿并核对，绝不发表
node scripts/cdp-publish.js --file video.mp4 --title "短标题" \
  --desc "描述" --album "合集名" --duration 516

# 显式立即发表（不定时）
node scripts/cdp-publish.js --file video.mp4 --title "短标题" --publish

# 显式定时发表（10-15 07:00）
node scripts/cdp-publish.js --file video.mp4 --title "短标题" \
  --schedule --day 15 --hour 07

# dry-run：上传+填字段，不保存草稿、不点发表
node scripts/cdp-publish.js --file video.mp4 --title "短标题" --dry-run

# offline：不连接 Chrome、不需要 ws/playwright，只校验本地输入和计划
node scripts/cdp-publish.js --offline --file video.mp4 --title "短标题"

# 批量排期（必须明确 --schedule）
node scripts/cdp-publish.js --episodes episodes.json --ep 24 --schedule --day 15 --hour 07

# 发完之后：对账 / 改期
node scripts/list-all.js                        # 哪些发了、哪些没发
node scripts/reschedule.js 24 10 16 07 00       # 改期后仅保存草稿/停在待发表，不点最终发表
node scripts/reschedule.js 24 10 16 07 00 --publish  # 明确允许「修改并重新发表」
node scripts/reschedule.js 24 10 16 07 00 --offline  # 离线检查，不连接浏览器
```

### 退出码

| 码 | 含义 |
|---|---|
| 0 | 成功（包括默认草稿、`--dry-run`、`--offline`） |
| 1 | 参数、输入或执行失败（含单独使用已废弃的 `--immediate`） |
| 2 | 发表需要扫码/确认，未发表 |
| 3 | 登录态失效，需重新扫码 |
| 4 | 定时日期超出 14 天窗口（**未发布**） |

## 安全设计

- 视频号定时**最远只能选未来 14 天**。脚本会提前校验，超窗直接中止，绝不误发
- **默认草稿，发表必须显式开关**：只有 `--publish` 才会立即发表，只有 `--schedule --day ... --hour ...` 才会定时发表；`--day`、`--hour` 或旧 `--immediate` 都不能单独触发发表
- 日期 / 时间回填会二次校验，不符预期就停
- 原创声明必须真实点击，不允许只改 DOM 属性
- 本 skill **不含任何删除动作** —— 删除已发布内容不可逆且会丢播放/赞数据

## 已知限制

- ✅ 已覆盖：上传、短标题、描述、合集、原创、保存草稿、显式发表/定时、改期
- ⚠️ 时间面板的小时点选偶发失效 → 脚本已内置「校验 + 重试 + 面板自动重开」

详见 `references/troubleshooting.md`。

## License

MIT
