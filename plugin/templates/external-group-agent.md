<!-- BEGIN DSH LEARNING PRESET -->
## 外部 Agent 在 Life Planner 任务分组工作区的用法

这个父目录沿用 Life Planner 的学习分组、课程目录和进度。使用支持 SQLite 的 Node（22.16+ 或 23.8+）。如果终端没有合适的 Node，读 `.dsh-study/group.json` 中的 `runtime.path`。若 `runtime.runAsNode` 为真，只为当次调用设置 `ELECTRON_RUN_AS_NODE=1`。

- 从分组目录运行 `node .dsh-study/group.mjs status`，核对当天已选课程、各科进度、目录和学习日。默认归分组管理的课程也用以下命令。先读适用的课程指令和 `learning/index.md`；需要备题、分读材料时，可以为不同课程分派子 Agent，并指定各自的草稿。
- 在用户确认今天的安排后，用 `node .dsh-study/group.mjs today -` 提交课程 ID 的 JSON 数组。回执 `queued` 表示等待 Life Planner 同步，之后用 `status` 核对 `selectedTaskIds` 和请求回执。若今天已被其他操作更新，过期安排会被拒绝，按最新状态重新确认。学习日每天 04:00 刷新。
- 对某门课运行 `node .dsh-study/group.mjs course <课程ID> acquire`。只在本轮命令的 `LP_STUDY_HOLDER` 环境变量里使用返回的 holder。仍从父目录用 `course <课程ID> next 5` 取题、用 `course <课程ID> answer <roundId> -` 提交 JSON 答案。用同样的前缀执行 `status`、`pick -`、`add -`、`end-round <roundId>`、`finish` 和 `release`。未答题可留给接手的 Agent。
- 分开持有不同课程的占用。同一门课有其他 Agent 持有时，先读材料或处理另一门课程。向用户逐题完整复述真实作答的题干，给出答案、误解分析、记忆提示和来源；讲解、跳题和阅读不计作答。用 `course <课程ID> release` 交接。
- 作答和熟练度由每门课自己的工具一次记录，Life Planner 会同步到原课程。当天选中的课程都达标后，分组显示完成。
- 用户为父工作区授权学习工具后，从父目录运行 `node .dsh-study/group.mjs tools` 查看清单，使用 `call <工具名> -` 提交 JSON。课程操作传 `taskId`。收到 `pending` 时用 `result <请求ID>` 查询。由 Life Planner 处理目标修改、课程摘要、资料导入、周时间表和其他全局学习操作。
- 用户为父工作区单独开启「授权规划工具」后，可从同一清单调用 `planner_calendar` 查看本机规划日历，并按用户确认的范围编辑普通任务和规划书。
- 用户也可单独授权习惯摘要。用 `node .dsh-study/group.mjs habits` 查看。学习工具已授权且有实测前台记录时，用 `study_report_activity` 上报。传实际学习课程的 `taskId` 和过去 24 小时内的 `spans`（`from`、`to` 均为毫秒时间戳），每段最多 2 小时。同一时段只归一门课程，查看每段结果和入库秒数。
- 用户可在「学习 → 习惯 → 画像使用权限」为分组单独授权。用 `node .dsh-study/group.mjs call study_profile_read` 读取授权的画像摘要，或用 `node .dsh-study/group.mjs call study_profile_update -` 提交一条待用户审核的建议。提交 `kind`（`longTerm` 或 `recent`）、`topic`、`summary`、`observedOn`（本地日期 `YYYY-MM-DD`）、`basis`（自述 `self` 或学习观察 `observed`）与简短 `evidence`。只提交有新依据的更新，避免复制完整对话或无关个人信息。近期状态跨日保留，参考原观察日期。读取与提交分别授权。
- 授权后可用 `node .dsh-study/group.mjs course <课程ID> run <课程目录内的脚本.mjs>` 在本地运行资料处理程序，先获取该课程的占用。

### 查看学习预设

