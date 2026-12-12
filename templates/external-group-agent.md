## 外部 Agent 在 Life Planner 任务分组工作区的用法

这个父目录沿用 Life Planner 的学习分组、课程目录和进度。使用支持 SQLite 的 Node（22.16+ 或 23.8+）。如果终端没有合适的 Node，读 `.dsh-study/group.json` 中的 `runtime.path`。若 `runtime.runAsNode` 为真，只为当次调用设置 `ELECTRON_RUN_AS_NODE=1`。

- 从分组目录运行 `node .dsh-study/group.mjs status`，核对当天已选课程、各科进度、目录和学习日。默认归分组管理的课程也用以下命令。先读适用的课程指令和 `learning/index.md`；需要备题、分读材料时，可以为不同课程分派子 Agent，并指定各自的草稿。
- 在用户确认今天的安排后，用 `node .dsh-study/group.mjs today -` 提交课程 ID 的 JSON 数组。回执 `queued` 表示等待 Life Planner 同步，之后用 `status` 核对 `selectedTaskIds` 和请求回执。若今天已被其他操作更新，过期安排会被拒绝，按最新状态重新确认。学习日每天 04:00 刷新。
- 对某门课运行 `node .dsh-study/group.mjs course <课程ID> acquire`。只在本轮命令的 `LP_STUDY_HOLDER` 环境变量里使用返回的 holder。仍从父目录用 `course <课程ID> next 5` 取题、用 `course <课程ID> answer <roundId> -` 提交 JSON 答案。用同样的前缀执行 `status`、`pick -`、`add -`、`end-round <roundId>`、`finish` 和 `release`。未答题可留给接手的 Agent。
- 分开持有不同课程的占用。同一门课有其他 Agent 持有时，先读材料或处理另一门课程。向用户逐题完整复述真实作答的题干，给出答案、误解分析、记忆提示和来源；讲解、跳题和阅读不计作答。用 `course <课程ID> release` 交接。
- 作答和熟练度由每门课自己的工具一次记录，Life Planner 会同步到原课程。当天选中的课程都达标后，分组显示完成。
- 用户为父工作区授权学习工具后，从父目录运行 `node .dsh-study/group.mjs tools` 查看清单，使用 `call <工具名> -` 提交 JSON。课程操作传 `taskId`。收到 `pending` 时用 `result <请求ID>` 查询。由 Life Planner 处理目标修改、课程摘要、资料导入、周时间表和其他全局学习操作。
- 用户为父工作区单独开启「授权规划工具」后，可从同一清单调用 `planner_calendar` 查看 本机规划日历，并按用户确认的范围编辑普通任务和规划书。
- 用户也可单独授权习惯摘要。用 `node .dsh-study/group.mjs habits` 查看。学习工具已授权且有实测前台记录时，用 `study_report_activity` 上报。传实际学习课程的 `taskId` 和过去 24 小时内的 `spans`（`from`、`to` 均为毫秒时间戳），每段最多 2 小时。同一时段只归一门课程，查看每段结果和入库秒数。
- 用户可在「学习 → 习惯 → 画像使用权限」为分组单独授权。用 `node .dsh-study/group.mjs call study_profile_read` 读取授权的画像摘要，或用 `node .dsh-study/group.mjs call study_profile_update -` 提交一条待用户审核的建议。提交 `kind`（`longTerm` 或 `recent`）、`topic`、`summary`、`observedOn`（本地日期 `YYYY-MM-DD`）、`basis`（自述 `self` 或学习观察 `observed`）与简短 `evidence`。只提交有新依据的更新，避免复制完整对话或无关个人信息。近期状态跨日保留，参考原观察日期。读取与提交分别授权。
- 授权后可用 `node .dsh-study/group.mjs course <课程ID> run <课程目录内的脚本.mjs>` 在本地运行资料处理程序，先获取该课程的占用。
