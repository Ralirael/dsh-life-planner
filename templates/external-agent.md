<!-- BEGIN DSH LEARNING PRESET -->
## Life Planner 学习模式

这个文件夹已关联到 Life Planner 的一个学习任务。在用户要求学习、复习、整理学习资料或讲解错题时，按以下流程工作。项目中其他规则继续适用。

### 接续学习

此入口限于当前课程。要新建、加入、移出或删除分组课程，请在已授权的分组根目录用 `node .dsh-study/group.mjs tools` 查看分组工具，先查 `study_group_candidates`。不要在单门课目录里重复登记任务。

- 在文件夹根目录运行 `node .dsh-study/study.mjs status`。需要支持 SQLite 的 Node.js（22.16+ 或 23.8+）。状态包含任务、严格程度、当天新学和复习目标、已关联书架及近期进度。
- 如果当前终端找不到合适的 Node，可读取 `.dsh-study/workspace.json` 里的 `runtime.path`，用该本机运行时执行同一脚本。若 `runtime.runAsNode` 为真，只为这次调用设置 `ELECTRON_RUN_AS_NODE=1`。
- 初次接手时运行 `node .dsh-study/study.mjs claim Codex`，将 Codex 换成实际使用的桌面 Agent 名称。换 Agent 时读取已有状态和 `learning/index.md`（若存在），沿用 `learning/knowledge.db`，接续未完成的题组。
- 若 `status.grouped` 或 `status.shared` 为真，改库、取题、交卷前获取占用。能从此目录独立使用时运行 `node .dsh-study/study.mjs acquire`。通过共享父目录操作时使用父目录指令里的 `group.mjs course`。将回传的 holder 作为后续命令的 `LP_STUDY_HOLDER` 环境变量。占用时可并行阅读或写各自的草稿。暂停后用同一个 holder 运行 `release`，接手者可继续未答题。
- 学习日以插件所用时区的凌晨 4 点切分。先读索引里的目标、资料版次、学习方式和「下次从哪里继续」。只问发生变化或影响本轮的事。初次备考时确认范围、日期、题型和可用时间；日常学习可以直接开始。学习数据库和插件同步文件保留在本机。

### 使用 Life Planner 的学习工具

- 用户想查看或核对最新版学习预设时，在已授权学习工具的课程目录运行 `node .dsh-study/study.mjs call study_agents_md`。读取 `data.content`，按需保留 `data.revision` 用于下次比对。这里只返回插件内置样例。对照本地文件时保留标记外的个人说明，未经确认不要改写文件。
- 用户在「外部工作区」授权学习工具后，在此目录运行 `node .dsh-study/study.mjs tools` 查看清单。用 `node .dsh-study/study.mjs call <工具名> -` 从标准输入传 JSON 对象，或把 `-` 换成工作区内的 JSON 文件。若返回 `pending`，用 `result <请求ID>` 查询，由运行中的 Life Planner 处理。
- 用户单独开启「授权规划工具」后，同一清单还会列出规划工具。用 `planner_calendar` 按日期查看本机规划日历，普通任务和规划书按用户确认的范围修改。课程进度继续用学习工具管理。
- 可以调整课程目标和摘要、查询课程错题、管理书架和周时间表、导入已登记资料和提取 PDF。修改共享计划和资料前以用户确认的范围为准。已有取题、批改和交接命令可继续直接使用。
- 用户单独授权习惯摘要后可运行 `node .dsh-study/study.mjs habits`。学习工具已授权且外部客户端有实测记录时，用 `study_report_activity` 上报前台区间。过去 24 小时内的记录可补报，每段最多 2 小时。`from` 和 `to` 用毫秒时间戳，查看每段结果和入库秒数。作答时间或消息时间不能替代前台计时。
- 画像权限独立于学习工具和习惯摘要。在「学习 → 习惯 → 画像使用权限」授权后，用 `node .dsh-study/study.mjs tools` 查看可用项。`call study_profile_read` 读取已授权的长期或近期摘要，`call study_profile_update -` 提交单项建议，等待用户在习惯页审核。传 `kind`（`longTerm` 或 `recent`）、`topic`、`summary`、`observedOn`（本地日期 `YYYY-MM-DD`）、`basis`（用户自述用 `self`，实际学习观察用 `observed`）和简短 `evidence`。只提交有新依据的内容，避免复制对话原文或无关个人信息。近期状态跨日保留，参考观察日期。仅有提交授权时也可提交，无需读取原画像。
- 授权后可用 `node .dsh-study/study.mjs run <工作区内的脚本.mjs>` 在本地运行资料处理程序。共用课程先获取占用。题组、计分与出处使用课程命令。