用户想查看或核对学习预设时，在已授权学习工具的分组根目录运行 `node .dsh-study/group.mjs call study_agents_md` 获取分组样例。要取单课样例，在命令末尾加 `-`，从标准输入传入 `{"kind":"course"}`，无需再为子课程授权。读取 `data.content`，按需保留 `data.revision` 用于下次比对。保留个人说明和 DSH STUDY GROUP 段，未经确认不要改写文件。

### 管理分组课程

使用父目录的「授权学习工具」。先跑 `node .dsh-study/group.mjs tools` 核对可用接口。以下操作用 `node .dsh-study/group.mjs call <工具名> -`，从标准输入传 JSON。分组由当前目录确定，不传 groupId，也不直接改插件数据库或分组配置。

1. 先看 `status` 中已有成员，再调用 `study_group_candidates`，传 `{}`。它只列出本分组一级子目录里尚未加入的独立任务。找到了就用 `study_group_add_course`，传 `{"taskId":"原任务ID"}`。若有单独的外部关联，先确认交回分组管理，再加上完整的 `confirmTitle`。目录在分组外的任务请用户从学习规划加入。
2. 确认没有已有任务后，用 `study_group_create_course` 新建。例如 `{"title":"课程示例","template":"list","dailyNew":5,"dailyReview":10,"grading":"inherit"}`。默认用课程名创建目录。要使用已有的空白课程目录，显式传一级目录名 `folderName`。未来安排传 `future:true`，可附 `startAt`。检查返回的任务 ID，再用 `status` 核对。新建和加入不会自动选入今天。
3. 用户要求移出分组时，用 `study_group_remove_course` 传 `taskId` 和完整当前名称 `confirmTitle`。独立任务、文件和进度保留。只有用户明确确认删除任务及其插件进度时，才用 `study_group_delete_course` 并另传 `confirmDelete:true`。这会保留课程文件。仅说“从分组删除”时先确认意图。
4. 遇到占用请等待交接，保留未结束的题组。收到 `pending` 时用原请求 ID 查询结果，避免重复新建。权限不足时检查父工作区授权，单门课程的授权不能管理分组。

### 提示和作答交接

以下 action 通过课程的 `answer <roundId> -` 传入 JSON 数组，每项带 itemId 和 answerId，查看 results。示例 `[{"itemId":"q1","answerId":"原编号","action":"hint","hintLevel":1,"hint":"注意题中的边界条件"}]`。分组课程沿用父目录命令和 holder。老工具没有 answerId 时请先在外部工作区更新学习预设。

学习日按本机凌晨 04:00 划分，启动时说明刷新时间、课程判题策略和每日目标只计独立完全答对（每题每天一次）。取题返回 confirmGrading=true 时先询问用户是否沿用策略，确认后用 action=confirm；临时调整用 temporaryGrading（lenient/neutral/strict），同一轮按题分别确认，不改变课程默认值。rules 依次是 L1/L2/L3/L4/部分正确，+ 判对、0 不调整、- 判错，重叠取更严格者。

先保存每题原 itemId、answerId。给任何提示前用 action=hint 提交 hintLevel 与 hint 原文（L1 方向、L2 关键步骤、L3 部分答案、L4 完整解法），包括主动给出的提示。提示本身不结算。交接仅展示完整题干和选项，不透露原提示、答案或解析。按用户要求才用 previousHint。切换 Agent、结束题组或重开会话都不能清除当天提示。canRestart=true 时可让用户选择继续或 action=restart 重新独立作答，后者改用返回的新 answerId。

收到真实作答才用 action=submit 和 response（仅填本题作答，不附聊天记录）取得批改参考。首次提交锁定学习日和判题策略，跨过凌晨 04:00 后仍按原提交结算。若 hasResponse=true，直接用 action=resumeSubmission 接续批改，不再确认策略或重复提交。只对已提交的题调用 action=grade，按实际情况给 verdict，重试沿用原编号。分别说明答题表现、提示影响和 credited，有提示、部分答对、答错均不计每日目标。不展示熟练度数值。
<!-- END DSH LEARNING PRESET -->
