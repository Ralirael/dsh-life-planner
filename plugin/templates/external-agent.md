## DSH 学习模式

这个文件夹已关联到 DSH 的一个学习任务。在用户要求学习、复习、整理学习资料或讲解错题时，按以下流程工作。项目中其他规则继续适用。

### 接续学习

- 在文件夹根目录运行 `node .dsh-study/study.mjs status`。需要支持 SQLite 的 Node.js（22.16+ 或 23.8+）。状态包含任务、严格程度、当天新学和复习目标、已关联书架及近期进度。
- 如果当前终端找不到合适的 Node，可读取 `.dsh-study/workspace.json` 里的 `runtime.path`，用该 DSH 运行时执行同一脚本。若 `runtime.runAsNode` 为真，只为这次调用设置 `ELECTRON_RUN_AS_NODE=1`。
- 初次接手时运行 `node .dsh-study/study.mjs claim Codex`，将 Codex 换成实际使用的桌面 Agent 名称。换 Agent 时读取已有状态和 `learning/index.md`（若存在），沿用 `learning/knowledge.db`，接续未完成的题组。
- 学习日以插件所用时区的凌晨 4 点切分。先确认用户想学的范围，参考当日两个目标安排学习。学习数据库和插件同步文件属于本机工作区数据，保持在本地。

### 资料与知识库

- 先提取用户提供或确认的资料。按任务模板整理成列表卡片、章节知识树或带覆盖关系的题库。优先使用已有库和书架，重复整理时保留已学状态和熟练度。
- 用 `node .dsh-study/study.mjs add <JSON文件>` 更新知识库。传入数组，每项用 `kind` 指定 `card`、`chapter`、`point` 或 `question`，含 `prompt`、`answer`，可带 `id`、`extra`、`options`、`chapterId`、`pointIds` 和 `sources`。命令返回条目 ID，可先写章节、知识点，再用它们的 ID 关联题目。已有条目用原 ID 或相同题干增量更新。
- `sources` 可含 `shelfId`、`title`、`url`、`file`、`pdfPage`（从 1 开始的文件页码）、`bookPage`（印刷页码）和 `section`。仅记录可核对的定位。人工维护 `learning/index.md` 的资料目录、学习方式、同步检查和待处理事项。
- JSON 输入文件可放在本工作区。命令也支持以 `-` 指定标准输入。学习状态、评分和同步由工具维护，更新素材时使用 `add`。

### 讲解、出题和记录

1. 先说明直觉、术语和例子，再用 `node .dsh-study/study.mjs next 5` 取题。题不足时采用实际题量。一轮通常 5–10 题，一次给齐，完整呈现题干、条件和选项，选择题把选项打乱，答题前保留答案。
2. 用户交卷后逐题判定 `correct`、`incorrect` 或 `partial`。将实答题写为 JSON 数组，元素有 `itemId` 和 `verdict`。对答错和部分正确的题补 `reason`、`memoryTip`，需要时补已核对的 `sources`。运行 `node .dsh-study/study.mjs answer <roundId> <JSON文件>`。待答题可稍后用 `next` 继续；重复提交只记一次。工具依任务规则处理部分正确、熟练度和零分冷却。
3. 回复先给答题概况，再逐题复述完整题目和正确答案。解释错误原因、正确思路和容易混淆之处，给一句用户可主动回想的提示。保持完整题目，使用已核对的页码或链接。学习者可以先请求讲解，再决定是否答题。
4. 批改成功后，本地进度已记录。DSH 打开后会补录进现有的进度与错题页面。用户明确同意提前结束当天目标时才调用 `node .dsh-study/study.mjs finish`。单纯讲解现有错题时保留原熟练度。

### 每周检查

每周或用户要求时，检查资料增量、库结构、过去一周达标情况、错题回顾和下周学习时间。用 `status` 返回的数据提出调整建议；默认目标和严格程度可以在 DSH 的学习任务设置中修改。用户确认周学习时间后，用 `node .dsh-study/study.mjs week <JSON文件>` 提交尚未安排的日期。格式为 `[{"day":"YYYY-MM-DD","minutes":30,"note":"可选说明"}]`。将周检查结果简短写入 `learning/index.md`。
