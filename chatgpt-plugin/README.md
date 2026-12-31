# Life Planner for ChatGPT Desktop

桌面版的「规划」和「学习」复用 DSH 的面板与本机业务逻辑。两端同时安装时使用同一台电脑上的规划和学习数据；同账户的其他设备有各自独立的数据。MCP 通过本机 stdio 启动，面板读写不需要配置远程服务。

## 本地安装

1. 安装满足 `^22.16.0 || >=23.8.0` 的 Node.js，并确认桌面端能在 `PATH` 上找到 `node`。
2. 解压 ChatGPT 安装 ZIP。将包含 `.agents/plugins/marketplace.json` 的解压根目录添加为本地插件市场。
3. 在 ChatGPT Desktop 左上角切到「ChatGPT」，在左侧「插件」搜索 **Life Planner**，选择带文件夹标记的本地插件。在详情点「打开插件」，从面板顶部切换「规划」和「学习」。
4. 若已安装旧版 DSH，请先完全退出旧版，再将它更新到支持本机共享存储的版本。两端均为共享版后可同时使用。新版首次启动会登记自己的数据位置。发现两套已用的数据时会在「设置 → 通用设置」提示，原数据保留。

本地市场的安装步骤见 [OpenAI 插件打包说明](https://developers.openai.com/plugins/build/plugins#how-local-marketplaces-work)。安装包可与 DSH ZIP 分别更新。

## 外部工作区的 AGENTS.md

打开「学习 → 外部工作区 → AGENTS.md 样例」即可复制或下载本版的单门课程和任务分组预设。也可以点「复制命令」发给已获学习工具授权的外部 Agent。已开启学习权限的 ChatGPT 对话可用 `study_agents_md` 直接读取内置样例，传 `kind="course"` 或 `kind="group"`。查看样例不会修改工作区。

离线原文在本安装包的 `chatgpt-plugin/dist/planner/templates/` 下，分别为 `external-agent.md` 和 `external-group-agent.md`。已有工作区请先把个人说明移到 `DSH LEARNING PRESET` 标记外，再点「更新学习预设」预览并确认，同时更新配套脚本。

## 提醒与建议

- 「设置 → 通知设置」分别控制系统通知和规划面板提醒。两端共用这两个开关。同一条提醒只由一个后台发送系统通知，只在一个可见的规划面板显示。只想看到一种提醒时，关闭另一项即可。「发送测试通知」仅测试当前应用。
- 「后台提醒优先使用」默认自动选择。若在系统里为某个应用设置了优先级通知，可以优先选择 DSH 或 ChatGPT。选中的应用接管提醒和常规后台同步，退出后由另一端接手。
- 「设置 → 通用设置 → 本机插件同步」可管理关闭 ChatGPT 后继续提醒和登录系统时启动。开机启动默认关闭，关闭后台开关时会一并取消开机启动。DSH 独立运行时也能接管提醒，切换应用会沿用已有的发送间隔和时段上限。
- ChatGPT 独立运行时每天更新本机建议。需要 AI 建议时在已授权的 ChatGPT 会话中要求生成并保存今日建议。与 DSH 同时运行且开启自动生成时，DSH 仍可调用 DeepSeek。当日已有手动保存的 ChatGPT 建议时，自动生成会保留它。
- 学习面板实测的活动区间进入原习惯统计。对话可以用实测或用户提供的起止时间补记或扣除近 24 小时的区间。重叠记录只计一次。
- 两端的会话授权和密钥互相独立。面板数据通过 UI 专用工具返回。会话工具只处理用户明确发起的学习或建议操作。

## 对话权限

在 ChatGPT 的会话侧面板打开「对话权限」，或在会话中请插件登记当前对话。随后可在「规划 → 对话权限」查看已登记、已调用过插件的会话，填写备注名，并按会话分别开启规划读取、规划编辑、学习工具、本机学习脚本、学习画像、今日建议和时长修正。所有权限默认关闭，撤销后下一次工具调用立即生效。学习脚本使用与 DSH 相同的本机 Node 执行能力，用于独立课程的批量建库和维护。Windows 的 PDF 提取使用系统 `PATH` 上的 `pdftotext`，macOS 也可使用系统 PDFKit。

插件只使用宿主传入的匿名会话标识，因此该列表会从已接触插件的会话开始记录。不读取其他会话的历史。开启学习画像工具时，仍以「习惯」内的画像类别设置决定可提供的摘要。面板数据的本机同步独立于对话授权。

开启学习工具后，未绑定任务的对话可以创建独立任务或任务分组。管理分组时请指定分组和课程。已有课程可按原 ID 加入，移出分组后仍保留任务和进度。删除学习任务会清除插件内的任务进度，须先明确确认，课程目录仍保留。

## 开发和打包

```text
pnpm --dir chatgpt-plugin install --frozen-lockfile
node plugin/build-client.mjs
node chatgpt-plugin/build.mjs
node chatgpt-plugin/test/desktop.mjs
node chatgpt-plugin/test/shared-scheduler.mjs
python tools/package-release.py
```

`chatgpt-plugin/dist/` 是可重建的安装产物。开发仓库里不用复制任何本机数据库，测试默认使用临时库；可以用 `LIFE_PLANNER_TEST_ROOT` 指定工作区里的隔离目录。