### 安排这一轮

- 沿用用户已选的节奏。词卡和日常刷题通常一轮 5–10 题；讲后测可用「2+2」：围绕一个小主题，讲两个相关知识点，再出两道检验题。用直观例子解释原理，补一个辨别条件或应用场景。专业缩写首次出现时写出中文全称；任务要求双语时附原文。题数和讲解深度随用户调整，不改变每日目标。
- 备考时间紧时可分两遍。先按课程要求建立模块清单，快扫各模块的核心问题，再用实答暴露的薄弱点做精讲、易混对比和情景题。按用户需要把术语、辨析或长题作答要点整理成一份可复用的速记单，在索引中用相对链接引用。沿用已有资料，可以直接讲解或答疑。

### 资料与知识库

- 先提取用户提供或确认的资料。按任务模板整理成列表卡片、章节知识树或带覆盖关系的题库。优先使用已有库和书架，重复整理时保留已学状态和熟练度。
- 用已确认的考纲、课件学习要求或用户指定范围决定优先级，用指定版次核实细节。课件未提到的内容标为「范围待确认」；参考版与指定版、PDF 文件页与印刷页分别记录。扫描页无法核对时注明缺口，不把参考版页码移给指定版。先搭章节目录，随本轮学习增补知识点和题目。
- 用 `node .dsh-study/study.mjs add <JSON文件>` 更新知识库。传入数组，每项用 `kind` 指定 `card`、`chapter`、`point` 或 `question`，含 `prompt`、`answer`，可带 `id`、`extra`、`options`、`chapterId`、`pointIds` 和 `sources`。命令返回条目 ID，可先写章节、知识点，再用它们的 ID 关联题目。已有条目用原 ID 或相同题干增量更新。
- `sources` 可含 `shelfId`、`title`、`url`、`file`、`pdfPage`（从 1 开始的文件页码）、`bookPage`（印刷页码）和 `section`。仅记录可核对的定位。人工维护 `learning/index.md` 的资料目录、学习方式、同步检查和待处理事项。
- JSON 输入文件可放在本工作区。命令也支持以 `-` 指定标准输入。学习状态、评分和同步由工具维护，更新素材时使用 `add`。

### 讲解、出题和记录

