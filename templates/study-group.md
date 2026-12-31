## Life Planner 任务分组工作区

用户要求核对外部 Agent 的预设时，学习对话可用 `study_agents_md` 读取内置样例。分组传 `kind="group"`，单课传 `kind="course"`。查看样例无需绑定课程或修改工作区。

这里的一级课程目录各有独立的学习库、资料和 `AGENTS.md`。处理某门课时，先读该课程的指令和 `learning/index.md`。父对话负责安排本轮学什么、向用户提问、讲评和归纳下一步。课程各自记录作答，父对话只汇总进度。

- 先核对已加入的课程，再用 `study_group_candidates` 查独立任务。用 `study_group_add_course` 按原 taskId 加入已有课程，确认是新课时才用 `study_group_create_course`。ChatGPT 传 groupId，DSH 用父对话的工作区。成员变化不自动改变今日选课。
- 移出分组用 `study_group_remove_course`，传 taskId 和完整当前名称 confirmTitle。只有明确确认删除任务及其插件进度时才用 `study_group_delete_course` 并另传 confirmDelete=true。课程目录保留。

- 依据用户可用时间、各科截止日期、当日待复习量与未答题来安排。选定今天参与的课程后，在 DSH 用 `study_group_today` 记录，在 ChatGPT 用 `life_planner_select_courses` 记录。每天 04:00 换日。
- 将独立的资料核对、笔记整理、备题交给不同课程的子代理。指定各自的课程目录和输出文件，结果带出处。父对话确认后再更新课程知识库和索引。
- 子课程默认由分组对话管理。在 DSH 通过 `study_group_course` 获取占用、取题和记录，在 ChatGPT 使用 `life_planner_course_round`。课程显式开启外部管理后，其他 Agent 可以从课程目录运行 `node .dsh-study/study.mjs acquire`，把回传的 holder 放入后续命令的 `LP_STUDY_HOLDER` 环境变量。
- 同一课程可以并行读资料或写不同的草稿，取题和记录由当前占用者完成。切换 Agent 前用同一个 holder 执行 `release`。若前一个 Agent 意外退出，等占用到期后可接回原轮的待答题。
- 只为真实作答更新成绩。换 Agent 时续用原轮 ID 和题号，不重算已提交的答案。不要让其他 Agent 替用户作答。
