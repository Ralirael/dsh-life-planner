# Life Planner for ChatGPT Desktop

桌面版的「规划」和「学习」复用 DSH 的面板与本机业务逻辑。两端同时安装时使用同一台电脑上的规划和学习数据；同账户的其他设备有各自独立的数据。MCP 通过本机 stdio 启动，面板读写不需要配置远程服务。

## 本地安装

1. 安装满足 `^22.16.0 || >=23.8.0` 的 Node.js，并确认桌面端能在 `PATH` 上找到 `node`。
2. 解压 ChatGPT 安装 ZIP。将包含 `.agents/plugins/marketplace.json` 的解压根目录添加为本地插件市场。
3. 在 ChatGPT Desktop 的本地插件市场启用 **Life Planner**。在本机运行的 Desktop 会话中打开「规划」或「学习」。
4. 若已安装旧版 DSH，请先完全退出旧版，再将它更新到支持本机共享存储的版本。两端均为共享版后可同时使用。新版首次启动会登记自己的数据位置。发现两套已用的数据时会在「设置 → 通用设置」提示，原数据保留。

本地市场的安装步骤见 [OpenAI 插件打包说明](https://developers.openai.com/plugins/build/plugins#how-local-marketplaces-work)。安装包可与 DSH ZIP 分别更新。

## 提醒与建议

- 「设置 → 通用设置 → 本机插件同步」可管理关闭应用后继续提醒和登录系统时启动。开机启动默认关闭，关闭后台开关时会一并取消开机启动。
- 运行时可每天更新本机建议。需要 AI 建议时在 ChatGPT 会话中明确要求生成并保存今日建议。没有打开会话时无需使用模型额度。
- 学习面板实测的活动区间进入原习惯统计。对话可以用实测或用户提供的起止时间补记或扣除近 24 小时的区间。重叠记录只计一次。
- 两端的会话授权和密钥互相独立。面板数据通过 UI 专用工具返回。会话工具只处理用户明确发起的学习或建议操作。

## 对话权限

在 ChatGPT 的会话侧面板打开「对话权限」，或在会话中请插件登记当前对话。随后可在「规划 → 对话权限」查看已登记、已调用过插件的会话，填写备注名，并按会话分别开启规划读取、规划编辑、学习工具、学习画像、今日建议和时长修正。所有权限默认关闭，撤销后下一次工具调用立即生效。

插件只使用宿主传入的匿名会话标识，因此该列表会从已接触插件的会话开始记录。不读取其他会话的历史。开启学习画像工具时，仍以「习惯」内的画像类别设置决定可提供的摘要。面板数据的本机同步独立于对话授权。

## 开发和打包

```text
pnpm --dir chatgpt-plugin install --frozen-lockfile
node plugin/build-client.mjs
node chatgpt-plugin/build.mjs
node chatgpt-plugin/test/desktop.mjs
python tools/package-release.py
```

`chatgpt-plugin/dist/` 是可重建的安装产物。开发仓库里不用复制任何本机数据库，测试默认使用临时库；可以用 `LIFE_PLANNER_TEST_ROOT` 指定工作区里的隔离目录。