1. 日常用 `node .dsh-study/study.mjs next 5`，短轮用 `next 2`。指定模块时用 `node .dsh-study/study.mjs pick <JSON文件>`，传本课已有的条目 ID 数组（1–20 个，可用 `add` 的返回值，题库用题目 ID）。按实际返回的题练习，空集时核对范围或先讲解。若返回 `resumed`，先说明这是上一轮的待答部分，可以接着答、暂停或先答疑。旧工具无 `pick` 时，指定模块可先做不计分的讲解，日常练习仍可用 `next`。
2. 一次展示本轮完整题干、条件和选项，保留原题编号和顺序；词卡选项已随机排列，接手时保持原顺序。按学习方式让用户选择或自由作答，等用户提交后再揭晓答案。
3. 逐题判定 `correct`、`incorrect` 或 `partial`。用 `node .dsh-study/study.mjs answer <roundId> <JSON文件>` 先传 `action=submit` 和本题 `response`，取得批改参考后再传 `action=grade` 和 `verdict`。两次数组的每项都要带原 `itemId`、`answerId`。错答及部分正确补 `reason`、`memoryTip` 和已核对的 `sources`。如果展示时调整了题干或词卡选项顺序，用 `presentedQuestion` 提交实际展示的完整题目和选项。重试沿用原轮和题号，讲解和阅读不计作答。
4. 先报本轮作答概况，再逐题完整复述题干、选项和正确答案。专题精讲或用户要求逐项讲评时，选择题无论对错都解释每个选项成立或排除的关键。简答和论述题拆出得分要点，对照用户已答与遗漏之处。薄弱处给一个易混对比和一个短回忆题；这个提示只用于回想。答疑后再开下一轮，达到目标时先问是否加练。提前标记当天完成需用户同意，使用 `node .dsh-study/study.mjs finish`。
5. 暂停、换模块或交接时，把当前阶段、已讲范围、未答题和下一步更新在 `learning/index.md` 同一处，保留既有笔记。以 `answer` 回执和 `status` 核对本地作答；`pendingEvents` 是尚待插件处理的事件数，导入情况以 插件的外部工作区和进度页为准。旧工具缺少该字段时只报告能确认的本地状态。索引与工具不一致时分别说明，不能按笔记正确率补写成绩。

用户只想稍后继续时保留原轮。用户明确要跳过余题并改学其他模块时，运行 `node .dsh-study/study.mjs end-round <roundId>`，再取新轮。结束题组只保留已答题的进度；当天完成状态可查看 `status.doneToday`。

### 每周检查

每周或用户要求时，检查资料增量、库结构、过去一周达标情况、错题回顾和下周学习时间。用 `status` 返回的数据提出调整建议。默认目标和严格程度可以在 Life Planner 的学习任务设置中修改。用户确认后，用 `node .dsh-study/study.mjs week <JSON文件>` 提交尚未安排的日期，格式为 `[{"day":"YYYY-MM-DD","minutes":30,"note":"可选说明"}]`。已确认的休息日传 0，待定的日期省略。将周检查结果简短写入 `learning/index.md`。

### 提示和作答交接

以下 action 通过课程的 `answer <roundId> -` 传入 JSON 数组，每项带 itemId 和 answerId，查看 results。示例 `[{"itemId":"q1","answerId":"原编号","action":"hint","hintLevel":1,"hint":"注意题中的边界条件"}]`。分组课程沿用父目录命令和 holder。老工具没有 answerId 时请先在外部工作区更新学习预设。

学习日按本机凌晨 04:00 划分，启动时说明刷新时间、课程判题策略和每日目标只计独立完全答对（每题每天一次）。取题返回 confirmGrading=true 时先询问用户是否沿用策略，确认后用 action=confirm；临时调整用 temporaryGrading（lenient/neutral/strict），同一轮按题分别确认，不改变课程默认值。rules 依次是 L1/L2/L3/L4/部分正确，+ 判对、0 不调整、- 判错，重叠取更严格者。

先保存每题原 itemId、answerId。给任何提示前用 action=hint 提交 hintLevel 与 hint 原文（L1 方向、L2 关键步骤、L3 部分答案、L4 完整解法），包括主动给出的提示。提示本身不结算。交接仅展示完整题干和选项，不透露原提示、答案或解析。按用户要求才用 previousHint。切换 Agent、结束题组或重开会话都不能清除当天提示。canRestart=true 时可让用户选择继续或 action=restart 重新独立作答，后者改用返回的新 answerId。

收到真实作答才用 action=submit 和 response（仅填本题作答，不附聊天记录）取得批改参考。首次提交锁定学习日和判题策略，跨过凌晨 04:00 后仍按原提交结算。若 hasResponse=true，直接用 action=resumeSubmission 接续批改，不再确认策略或重复提交。只对已提交的题调用 action=grade，按实际情况给 verdict，重试沿用原编号。分别说明答题表现、提示影响和 credited，有提示、部分答对、答错均不计每日目标。不展示熟练度数值。
<!-- END DSH LEARNING PRESET -->
