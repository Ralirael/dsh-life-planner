// Entry: the DSH module loader contract plus the shared factory scope.
// Build with: node build-client.mjs   (writes ../client.js)
window.__ModuleLoader__.load({
  id: '@local/dsh-life-planner',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const NS = 'life-planner';

// ---- i18n.js ----
// i18n.js — dictionaries for both locales; edit only the strings here.
const DICTS = {
  zh: {
    gradeHintLevel: '作答时提示等级',
    profileTitle: '学习画像',
    profileLong: '长期画像',
    profileRecent: '近期画像',
    profileAdd: '添加记录',
    profileClear: '清除画像',
    profileEmpty: '暂无记录',
    profileSourceUser: '用户',
    profileSourceDsh: 'DSH 学习模式',
    profileSourceChatGPT: 'ChatGPT 学习模式',
    profileSourceExternal: '外部 Agent',
    profileSelf: '用户自述',
    profileObserved: '学习观察',
    profileObservationDate: '观察日期',
    profileUpdated: '更新于',
    profileEvidence: '依据',
    profilePending: '待确认的画像建议',
    profileReview: '核对建议',
    profileAccess: '画像使用权限',
    profileAccessHint: '画像保存在本机。获得授权后，今日建议可以使用相应摘要。外部 Agent 的读取权限和提交权限分别管理，提交的建议由你确认后生效。',
    profileAdvice: '今日建议可读取摘要',
    profileDsh: 'DSH 学习模式可读取与维护',
    profileChatGPT: 'ChatGPT 学习模式可读取与维护',
    profileRead: '读取摘要',
    profileSubmit: '提交更新',
    profileAdviceRefresh: '刷新今日建议',
    profileAdviceRefreshed: '今日建议已刷新。',
    profileAdviceRefreshing: '正在刷新建议…',
    profileAdviceLocal: '本地建议已更新，当前未连接 DeepSeek。',
    profileAdviceUnchanged: '当前未连接 DeepSeek，已保留原建议。',
    profileAdviceFailed: 'DeepSeek 未能生成新建议，仍可查看当前建议。',
    profileAdviceCancelled: '本次刷新已结束，仍可查看当前建议。',
    profileAdviceError: '未能读取刷新结果，请稍后查看今日建议。',
    profileExisting: '当前记录',
    profileProposed: '原建议',
    profileTopic: '主题',
    profileText: '画像内容',
    profileBasis: '信息类型',
    profileReject: '拒绝',
    profileAccept: '接受修改',
    profileDeleteConfirm: '删除「{name}」及同主题的待确认建议？',
    profileClearConfirm: '清除这一类画像的所有记录和待确认建议？',
    profileStale: '画像已更新。请关闭此窗口，重新打开并核对最新内容。',
    profileUnconfirmed: '待确认',
    studyStatusManaged: '完成状态由学习进度管理',
    studyDoubleClick: '双击打开设置',
    studyNoSubjectLink: '未关联科目',
    boardDragHint: "拖动卡片排序或换列 · Alt + 方向键也可移动",
    boardDragAction: '拖动卡片排序或换列',
    boardArrowKeys: '方向键',
    boardEmpty: '暂无任务',
    boardNoMatches: '无符合条件的任务',
    boardDropHere: '松开移动到此列',
    newTask: '新建任务',
    editTaskDialog: '编辑任务',
    dialogHasDetails: '已填写',
    taskNotesAndTags: '备注与标签',
    skinManage: '管理皮肤',
    studyTaskLinks: '关联科目与资料',
    shelfExtraDetails: '标签与备注',
    studyNoActive: "暂无进行中的学习任务",
    studyDropFuture: "将学习任务拖到这里，安排稍后开始",
    studyStartOptional: "开始时间（选填）",
    studyStartHint: "到点自动开始并发送系统通知。留空时，可之后手动开始。",
    studySetStart: "设置开始时间",
    studyStartNow: "现在开始",
    studySchedule: "安排稍后",
    studyUnscheduledStart: "未设开始时间",
    studyMoveUp: "科目上移",
    studyMoveDown: "科目下移",
    studyExistingPlans: "之前生成的计划",
    studyGrading: "判题严格程度",
    studyGrading_strict: "严格",
    studyGrading_neutral: "中等",
    studyGrading_lenient: "宽松",
    studyGrading_inherit: "跟随全局设置",
    studyGrading_custom: "自定义",
    gradeSection: "学习判题与熟练度",
    gradePrompt: "学习时确认判题策略",
    gradeAsk_first: "首次使用该策略时",
    gradeAsk_always: "每轮取题时",
    gradeAsk_never: "无需询问",
    gradeGoal: "每天凌晨 04:00 刷新。仅独立完全答对计入目标，同题每天计一次。切换会话或 Agent 会保留提示记录，跨日后可重新独立尝试。",
    gradeExplain: "独立答对判对，答错判错。提示后答对按以下规则结算熟练度，同时部分答对时取更严格的结果。",
    gradeRules: "熟练度判定规则",
    hintOne: "L1 方向提示",
    hintTwo: "L2 关键步骤",
    hintThree: "L3 部分答案",
    hintFour: "L4 已看完整答案",
    gradePartial: "部分答对",
    gradeRight: "判对",
    gradeHold: "不调整",
    gradeWrong: "判错",
    gradePractice: "练习",
    gradeIndependent: "独立答对",
    gradeHinted: "提示后答对",
    gradeDepend: "提示使用率",
    gradeRecovered: "跨日独立答对（曾用提示）",
    gradeQuality: "作答表现 · 近 14 个学习日",
    gradeCourses: "按课程查看",
    notifyStudy: "学习任务开始",
    habitSessions: "按学习来源统计",
    habitTimingScope: '前台学习连续 5 分钟无操作时暂停计时。外部学习按实测上报。各来源保留明细，汇总时重叠时段只计一次。',
    habitHourly: "常用学习时段",
    habitCompletion: "近 14 天完成情况",
    habitStudyDone: "学习目标达成日数",
    habitTaskDone: "完成规划任务",
    habitOnTime: "到期前完成",
    habitNoTime: "进入学习模式对话并保持窗口活动后，会记录使用时长。",
    tipPending: "今日建议正在准备",
    tipLocal: "本地综合建议",
    tipAutoGenerate: '自动生成今日建议',
    tipDeepSeek: "DeepSeek 今日建议",
    tipChatGPT: "ChatGPT 今日建议",
    localPlannerSync: "本机插件同步",
    tabConversationPermissions: "对话权限",
    conversationPermissionsHint: "权限默认关闭，修改只对所选对话生效。列表只显示已登记或用过插件的对话。",
    conversationPermissionsEmpty: "还没有已登记的对话。在会话侧面板打开「对话权限」，或请 ChatGPT 登记当前对话。",
    conversationEntry: "对话 {code}",
    conversationName: "对话备注名",
    "conversationScope_planning-read": "读取规划",
    "conversationScope_planning-write": "编辑规划",
    conversationScope_study: "学习工具",
    "conversationScope_study-program": "运行本机学习脚本",
    conversationScope_profile: "学习画像",
    conversationScope_advice: "今日建议",
    "conversationScope_study-time": "修正学习时长",
    localPlannerConflict: "检测到两套已有数据，暂时保留各自的数据。",
    localPlannerShared: "已与另一端共用此电脑上的面板数据。",
    localPlannerSolo: "正在使用本机数据，可独立运行。",
    localPlannerBackground: "关闭应用后继续提醒",
    localPlannerLogin: "登录系统时启动提醒",
    localPlannerWorkerRunning: "后台程序正在运行",
    localPlannerWorkerWaiting: "等待后台程序启动",
    tipRegion: "所在地区",
    tipRegionAuto: "自动识别",
    tipRegionHint: "例如：上海或 Shanghai，留空自动识别",
    calendarTodayInfo: "今日日期、天气与生活建议",
    calendarTodayShort: "今日详情",
    calendarFullDate: "{y}年{m}月{d}日",
    calendarLunar: "农历",
    calendarTemperature: "最低 / 最高",
    calendarRain: "最高降水概率",
    calendarWind: "最大风速",
    calendarSun: "日出 / 日落",
    calendarRegionUnknown: "地区待设置",
    calendarLifeAdvice: "生活建议",
    calendarAdviceUpdated: "更新于",
    calendarRefreshing: "正在刷新日历信息…",
    calendarWeatherLoading: '正在获取天气…',
    calendarWeatherRetry: '稍后会自动重试天气。',
    calendarWeatherManual: '可在地区设置里手动刷新天气。',
    calendarAdvicePending: "刷新后会根据天气和规划给出建议。",
    calendarAdviceTask: "优先安排「{n}」，并留出一段不被打断的时间。",
    calendarAdviceOverdue: "有 {n} 项任务已过期。先决定哪些今天处理，哪些需要重新排期。",
    calendarAdviceBlocked: "检查今天的任务有没有要先完成的事项，并为后续任务留出时间。",
    calendarAdviceNoTasks: "今天没有待开始或到期的任务，可以留一段时间处理长期事项或休息。",
    weatherClear: "晴",
    weatherPartly: "晴间多云",
    weatherCloud: "阴",
    weatherFog: "雾",
    weatherStorm: "雷阵雨",
    weatherSnow: "雪",
    weatherRain: "有雨",
    weatherUnavailable: "暂无天气预报",
    calendarAdvice_storm: "雷雨时段尽量安排室内事项，外出前看一下临近预报。",
    calendarAdvice_snow: "如需出门，为步行和通勤留出余量。",
    calendarAdvice_rain: "外出时带伞，给路上的安排多留些时间。",
    calendarAdvice_heat: "需要外出的话，尽量安排在较凉爽的时段并带水。",
    calendarAdvice_cold: "早晚外出多带一层衣物，给通勤留出时间。",
    calendarAdvice_wind: "风较大，外出前确认交通和户外安排。",
    calendarAdvice_fair: "可以把短散步安排在工作或学习间隙。",
    settingsLocation: "地区与日历",
    settingsCurrentRegion: "当前使用",
    calendarRefreshMode: "日历刷新方式",
    calendarRefreshAuto: "自动 · 每天中午 12 点",
    calendarRefreshManual: "仅手动刷新",
    calendarLockRegion: "锁定地区",
    calendarLockHint: "保留已识别的地区，刷新时继续更新该地天气。手动填写可更改地区。",
    calendarRefreshHint: "可随时手动更新日历天气与生活建议。",
    calendarRefreshOnSave: "先保存此处改动。更改地区会立即刷新日历和学习建议。",
    calendarRefreshNow: "立即刷新",
    settingsStudyAdviceHint: '开启后每天凌晨 4 点自动生成，更改地区时也会更新。你可以在今日学习中随时手动刷新。',
    settingsNotifyWindows: "提醒时段与频率",
    settingsNotifyLead: "提前提醒",
    notifyPermission_granted: "已允许",
    notifyPermission_denied: "已拒绝",
    notifyPermission_default: "待授权",
    notifyPermission_unsupported: "当前环境不支持",
    navLabel: '规划',
    loading: '正在加载…',
    tabCalendar: '日历',
    tabTree: '工作树',
    tabPlan: '规划书',
    tabArchive: '已归档的任务',
    tabBoard: '看板',
    colTodo: '待办',
    colDoing: '进行中',
    colBlocked: '被阻塞',
    colDone: '已完成',
    emptyArchive: '还没有归档的任务。',
    restore: '恢复到原计划',
    archivedAt: '归档于',
    exportData: '导出 JSON',
    importData: '导入 JSON',
    exported: '已导出',
    imported: '导入完成，新增 {a} 个任务，更新 {u} 个任务，恢复 {r} 条学习与习惯记录',
    backupScopeHint: '备份包含规划、学习索引、错题、书架、习惯和皮肤。学习目录中的知识库与原始资料请另行备份。新格式导入会保留本机已有记录。',
    invalidWindows: '时段格式不对，应形如 10:00-13:00,19:00-02:00',
    typeLabel: '任务类型',
    typeNone: '未分类',
    tagsLabel: '标签',
    tagsEmpty: '还没有任何标签，先添加一个',
    tagsNewHint: '输入新标签后回车',
    tagsAdd: '添加',
    groupHierarchy: '按层级',
    groupTag: '按标签',
    groupType: '按类型',
    untagged: '未标签',
    untyped: '未分类',
    studyNav: '学习',
    studyTabToday: '今日学习',
    studyTipTitle: '今日建议',
    studyTabPlan: '学习规划',
    studyGroups: '任务分组',
    studyGroupCreate: '新建任务分组',
    studyGroupName: '分组名称',
    studyGroupWorkspace: '分组工作区',
    studyGroupAdd: '加入已有学习任务',
    studyGroupNewCourse: '新建分组课程',
    studyGroupNewFolderHint: '留空时在分组下创建课程目录',
    studyGroupNewCourseHint: '也可选用分组下已有的直接子目录。课程随分组管理，分组共享后可从分组工作区访问。',
    studyGroupChooseToday: '选择今天的课程',
    studyGroupUnplanned: '今天待安排',
    studyGroupDshOnly: '由分组管理',
    studyGroupSharedCourse: '随分组共享',
    studyGroupManagedCourse: '分组课程',
    studyGroupIndependentCourse: '已开启独立 Agent 入口',
    studyGroupCourseNoSync: '课程暂无同步记录',
    studyGroupExternalManagement: '另开独立 Agent 入口',
    studyGroupExternalManagementHint: '默认通过分组学习。只有需要从这门课的目录单独使用 Agent 时，才开启独立入口。',
    studyGroupReturnToParent: '交回分组管理',
    studyGroupReturnConfirm: '关闭这门课的独立 Agent 入口？课程、目录和进度会保留。已共享的分组仍可访问这门课。',
    studyGroupMigration: '确认后把课程复制到分组目录并切换到新位置。原目录保留为备份。请先暂停该课程的 Agent。',
    studyTabShelf: '书架',
    studyTabMistakes: '错题集',
    studyTabHabit: '习惯',
    studyTabExternal: '外部工作区',
    studyExternalLabel: '外部学习',
    studyExternalImport: '导入文件夹',
    studyExternalImportTask: '导入方式',
    studyExternalShare: '共享已有学习任务',
    studyExternalShared: '与外部 Agent 共用',
    studyExternalPickExisting: '选择已有任务',
    studyExternalShareTaskNote: '在原目录安装学习工具，沿用任务、进度和学习库。',
    studyExternalShareGroupNote: '从分组工作区访问各门课程，继续沿用原有进度。',
    studyGroupSection: '任务分组',
    studyExternalSync: '立即同步',
    studyExternalSamples: 'AGENTS.md 样例',
    studySampleCourse: '单门课程',
    studySampleGroup: '任务分组',
    studySampleCourseHint: '用于单门课的目录，包括分组下的课程目录。可复制下方整段，替换 AGENTS.md 中的 DSH LEARNING PRESET 段，含首尾标记。',
    studySampleGroupHint: '用于共享分组的根目录。只替换 AGENTS.md 中的 DSH LEARNING PRESET 段，含首尾标记。保留 DSH STUDY GROUP 段和各课程的独立说明。',
    studySampleUpdateHint: '个人说明请放在标记外。首次使用请导入或共享文件夹。已关联的工作区可点「更新学习预设」同时更新指令和脚本。',
    studySampleCopy: '复制样例',
    studySampleCommandHint: '已获学习工具授权的 Agent 可在对应目录运行下方命令，直接读取此样例。',
    studySampleCopyCommand: '复制命令',
    studySampleCommandCopied: '已复制 Agent 读取命令。',
    studySampleManualCommand: '已选中命令，按 Ctrl+C 或 ⌘C 复制。',
    studySampleCopied: '已复制完整预设段。',
    studySampleManualCopy: '已选中样例，按 Ctrl+C 或 ⌘C 复制。',
    studySampleDownload: '下载 .md',
    studySampleDownloadFailed: '当前窗口无法下载文件，请复制样例。',
    studySampleUnavailable: '暂时无法读取内置样例。请确认学习面板已启用，更新插件后请重启应用。',
    studyExternalRefreshPreset: '更新学习预设',
    studyExternalRefreshNotice: '更新文件夹中 Life Planner 管理的指令段和脚本。标记内的自定义文字会被下列内容替换，标记外的文字保留。',
    studyGroupRefreshNotice: '更新分组根目录的外部学习预设以及分组和课程脚本。保留分组基础说明和子课程的 AGENTS.md。请先把自定义文字移到预设标记外。',
    studyExternalEmpty: '暂无外部工作区。导入文件夹后，会在里面安装学习预设。',
    studyExternalPath: '文件夹路径',
    studyExternalChoose: '选择文件夹',
    studyExternalTask: '学习任务',
    studyExternalDefaultTitle: '留空使用文件夹名',
    studyExternalTemplate_list: '列表库',
    studyExternalTemplate_tree: '知识树',
    studyExternalTemplate_bank: '题库',
    studyExternalCopyNotice: '接管会把原任务的学习库和资料复制到新目录，沿用任务和历史记录。',
    studyExternalAppendNotice: '保留已有指令，并在相应文件里加入以下学习预设。',
    studyExternalConfirm: '确认导入',
    studyExternalBack: '返回修改',
    studyExternalOpen: '打开目录',
    studyExternalOpenFailed: '无法打开这个文件夹',
    studyExternalRelocate: '重新定位',
    studyExternalMissing: '目录已移动或无法访问',
    studyExternalDetach: '解除关联',
    studyExternalHabitsShare: '共享习惯摘要',
    studyExternalHabitsRevoke: '停止共享习惯',
    studyExternalHabitsShared: '已共享近 14 天习惯摘要',
    studyExternalHabitsConfirm: '允许此工作区的 Agent 读取近 14 天的学习时长和达标汇总？摘要会写入此工作区。内容没有会话名称或原文。',
    studyExternalToolsShare: '授权学习工具',
    studyExternalToolsRevoke: '撤销学习工具',
    studyExternalToolsShared: '已授权学习工具',
    studyExternalToolsConfirm: '允许此工作区的 Agent 使用 Life Planner 学习工具？课程操作限于已共享课程。此授权也允许访问和修改全局书架、科目及周时间表。习惯摘要另行授权。',
    studyExternalGroupToolsConfirm: '允许分组 Agent 管理本组课程？它可以新建课程、加入分组目录下的独立任务、移出课程，也可以在明确确认后删除任务及插件进度。课程文件保留。授权还包括全局书架、科目和周时间表，习惯摘要另行授权。',
    studyExternalPlanningShare: '授权规划工具',
    studyExternalPlanningRevoke: '撤销规划工具',
    studyExternalPlanningShared: '已授权规划工具',
    studyExternalPlanningConfirm: '允许此工作区的 Agent 查看本机规划日历，并编辑普通任务和规划书？学习工具与习惯摘要仍使用各自的授权。',
    studyExternalDetachConfirm: '解除这个文件夹的关联？学习任务、已同步进度和文件都会保留。',
    studyExternalWaiting: '等待首条记录',
    studyExternalAgentPending: '等待 Agent 接手',
    studyExternalNewTarget: '每日新学目标',
    studyExternalReviewTarget: '每日复习目标',
    habitStreak: '连续',
    habitDays: '天',
    habitAvg: '平均',
    habitRate: '有记录的达标率',
    habitEmpty: '还没有学习记录，打开学习页即可开始计时',
    habitSegments: '{n} 段',
    timePlanTitle: '本周学习时间规划',
    timePlanTotal: '合计',
    timePlanActual: '实际',
    timePlanAgentHint: '学习 Agent 可以根据学习记录调整本周时间规划。',
    timePlanLoading: '正在读取本周规划…',
    habitRecent: '最近学习记录',
    habitNoRecords: '近期暂无学习时长记录。',
    studySubjects: '科目',
    studyNoSubject: '还没有科目',
    studyExam: '考试',
    studyNoExam: '无考试',
    studySubjectEdit: '编辑科目',
    studySubjectTitle: '科目名称',
    studyExamDate: '考试日期',
    studyExamDateHint: 'YYYY-MM-DD，留空表示无考试',
    studyNote: '备注',
    studyGenerate: '生成计划',
    studyGenerateAsk: '将删除该学科现有的未完成计划与对应任务，然后重新生成，继续吗？',
    studyGenerated: '已生成',
    studyUnscheduled: '排不下',
    studyUpcoming: '未来安排',
    studyNoPlan: '还没有安排',
    studyMinuteUnit: ' 分钟',
    studySecondUnit: ' 秒',
    studyDone: '已完成',
    studyTodayPlan: '今日计划',
    studyTodayTasks: '今日学习任务',
    studyTodayCompleted: '{n}/{total} 已完成',
    studyNoTodayPlan: '今天还没有安排',
    studyFinish: '完成',
    studyMistakeReview: '错题复习',
    studyNoMistake: '暂时没有到期的错题',
    studyTaskList: '进行中的学习任务',
    studyNewLabel: '新学',
    studyReviewLabel: '复习',
    studyWeekPlan: '本周计划 {n} 分钟',
    studyNoTask: '还没有学习任务',
    studyEntries: '条',
    studyTaskTitle: '任务标题',
    studyTaskPath: '工作区绝对路径',
    studyNewTaskFolder: '工作区目录（可选）',
    studyNewTaskFolderHint: '留空会自动创建空目录',
    studyCreateNeedsRestart: 'DSH 的后台仍在使用旧版插件。请在系统托盘完全退出 DSH，再重新打开并新建任务。',
    studyTaskEditHint: '点击编辑标题、路径与书架',
    studyTaskDeleteConfirm: '确认删除这个学习任务？工作区里的资料文件不会被删除。',
    studyTaskEdit: '编辑学习任务',
    studyTaskNew: '新建学习任务',
    studyTaskTemplate: '数据模板',
    studyTaskShelf: '书架资料',
    studyTaskNoShelf: '书架为空，先去书架添加资料',
    studyTaskMissing: '工作区路径不存在',
    studyTaskDoneToday: '今日已完成',
    studyTaskOverdue: '逾期 {n} 天',
    shelfUrl: '网站',
    shelfFile: '文件',
    shelfDir: '目录',
    shelfAuto: '自动判断',
    shelfPathHint: '粘贴路径或网址',
    shelfTagsHint: '标签，逗号分隔',
    shelfEmpty: '书架是空的',
    shelfFiles: '个文件',
    shelfPending: '待抓取',
    shelfNotFetched: '未抓取',
    shelfTruncated: '已截断',
    shelfTruncatedHint: '目录超过 800 项，列表只保留前 800 项；拷贝到学习任务时仍会全量复制',
    shelfEditHint: '双击编辑名称、路径与标签',
    shelfEdit: '编辑书架条目',
    shelfName: '名称',
    shelfPath: '路径',
    shelfTags: '标签',
    shelfNote: '备注',
    shelfLocked: '已锁定：agent 不再自动修改名称与标签',
    shelfAutoHint: '保存后将锁定名称与标签，agent 不再自动改写',
    shelfUnlock: '恢复自动更新',
    shelfOpen: '打开',
    shelfMissing: '文件或目录不存在',
    shelfOpenFailed: '无法打开',
    shelfDeleteAsk: '删除这个书架条目？已挂到学习任务的材料关联也会一并移除。',
    mistakeQuestion: '题目',
    mistakeAnswer: '正确答案',
    mistakeReason: '错误原因',
    mistakeEmpty: '还没有错题',
    mistakeAllTasks: '全部学习任务',
    mistakeNoTask: '未关联学习任务',
    mistakeFrom: '开始日期',
    mistakeTo: '结束日期',
    mistakeEdit: '编辑错题',
    mistakePreview: '错题详情',
    mistakeMemoryTip: '记忆提示',
    mistakeMaterialSource: '资料来源',
    mistakePdfPage: 'PDF 第 {n} 页',
    mistakeBookPage: '印刷页 {n}',
    mistakeDblClick: '双击放大查看',
    mistakeDeleteAsk: '删除这道错题？删除后不可恢复。',
    close: '关闭',
    mistakeExplain: '快速讲解',
    mistakeCopied: '已复制「{name}」的讲解请求，可粘贴到学习对话中发送。',
    mistakeSource: '来源任务',
    edit: '编辑',
    clear: '清除',
    studyAddSubject: '新建科目',
    studyDue: '待复习',
    studyNoDue: '暂时没有需要复习的内容',
    masteryReadOnly: '掌握度由教学对话维护，不可手动修改',
    masteryLearning: '学习中',
    masteryReview: '需复习',
    filterNone: '不筛选',
    filterTag: '按标签',
    filterType: '按类型',
    filterPriority: '按优先级',
    filterDue: '按截止日期',
    filterValue: '选择筛选内容',
    filterClear: '清除筛选',
    toneLow: '低',
    toneMedium: '中',
    toneHigh: '高',
    toneHighest: '最高',
    dueOverdue: '已逾期',
    dueToday: '今天',
    dueSoon: '3 天内',
    dueNone: '无截止',
    dueBefore: '某日期之前',
    colorReset: '恢复自动',
    addPlaceholder: '加一件要做的事，回车保存',
    addButton: '添加',
    newItem: '新建',
    planPlaceholder: '写下长期计划和个人情况。',
    saveButton: '保存规划书',
    emptyDay: '这一天没有安排。',
    emptyTree: '还没有任务',
    emptyTreeHint: '新建任务后，可在其下添加子任务。',
    treeStatusFilters: '按任务状态筛选',
    search: '搜索标题',
    filter_all: '全部',
    filter_open: '未完成',
    filter_blocked: '被阻塞',
    filter_done: '已完成',
    expandAll: '展开全部',
    expandCalendar: '展开日历',
    collapseAll: '折叠全部',
    newChild: '在此项下新建',
    newChildPlaceholder: '输入标题，回车创建；Esc 取消',
    blockedBy: '被 {n} 项阻塞',
    rename: '重命名',
    delete: '删除',
    treeDeleteAsk: '删除「{name}」？',
    treeDeleteMove: '它下面的 {n} 项会上移到上一级',
    previousMonth: '上个月',
    nextMonth: '下个月',
    outdent: '上移一级',
    blockedChildren: '还有未完成的子任务：',
    blockedDeps: '还有未完成的前置任务：',
    forceComplete: '仍要标记完成吗？',
    forceCompleteTitle: '无法完成',
    deletedHint: '已删除',
    freqLabel: '周期提醒',
    freqNone: '默认提醒',
    freqDaily: '每天',
    freqWeekly: '每周',
    freqMonthly: '每月',
    trashTitle: '回收站',
    trashHint: '删除后 5 分钟内可撤销',
    trashUndo: '撤销删除',
    trashEmpty: '没有待撤销的任务。',
    notifyShort: '近期任务提醒',
    notifyLong: '长期计划提醒',
    noDueDate: '无截止日期',
    overdueLabel: '已逾期',
    markDone: '标记完成',
    markUndone: '取消完成',
    doneLabel: '已完成',
    noMatch: '没有匹配的条目。',
    blocked: '被阻塞',
    archive: '归档',
    moveUp: '上移',
    moveDown: '下移',
    titleLabel: '标题',
    parentLabel: '父级',
    dueLabel: '截止',
    sectionBasic: '基本信息',
    sectionClass: '分类',
    sectionTime: '时间与地点',
    sectionExtra: '说明与其他',
    tabTags: '分类与标签',
    tabGeneral: '通用设置',
    tabNotify: '通知设置',
    tabAppearance: '外观与皮肤',
    sectionSkin: '皮肤预设',
    skinDefault: '默认',
    skinClawd: 'Clawd 风格',
    sectionFont: '文字大小',
    fFontTab: '页签（日历 / 工作树 / 看板 / 归档）',
    fFontTitle: '标题与月份',
    fFontCalendar: '日历格子（日期与条目）',
    fFontTask: '任务行与卡片',
    fFontType: '任务类型',
    fFontTag: '任务标签',
    fFontMeta: '辅助文字（时间、地点、提示）',
    fFontBase: '其它文本（基础字号）',
    fFontHint: '按日历页从上到下的顺序排列；单位统一为像素，改动即时生效。输入框跟随所在区块，图标不随字号缩放',
    sectionSize: '布局与间距',
    sectionMistake: '错题集',
    fMistakeCols: '每行显示几张（0 = 自动铺满）',
    fMistakeHeight: '卡片高度（0 = 自适应；超出截断）',
    fMistakeTitleFs: '题目字号',
    fMistakeAnswerFs: '正确答案字号',
    fMistakeReasonFs: '错因字号',
    fMistakeHint: '卡片横向铺满页面；高度不足时答案与错因按行截断并显示省略号，双击卡片可查看全文',
    sectionAccent: '分区主题色',
    sectionBackground: '背景图',
    skinAppearanceOwner: '当前编辑「{name}」。外观改动即时预览并自动保存。',
    skinOverwrite: '覆盖现有的同名自定义皮肤？',
    skinDeleteConfirm: '移除自定义皮肤「{name}」？',
    settingsPreview: '查看页面效果',
    settingsReturn: '返回设置',
    layoutCalendar: '日历与当天清单',
    layoutStudyToday: '今日学习布局',
    layoutStudyPlan: '学习规划布局',
    layoutSpacing: '页面间距',
    layoutFontFamily: '字体风格',
    layout_auto: '宽屏并排',
    layout_stacked: '始终上下排列',
    layout_compact: '紧凑',
    layout_standard: '标准',
    layout_roomy: '宽松',
    layout_system: '系统字体',
    layout_serif: '衬线字体',
    settingsNumberRange: '请输入 {min} 到 {max} 之间的整数。',
    settingsRetentionOrder: '自动删除天数须大于或等于自动归档天数。',
    settingsQuotaOrder: '每时段的非紧急提醒数须小于或等于总提醒数。',
    settingsLeadHint: '父任务使用单独的提前天数，三天内到期的任务按短期规则提醒。长期提醒间隔设为 0 可关闭长期提醒。',
    tagLibraryColor: '标签颜色',
    fSurface: '面板透明度',
    fSurfaceHint: '使用图片或纯色背景时，控制日历和卡片的透明程度。',
    tagNamePlaceholder: '输入类别名称',
    addTag: '添加类别',
    existingTags: '已有类别',
    tagColor: '类别颜色',
    noTags: '还没有类别，先在上方输入名称',
    fSkinPreset: '皮肤',
    skinExport: '导出皮肤',
    skinImport: '导入皮肤',
    skinImported: '皮肤已导入',
    skinSaveAs: '命名并保存当前状态为皮肤',
    skinDelete: '删除该皮肤',
    skinNamePlaceholder: '皮肤名称',
    skinNameRequired: '先输入皮肤名称',
    skinSaved: '已保存为皮肤',
    skinDeleted: '皮肤已删除',
    bgModeNone: '不使用背景',
    bgModeColor: '纯色填充',
    bgModeImage: '图片背景',
    bgColor: '背景色',
    bgColorHint: '说明',
    bgColorHintText: '纯色会铺满整页，面板保持半透明以便层次感',
    fMaskOn: '启用蒙版',
    fMaskSide: '蒙版方向',
    fMaskWidth: '蒙版范围',
    fMaskStrength: '蒙版浓度',
    sideLeft: '左', sideRight: '右', sideTop: '上', sideBottom: '下',
    fCalHeight: '日历高度（像素）',
    fCalHeightHint: '高度设为 0 时自动适配窗口。手动可设 320–1600 像素，按窗口可用空间显示。',
    fAccentPlanning: '规划分区主题色',
    fAccentStudy: '学习分区主题色',
    fBgPlanning: '规划页背景',
    fBgStudy: '学习页背景',
    fBgImport: '导入图片',
    fBgOpen: '打开背景文件夹',
    fBgClear: '移除背景',
    fBgOpacity: '图片透明度',
    bgSyncAsk: '也把这张背景用于当前皮肤的学习页吗？',
    bgLoadFailed: '背景已保存，图片暂时无法读取。请重新打开插件后查看。',
    on: '开',
    off: '关',
    sectionNotify: '通知参数',
    fSystemNotify: '启用系统通知',
    fSystemNotifyHint: '两端共用此设置。每条提醒由当前接管后台的一端发送一次。',
    fNotificationHost: '后台提醒优先使用',
    notifyHost_auto: '自动选择',
    notifyHost_dsh: '优先 DSH',
    notifyHost_chatgpt: '优先 ChatGPT',
    fNotificationHostHint: '优先端未运行时，另一端会自动接手。测试通知始终由当前应用发送。',
    fPanelNotify: '在规划面板显示提醒',
    fPanelNotifyHint: '两端同时打开时，每条提醒只在先领取它的规划面板显示。',
    sectionTask: '任务参数',
    sectionData: '数据',
    generalHint: '学习模式、学习面板与每日学习分钟数属于插件级开关，在插件管理页修改，重启生效',
    sectionTags: '任务类别',
    sectionTagLibrary: '标签',
    tagLibName: '输入标签名称',
    tagLibAdd: '添加标签',
    tagLibExisting: '已有标签',
    tagLibEmpty: '还没有标签，先在上方输入名称',
    taskTypeAutoHint: '这里维护任务编辑器中的类别选项和颜色。工作树的分组标题随最上层任务变化。',
    startLabel: '开始时间',
    locationLabel: '地点',
    locationHint: '如 图书馆三楼',
    priorityLabel: '优先级',
    noteLabel: '备注',
    depsLabel: '前置任务',
    depsHint: '勾选的任务全部完成后，本任务才会解锁',
    noDeps: '暂无可选任务',
    save: '保存',
    cancel: '取消',
    kindTask: '任务',
    priorityHigh: '高',
    priorityMedium: '中',
    priorityLow: '低',
    rootParent: '顶层任务',
    switchLabel: '计划',
    stateOn: '开',
    stateOff: '关',
    switchTipOn: '本会话可查看规划日历并编辑普通任务和规划书，点击关闭',
    switchTipOff: '点击授权本会话查看规划日历并编辑普通任务和规划书',
    switchSaveError: '规划权限更新失败，请重试',
    today: '今天',
    unscheduled: '长期任务',
    settings: '设置',
    noticeTitle: '计划提醒',
    enableNotify: '启用系统通知',
    notifyTest: '发送测试通知',
    notifyState: '网页通知权限 · {s}',
    notifySending: '正在向系统发送测试通知…',
    notifyDefault: '尚未授权',
    notifyGranted: '已允许系统通知',
    notifyDenied: '系统拒绝了通知权限，请在系统设置里允许 DSH 通知',
    notifyUnsupported: '当前环境不支持系统通知，提醒只会显示在页面右上角',
    notifySent: '已发送测试通知；没看到请检查系统「勿扰模式」',
    notifyTestBody: '如果你看到这条通知，说明系统通知可用。',
    notifyWindowsSent: '已通过 DSH 向 Windows 提交通知。未看到横幅时，可查看通知中心。',
    notifyWindowsDisabled: 'Windows 已关闭 DSH 或全局通知，请检查系统的通知设置。',
    notifyWindowsUnregistered: 'Windows 未找到已登记的 DSH 应用，请检查开始菜单中的 DeepSeek Harness。',
    notifyWindowsUnavailable: 'Windows 未能接收 DSH 的测试通知，请检查系统通知是否可用。',
    notifyNativeUnavailable: '系统暂时未接收测试通知，请检查系统设置。',
    notifyFailed: '失败：{e}',
    fWeekdayWindows: '工作日提醒时段（如 10:00-13:00,19:00-02:00）',
    fWeekendWindows: '周末提醒时段',
    fLeadTaskDays: '任务提前天数',
    fLeadProjectDays: '父任务提前天数',
    fGapMinutes: '两条提醒最小间隔（分钟）',
    fQuota: '每个时段非紧急提醒上限',
    fMaxDefer: '顺延上限（小时）',
    fArchiveDays: '完成后多少天自动归档',
    fDeleteDays: '归档后多少天自动删除',
    fLongTermHours: '长期任务提醒周期（小时）',
    fMaxPerWindow: '每个时段最多提醒几条',
    dayLabel: '{m} 月 {d} 日',
    monthLabel: '{y} 年 {m} 月',
    itemsCount: '{n} 项',
    wd0: '一',
    wd1: '二',
    wd2: '三',
    wd3: '四',
    wd4: '五',
    wd5: '六',
    wd6: '日',
  },
  en: {
    gradeHintLevel: 'Hint level',
    profileTitle: 'Learner profile',
    profileLong: 'Long-term profile',
    profileRecent: 'Recent profile',
    profileAdd: 'Add entry',
    profileClear: 'Clear profile',
    profileEmpty: 'No entries yet',
    profileSourceUser: 'User',
    profileSourceDsh: 'DSH study mode',
    profileSourceChatGPT: 'ChatGPT study mode',
    profileSourceExternal: 'External agent',
    profileSelf: 'Self-reported',
    profileObserved: 'Study observation',
    profileObservationDate: 'Observation date',
    profileUpdated: 'Updated',
    profileEvidence: 'Evidence',
    profilePending: 'Profile suggestions awaiting review',
    profileReview: 'Review suggestion',
    profileAccess: 'Profile permissions',
    profileAccessHint: 'Profiles are stored locally. Daily advice can use authorized summaries. Read and submission access for external agents are separate. You review suggestions before they take effect.',
    profileAdvice: 'Daily advice can read summaries',
    profileDsh: 'DSH study mode can read and maintain',
    profileChatGPT: 'ChatGPT study mode can read and maintain',
    profileRead: 'Read summaries',
    profileSubmit: 'Submit updates',
    profileAdviceRefresh: 'Refresh daily advice',
    profileAdviceRefreshed: 'Daily advice refreshed.',
    profileAdviceRefreshing: 'Refreshing advice…',
    profileAdviceLocal: 'Local advice updated. DeepSeek is currently unavailable.',
    profileAdviceUnchanged: 'DeepSeek is currently unavailable. The previous advice is still available.',
    profileAdviceFailed: 'DeepSeek could not generate new advice. The current advice is still available.',
    profileAdviceCancelled: 'Refresh ended. The current advice is still available.',
    profileAdviceError: 'The refresh result could not be read. Check Daily advice again shortly.',
    profileExisting: 'Current entry',
    profileProposed: 'Original suggestion',
    profileTopic: 'Topic',
    profileText: 'Profile entry',
    profileBasis: 'Information type',
    profileReject: 'Reject',
    profileAccept: 'Accept changes',
    profileDeleteConfirm: 'Delete “{name}” and pending suggestions on this topic?',
    profileClearConfirm: 'Clear all entries and pending suggestions for this profile?',
    profileStale: 'The profile has changed. Close this window and reopen it to check the latest entry.',
    profileUnconfirmed: 'Needs confirmation',
    studyStatusManaged: 'Completion follows study progress',
    studyDoubleClick: 'Double-click to open settings',
    studyNoSubjectLink: 'No subject',
    boardDragHint: "Drag to reorder or move between columns · Alt + arrow keys also work",
    boardDragAction: 'Drag cards to move or reorder',
    boardArrowKeys: 'Arrow keys',
    boardEmpty: 'No tasks',
    boardNoMatches: 'No matching tasks',
    boardDropHere: 'Release to move here',
    newTask: 'New task',
    editTaskDialog: 'Edit task',
    dialogHasDetails: 'Filled in',
    taskNotesAndTags: 'Notes and tags',
    skinManage: 'Manage skins',
    studyTaskLinks: 'Subject and resources',
    shelfExtraDetails: 'Tags and notes',
    studyNoActive: "No active study tasks",
    studyDropFuture: "Drop a study task here to schedule it for later",
    studyStartOptional: "Start time (optional)",
    studyStartHint: "Scheduled tasks start automatically and send a notification. Leave blank to start manually.",
    studySetStart: "Set start time",
    studyStartNow: "Start now",
    studySchedule: "Schedule for later",
    studyUnscheduledStart: "No start time",
    studyMoveUp: "Move subject up",
    studyMoveDown: "Move subject down",
    studyExistingPlans: "Previously generated plans",
    studyGrading: "Grading policy",
    studyGrading_strict: "Strict",
    studyGrading_neutral: "Balanced",
    studyGrading_lenient: "Lenient",
    studyGrading_inherit: "Use global policy",
    studyGrading_custom: "Custom",
    gradeSection: "Study grading and mastery",
    gradePrompt: "Confirm policy",
    gradeAsk_first: "First use per policy",
    gradeAsk_always: "Every round",
    gradeAsk_never: "Never",
    gradeGoal: "Resets at 04:00. Only fully correct, unassisted answers count once per item per study day. Hints follow handoffs. Restart independently after the next reset.",
    gradeExplain: "Independent correct and wrong answers retain their verdict. For assisted correct answers use the rules below. For partial answers apply the stricter outcome.",
    gradeRules: "Mastery rules",
    hintOne: "L1 Direction",
    hintTwo: "L2 Key step",
    hintThree: "L3 Partial solution",
    hintFour: "L4 Solution seen",
    gradePartial: "Partially correct",
    gradeRight: "Correct",
    gradeHold: "No change",
    gradeWrong: "Incorrect",
    gradePractice: "Attempts",
    gradeIndependent: "Correct unassisted",
    gradeHinted: "Correct assisted",
    gradeDepend: "Hint use",
    gradeRecovered: "Independent after earlier hints",
    gradeQuality: "Practice · last 14 study days",
    gradeCourses: "By course",
    notifyStudy: "Study task starting",
    habitSessions: "By study source",
    habitTimingScope: 'Foreground timing pauses after 5 minutes of inactivity. External apps report measured intervals. Each source keeps its own time, and totals count overlapping intervals once.',
    habitHourly: "Usual study hours",
    habitCompletion: "Completion in the past 14 days",
    habitStudyDone: "Study goal days achieved",
    habitTaskDone: "Planning tasks completed",
    habitOnTime: "Completed on time",
    habitNoTime: "Time is recorded while a study conversation is open and the window is active.",
    tipPending: "Preparing today’s advice",
    tipLocal: "Local daily advice",
    tipAutoGenerate: 'Automatically generate daily advice',
    tipDeepSeek: "DeepSeek daily advice",
    tipChatGPT: "ChatGPT daily advice",
    localPlannerSync: "On-device sync",
    tabConversationPermissions: "Chat permissions",
    conversationPermissionsHint: "Permissions are off by default and apply to the selected chat. Only registered chats and chats that have used the plugin appear here.",
    conversationPermissionsEmpty: "No chats have registered. Open Chat permissions from the chat side panel, or ask ChatGPT to register this chat.",
    conversationEntry: "Chat {code}",
    conversationName: "Chat label",
    "conversationScope_planning-read": "Read plans",
    "conversationScope_planning-write": "Edit plans",
    conversationScope_study: "Study tools",
    "conversationScope_study-program": "Run local study scripts",
    conversationScope_profile: "Learner profile",
    conversationScope_advice: "Daily advice",
    "conversationScope_study-time": "Correct study time",
    localPlannerConflict: "Two existing data stores were found. Both have been kept separate.",
    localPlannerShared: "Both plugins share this computer’s panel data.",
    localPlannerSolo: "Using this computer’s own data independently.",
    localPlannerBackground: "Keep reminders running when the app closes",
    localPlannerLogin: "Start reminders at sign-in",
    localPlannerWorkerRunning: "Background process is running",
    localPlannerWorkerWaiting: "Waiting for the background process",
    tipRegion: "Region",
    tipRegionAuto: "Auto-detect",
    tipRegionHint: "For example: Shanghai. Leave blank for automatic detection.",
    calendarTodayInfo: "Today’s date, weather and life tips",
    calendarTodayShort: "Today’s details",
    calendarFullDate: "{y}/{m}/{d}",
    calendarLunar: "Chinese lunar date",
    calendarTemperature: "Low / High",
    calendarRain: "Peak chance of rain",
    calendarWind: "Peak wind",
    calendarSun: "Sunrise / Sunset",
    calendarRegionUnknown: "Set your region",
    calendarLifeAdvice: "Life tips",
    calendarAdviceUpdated: "Updated",
    calendarRefreshing: "Refreshing calendar information…",
    calendarWeatherLoading: 'Getting the weather…',
    calendarWeatherRetry: 'Weather will retry automatically.',
    calendarWeatherManual: 'Refresh the weather from location settings.',
    calendarAdvicePending: "Refresh to get tips based on weather and your plan.",
    calendarAdviceTask: "Set aside an uninterrupted block for “{n}” first.",
    calendarAdviceOverdue: "{n} tasks are overdue. Decide which to do today and which to reschedule.",
    calendarAdviceBlocked: "Check what needs to happen before today’s tasks and reserve time for what follows.",
    calendarAdviceNoTasks: "Nothing is due or scheduled to start today. Leave time for longer-term work or rest.",
    weatherClear: "Clear",
    weatherPartly: "Partly cloudy",
    weatherCloud: "Overcast",
    weatherFog: "Fog",
    weatherStorm: "Thunderstorms",
    weatherSnow: "Snow",
    weatherRain: "Rain",
    weatherUnavailable: "Forecast unavailable",
    calendarAdvice_storm: "Plan indoor activities around thunderstorms and check the latest forecast before heading out.",
    calendarAdvice_snow: "Allow extra time for walking and commuting if you need to go out.",
    calendarAdvice_rain: "Take an umbrella and allow more travel time.",
    calendarAdvice_heat: "If you need to go out, choose a cooler part of the day and bring water.",
    calendarAdvice_cold: "Bring an extra layer in the morning or evening and leave time for travel.",
    calendarAdvice_wind: "Expect strong winds. Check travel and outdoor plans before going out.",
    calendarAdvice_fair: "Consider taking a short walk between work or study blocks.",
    settingsLocation: "Region & calendar",
    settingsCurrentRegion: "Current location",
    calendarRefreshMode: "Calendar refresh",
    calendarRefreshAuto: "Automatic · noon daily",
    calendarRefreshManual: "Manual only",
    calendarLockRegion: "Lock region",
    calendarLockHint: "Keep the detected location while refreshing its forecast. You can still enter a different location.",
    calendarRefreshHint: "You can refresh calendar weather and life tips at any time.",
    calendarRefreshOnSave: "Save these changes first. A new location refreshes calendar and study advice immediately.",
    calendarRefreshNow: "Refresh now",
    settingsStudyAdviceHint: 'When enabled, generates advice at 4 am and after a region change. You can refresh manually in Today at any time.',
    settingsNotifyWindows: "Reminder windows & frequency",
    settingsNotifyLead: "Advance reminders",
    notifyPermission_granted: "Allowed",
    notifyPermission_denied: "Denied",
    notifyPermission_default: "Permission pending",
    notifyPermission_unsupported: "Unavailable in this environment",
    navLabel: 'Planner',
    loading: 'Loading…',
    tabCalendar: 'Calendar',
    tabTree: 'Work tree',
    tabPlan: 'Plan',
    tabArchive: 'Archived',
    tabBoard: 'Board',
    colTodo: 'To do',
    colDoing: 'Doing',
    colBlocked: 'Blocked',
    colDone: 'Done',
    emptyArchive: 'Nothing archived yet.',
    restore: 'Restore',
    archivedAt: 'Archived',
    exportData: 'Export JSON',
    importData: 'Import JSON',
    exported: 'Exported',
    imported: 'Import complete. {a} tasks added, {u} tasks updated, {r} study and habit records restored.',
    backupScopeHint: 'Backups include plans, study records, mistakes, shelf entries, habits and skins. Copy workspace knowledge databases and source files separately. New-format imports keep existing local records.',
    invalidWindows: 'Window format must look like 10:00-13:00,19:00-02:00',
    typeLabel: 'Task type',
    typeNone: 'Unclassified',
    tagsLabel: 'Tags',
    tagsEmpty: 'No tags yet — add the first one',
    tagsNewHint: 'Type a new tag and press Enter',
    tagsAdd: 'Add',
    groupHierarchy: 'By hierarchy',
    groupTag: 'By tag',
    groupType: 'By type',
    untagged: 'Untagged',
    untyped: 'Unclassified',
    studyNav: 'Study',
    studyTabToday: 'Today',
    studyTipTitle: "Today's advice",
    studyTabPlan: 'Plan',
    studyGroups: 'Study groups',
    studyGroupCreate: 'New study group',
    studyGroupName: 'Group name',
    studyGroupWorkspace: 'Group workspace',
    studyGroupAdd: 'Add an existing study task',
    studyGroupNewCourse: 'New group course',
    studyGroupNewFolderHint: 'Leave blank to create a course folder inside the group',
    studyGroupNewCourseHint: 'You can also use an existing direct subfolder of the group. The shared group gives agents access to the course.',
    studyGroupChooseToday: 'Choose today’s courses',
    studyGroupUnplanned: 'No courses selected today',
    studyGroupDshOnly: 'Managed by group',
    studyGroupSharedCourse: 'Shared via group',
    studyGroupManagedCourse: 'Group course',
    studyGroupIndependentCourse: 'Direct agent access enabled',
    studyGroupCourseNoSync: 'No course records synced yet',
    studyGroupExternalManagement: 'Enable direct agent access',
    studyGroupExternalManagementHint: 'Study through the group by default. Enable direct access only when an agent needs to work from this course folder.',
    studyGroupReturnToParent: 'Return to group management',
    studyGroupReturnConfirm: 'Turn off direct agent access for this course? Its folder, group membership, and progress will be kept. A shared group can still access the course.',
    studyGroupMigration: 'Pause agents working on this course first. The course moves into the group folder and the original folder is kept as a backup.',
    studyTabShelf: 'Shelf',
    studyTabMistakes: 'Mistakes',
    studyTabHabit: 'Habits',
    studyTabExternal: 'External workspaces',
    studyExternalLabel: 'External study',
    studyExternalImport: 'Import folder',
    studyExternalImportTask: 'Import as',
    studyExternalShare: 'Share an existing study task',
    studyExternalShared: 'Shared with external agents',
    studyExternalPickExisting: 'Select an existing task',
    studyExternalShareTaskNote: 'Install the study tools in the original folder and keep its task, progress, and knowledge base.',
    studyExternalShareGroupNote: 'Access the courses from the group workspace and continue their existing progress.',
    studyGroupSection: 'Study group',
    studyExternalSync: 'Sync now',
    studyExternalSamples: 'AGENTS.md samples',
    studySampleCourse: 'Single course',
    studySampleGroup: 'Task group',
    studySampleCourseHint: 'For a course folder, including one inside a group. Replace the DSH LEARNING PRESET block in AGENTS.md, including both markers.',
    studySampleGroupHint: 'For the shared group root. Replace only the DSH LEARNING PRESET block in AGENTS.md, including both markers. Keep the DSH STUDY GROUP block and each course’s instructions.',
    studySampleUpdateHint: 'Keep personal notes outside the markers. Import or share new folders first. For linked workspaces, use “Update study preset” to update instructions and helper scripts together.',
    studySampleCopy: 'Copy sample',
    studySampleCommandHint: 'An agent with study tools enabled can run this command in the corresponding folder to read the sample.',
    studySampleCopyCommand: 'Copy command',
    studySampleCommandCopied: 'Copied the agent command.',
    studySampleManualCommand: 'Command selected. Press Ctrl+C or ⌘C to copy.',
    studySampleCopied: 'Copied the complete preset block.',
    studySampleManualCopy: 'Sample selected. Press Ctrl+C or ⌘C to copy.',
    studySampleDownload: 'Download .md',
    studySampleDownloadFailed: 'Downloads are unavailable here. Copy the sample instead.',
    studySampleUnavailable: 'Built-in samples are unavailable. Check that the study panel is enabled and restart the app after updating.',
    studyExternalRefreshPreset: 'Update study preset',
    studyExternalRefreshNotice: 'Update the Life Planner instruction blocks and helper scripts in this folder. The text below replaces any edits inside the markers. Text outside them is preserved.',
    studyGroupRefreshNotice: 'Update the external preset in the group root and helper scripts for the group and its courses. The group’s base instructions and course AGENTS.md files will stay intact. Move personal edits outside the preset markers first.',
    studyExternalEmpty: 'Import a folder to install the study preset.',
    studyExternalPath: 'Folder path',
    studyExternalChoose: 'Choose folder',
    studyExternalTask: 'Study task',
    studyExternalDefaultTitle: 'Defaults to the folder name',
    studyExternalTemplate_list: 'Cards',
    studyExternalTemplate_tree: 'Knowledge tree',
    studyExternalTemplate_bank: 'Question bank',
    studyExternalCopyNotice: 'The knowledge base and materials will be copied into this folder. The task and its learning history will carry over.',
    studyExternalAppendNotice: 'These study instructions will be appended to the existing files.',
    studyExternalConfirm: 'Confirm import',
    studyExternalBack: 'Back',
    studyExternalOpen: 'Open folder',
    studyExternalOpenFailed: 'The folder could not be opened',
    studyExternalRelocate: 'Locate folder',
    studyExternalMissing: 'Folder moved or unavailable',
    studyExternalDetach: 'Disconnect',
    studyExternalHabitsShare: 'Share habit summary',
    studyExternalHabitsRevoke: 'Stop sharing habits',
    studyExternalHabitsShared: 'Sharing the 14-day habit summary',
    studyExternalHabitsConfirm: 'Allow agents in this workspace to read 14 days of study time and goal completion? The summary is saved in this workspace and omits conversation names and transcripts.',
    studyExternalToolsShare: 'Authorize study tools',
    studyExternalToolsRevoke: 'Revoke study tools',
    studyExternalToolsShared: 'Study tools authorized',
    studyExternalToolsConfirm: 'Allow agents in this workspace to use Life Planner study tools? Course tools only affect shared courses. This also grants access to edit the shared bookshelf, subjects, and weekly schedule. Habit summaries require separate authorization.',
    studyExternalGroupToolsConfirm: 'Allow this agent to manage courses in this group? It can create courses, add independent tasks directly under this folder, remove members and delete a task and its planner progress after explicit confirmation. Course files are kept. This also grants access to edit the shared bookshelf, subjects and weekly schedule. Habit summaries require separate authorization.',
    studyExternalPlanningShare: 'Authorize planning tools',
    studyExternalPlanningRevoke: 'Revoke planning tools',
    studyExternalPlanningShared: 'Planning tools authorized',
    studyExternalPlanningConfirm: 'Allow agents in this workspace to read the local planning calendar and edit ordinary tasks and the plan document? Study tools and habit summaries have separate permissions.',
    studyExternalDetachConfirm: 'Disconnect this folder? The task, synced history, and files will be kept.',
    studyExternalWaiting: 'Waiting for first sync',
    studyExternalAgentPending: 'Waiting for an agent',
    studyExternalNewTarget: 'Daily new items',
    studyExternalReviewTarget: 'Daily review items',
    habitStreak: 'Streak',
    habitDays: 'days',
    habitAvg: 'Average',
    habitRate: 'Recorded goal completion',
    habitEmpty: 'No study time recorded yet — keep this page open to start counting',
    habitSegments: '{n} segments',
    timePlanTitle: 'This week’s study time',
    timePlanTotal: 'Total',
    timePlanActual: 'Actual',
    timePlanAgentHint: 'Study agents can adjust this week’s plan using your study records.',
    timePlanLoading: 'Loading this week…',
    habitRecent: 'Recent study',
    habitNoRecords: 'No recent study time recorded.',
    studySubjects: 'Subjects',
    studyNoSubject: 'No subjects yet',
    studyExam: 'Exam',
    studyNoExam: 'No exam',
    studySubjectEdit: 'Edit subject',
    studySubjectTitle: 'Subject name',
    studyExamDate: 'Exam date',
    studyExamDateHint: 'YYYY-MM-DD; leave empty for no exam',
    studyNote: 'Note',
    studyGenerate: 'Generate plan',
    studyGenerateAsk: 'This replaces the subject\u2019s unfinished plan and its tasks, then regenerates. Continue?',
    studyGenerated: 'Generated',
    studyUnscheduled: 'left out',
    studyUpcoming: 'Upcoming',
    studyNoPlan: 'Nothing scheduled yet',
    studyMinuteUnit: ' min',
    studySecondUnit: ' sec',
    studyDone: 'done',
    studyTodayPlan: "Today's plan",
    studyTodayTasks: "Today's study tasks",
    studyTodayCompleted: '{n}/{total} completed',
    studyNoTodayPlan: 'Nothing planned for today',
    studyFinish: 'Finish',
    studyMistakeReview: 'Mistake review',
    studyNoMistake: 'No mistakes are due',
    studyTaskList: 'Active study tasks',
    studyNewLabel: 'New',
    studyReviewLabel: 'Review',
    studyWeekPlan: 'Week plan {n} min',
    studyNoTask: 'No study tasks yet',
    studyEntries: 'entries',
    studyTaskTitle: 'Task title',
    studyTaskPath: 'Absolute workspace path',
    studyNewTaskFolder: 'Workspace folder (optional)',
    studyNewTaskFolderHint: 'Leave blank to create an empty folder',
    studyCreateNeedsRestart: 'The DSH host is still using the previous plugin. Quit DSH completely, then reopen it to create the task.',
    studyTaskEditHint: 'Click to edit title, path and shelf materials',
    studyTaskDeleteConfirm: 'Delete this study task? Files in the workspace are kept.',
    studyTaskEdit: 'Edit study task',
    studyTaskNew: 'New study task',
    studyTaskTemplate: 'Data template',
    studyTaskShelf: 'Shelf materials',
    studyTaskNoShelf: 'The shelf is empty — add materials first',
    studyTaskMissing: 'Workspace path not found',
    studyTaskDoneToday: 'Done today',
    studyTaskOverdue: 'Overdue {n}d',
    shelfUrl: 'Web',
    shelfFile: 'File',
    shelfDir: 'Folder',
    shelfAuto: 'Detect automatically',
    shelfPathHint: 'Path or URL',
    shelfTagsHint: 'Tags, comma separated',
    shelfEmpty: 'The shelf is empty',
    shelfFiles: 'files',
    shelfTruncated: 'truncated',
    shelfTruncatedHint: 'The folder has more than 800 entries, so the list keeps the first 800; copying to a study task still copies everything.',
    shelfPending: 'pending fetch',
    shelfNotFetched: 'not fetched',
    shelfEditHint: 'Double-click to edit its name, path and tags',
    shelfEdit: 'Edit shelf item',
    shelfName: 'Name',
    shelfPath: 'Path',
    shelfTags: 'Tags',
    shelfNote: 'Note',
    shelfLocked: 'Locked: the agent no longer changes the name or tags',
    shelfAutoHint: 'Saving locks the name and tags against automatic updates',
    shelfUnlock: 'Allow automatic updates',
    shelfOpen: 'Open',
    shelfMissing: 'File or folder not found',
    shelfOpenFailed: 'Could not open',
    shelfDeleteAsk: 'Delete this shelf item? Materials already attached to study tasks lose the link too.',
    mistakeQuestion: 'Question',
    mistakeAnswer: 'Answer',
    mistakeReason: 'Why wrong',
    mistakeEmpty: 'No mistakes yet',
    mistakeAllTasks: 'All study tasks',
    mistakeNoTask: 'No study task',
    mistakeFrom: 'From',
    mistakeTo: 'To',
    mistakeEdit: 'Edit mistake',
    mistakePreview: 'Mistake details',
    mistakeMemoryTip: 'Memory tip',
    mistakeMaterialSource: 'Material sources',
    mistakePdfPage: 'PDF page {n}',
    mistakeBookPage: 'Print page {n}',
    mistakeDblClick: 'Double-click to enlarge',
    mistakeDeleteAsk: 'Delete this mistake? This cannot be undone.',
    close: 'Close',
    mistakeExplain: 'Explain',
    mistakeCopied: 'Copied the explanation request for "{name}". Paste it into a study conversation.',
    mistakeSource: 'Source task',
    edit: 'Edit',
    clear: 'Clear',
    studyAddSubject: 'New subject',
    studyDue: 'Due for review',
    studyNoDue: 'Nothing due right now',
    masteryReadOnly: 'Mastery is maintained by the tutoring conversation and cannot be edited here',
    masteryLearning: 'Learning',
    masteryReview: 'Review',
    filterNone: 'No filter',
    filterTag: 'By tag',
    filterType: 'By type',
    filterPriority: 'By priority',
    filterDue: 'By due date',
    filterValue: 'Pick a value',
    filterClear: 'Clear filter',
    toneLow: 'Low',
    toneMedium: 'Medium',
    toneHigh: 'High',
    toneHighest: 'Highest',
    dueOverdue: 'Overdue',
    dueToday: 'Today',
    dueSoon: 'Within 3 days',
    dueNone: 'No due date',
    dueBefore: 'Before a date',
    colorReset: 'Back to automatic',
    addPlaceholder: 'Add something to do, press Enter',
    addButton: 'Add',
    newItem: 'New',
    planPlaceholder: 'Write down your long-term plan and situation.',
    saveButton: 'Save plan',
    emptyDay: 'Nothing planned for this day.',
    emptyTree: 'No tasks yet',
    emptyTreeHint: 'Create a task to start organizing subtasks.',
    treeStatusFilters: 'Filter by task status',
    search: 'Search titles',
    filter_all: 'All',
    filter_open: 'Open',
    filter_blocked: 'Blocked',
    filter_done: 'Done',
    expandCalendar: 'Expand calendar',
    expandAll: 'Expand all',
    collapseAll: 'Collapse all',
    newChild: 'New inside',
    newChildPlaceholder: 'Title, then Enter; Esc cancels',
    blockedBy: 'blocked by {n}',
    rename: 'Rename',
    delete: 'Delete',
    treeDeleteAsk: 'Delete \u201c{name}\u201d?',
    treeDeleteMove: 'Its {n} child items move up one level.',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    outdent: 'Move out one level',
    blockedChildren: 'Unfinished subtasks:',
    blockedDeps: 'Unfinished prerequisites:',
    forceComplete: 'Mark it done anyway?',
    forceCompleteTitle: 'Cannot complete yet',
    deletedHint: 'Deleted',
    freqLabel: 'Recurring reminder',
    freqNone: 'Default reminders',
    freqDaily: 'Daily',
    freqWeekly: 'Weekly',
    freqMonthly: 'Monthly',
    trashTitle: 'Trash',
    trashHint: 'Deleted tasks can be restored within 5 minutes',
    trashUndo: 'Undo deletion',
    trashEmpty: 'No tasks available to restore.',
    notifyShort: 'Upcoming reminder',
    notifyLong: 'Long-term reminder',
    noDueDate: 'no due date',
    overdueLabel: 'overdue',
    markDone: 'Mark done',
    markUndone: 'Mark not done',
    doneLabel: 'Done',
    noMatch: 'No matching items.',
    blocked: 'blocked',
    archive: 'Archive',
    moveUp: 'Move up',
    moveDown: 'Move down',
    titleLabel: 'Title',
    parentLabel: 'Parent',
    dueLabel: 'Due',
    sectionBasic: 'Basics',
    sectionClass: 'Classification',
    sectionTime: 'Time and place',
    sectionExtra: 'Notes and more',
    tabTags: 'Categories & tags',
    tabGeneral: 'General',
    tabNotify: 'Notifications',
    tabAppearance: 'Appearance & skin',
    sectionSkin: 'Skin presets',
    skinDefault: 'Default',
    skinClawd: 'Clawd style',
    sectionFont: 'Font sizes',
    fFontTab: 'Tabs (calendar / tree / board / archive)',
    fFontTitle: 'Titles and month',
    fFontCalendar: 'Calendar cells (dates and entries)',
    fFontTask: 'Task rows and cards',
    fFontType: 'Task type',
    fFontTag: 'Task tags',
    fFontMeta: 'Supporting text (time, place, hints)',
    fFontBase: 'Everything else (base size)',
    fFontHint: 'Ordered like the calendar page from top to bottom; every value is in pixels and applies at once. Inputs follow their block and icons do not scale',
    sectionSize: 'Layout & spacing',
    sectionMistake: 'Mistake cards',
    fMistakeCols: 'Cards per row (0 = fill the width)',
    fMistakeHeight: 'Card height (0 = fit content; overflow is clipped)',
    fMistakeTitleFs: 'Question size',
    fMistakeAnswerFs: 'Correct answer size',
    fMistakeReasonFs: 'Reason size',
    fMistakeHint: 'Cards fill the page width; when the height is too small the answer and reason are clamped with an ellipsis. Double-click a card for the full text.',
    sectionAccent: 'Area colours',
    sectionBackground: 'Background image',
    skinAppearanceOwner: 'Editing “{name}”. Appearance changes preview live and save automatically.',
    skinOverwrite: 'Replace the custom skin with this name?',
    skinDeleteConfirm: 'Remove the custom skin “{name}”?',
    settingsPreview: 'Preview page',
    settingsReturn: 'Return to settings',
    layoutCalendar: 'Calendar and daily list',
    layoutStudyToday: 'Today’s study layout',
    layoutStudyPlan: 'Study planner layout',
    layoutSpacing: 'Page spacing',
    layoutFontFamily: 'Font style',
    layout_auto: 'Side by side on wide screens',
    layout_stacked: 'Always stacked',
    layout_compact: 'Compact',
    layout_standard: 'Standard',
    layout_roomy: 'Roomy',
    layout_system: 'System font',
    layout_serif: 'Serif font',
    settingsNumberRange: 'Enter a whole number between {min} and {max}.',
    settingsRetentionOrder: 'The deletion threshold must be at least the archive threshold.',
    settingsQuotaOrder: 'The non-urgent quota must fit within the total per-window limit.',
    settingsLeadHint: 'Parent tasks have their own lead time. Short-term rules apply within three days. Set the long-term interval to 0 to turn it off.',
    tagLibraryColor: 'Tag color',
    fSurface: 'Panel transparency',
    fSurfaceHint: 'Controls calendar and card transparency over an image or solid color.',
    tagNamePlaceholder: 'Category name',
    addTag: 'Add category',
    existingTags: 'Existing categories',
    tagColor: 'Category colour',
    noTags: 'No categories yet — type a name above',
    fSkinPreset: 'Skin',
    skinExport: 'Export skin',
    skinImport: 'Import skin',
    skinImported: 'Skin imported',
    skinSaveAs: 'Name and save current state as a skin',
    skinDelete: 'Delete this skin',
    skinNamePlaceholder: 'Skin name',
    skinNameRequired: 'Type a skin name first',
    skinSaved: 'Skin saved',
    skinDeleted: 'Skin deleted',
    bgModeNone: 'No background',
    bgModeColor: 'Solid colour',
    bgModeImage: 'Image',
    bgColor: 'Background colour',
    bgColorHint: 'Note',
    bgColorHintText: 'A solid colour fills the page; panels stay translucent for depth',
    fMaskOn: 'Mask',
    fMaskSide: 'Mask side',
    fMaskWidth: 'Mask reach',
    fMaskStrength: 'Mask strength',
    sideLeft: 'Left', sideRight: 'Right', sideTop: 'Top', sideBottom: 'Bottom',
    fCalHeight: 'Calendar height (px)',
    fCalHeightHint: 'Set 0 to fit the window, or enter 320–1600 pixels. The window limits the displayed height.',
    fAccentPlanning: 'Planning accent',
    fAccentStudy: 'Study accent',
    fBgPlanning: 'Planning background',
    fBgStudy: 'Study background',
    fBgImport: 'Import image',
    fBgOpen: 'Open background folder',
    fBgClear: 'Remove background',
    fBgOpacity: 'Image opacity',
    bgSyncAsk: 'Also use this background on the study page for this skin?',
    bgLoadFailed: 'Background saved. The image could not be read. Reopen the plugin to try again.',
    on: 'On',
    off: 'Off',
    sectionNotify: 'Notifications',
    fSystemNotify: 'System notifications',
    fSystemNotifyHint: 'Both apps share this setting. The active background worker sends each reminder once.',
    fNotificationHost: 'Preferred background app',
    notifyHost_auto: 'Automatic',
    notifyHost_dsh: 'Prefer DSH',
    notifyHost_chatgpt: 'Prefer ChatGPT',
    fNotificationHostHint: 'The other app takes over when the preferred app is offline. Test notifications always use the current app.',
    fPanelNotify: 'Show reminders in the planning panel',
    fPanelNotifyHint: 'If both apps are open, only the first planning panel to claim a reminder displays it.',
    sectionTask: 'Tasks',
    sectionData: 'Data',
    generalHint: 'Study mode, the study panel and daily study minutes are plugin-level switches in the plugin manager; a restart applies them',
    sectionTags: 'Task categories',
    sectionTagLibrary: 'Tags',
    tagLibName: 'Tag name',
    tagLibAdd: 'Add tag',
    tagLibExisting: 'Existing tags',
    tagLibEmpty: 'No tags yet — type a name above',
    taskTypeAutoHint: 'A category name is the title of the topmost node (under 学习 it becomes 学习); this list only holds names and colours',
    startLabel: 'Start',
    locationLabel: 'Location',
    locationHint: 'e.g. Library, 3rd floor',
    priorityLabel: 'Priority',
    noteLabel: 'Note',
    depsLabel: 'Prerequisites',
    depsHint: 'This task unlocks once every checked task is done',
    noDeps: 'No selectable tasks',
    save: 'Save',
    cancel: 'Cancel',
    kindTask: 'Task',
    priorityHigh: 'High',
    priorityMedium: 'Medium',
    priorityLow: 'Low',
    rootParent: 'Top-level task',
    switchLabel: 'Planner',
    stateOn: 'On',
    stateOff: 'Off',
    switchTipOn: 'This chat can read the planning calendar and edit ordinary tasks and the plan document. Click to turn off.',
    switchTipOff: 'Allow this chat to read the planning calendar and edit ordinary tasks and the plan document.',
    switchSaveError: 'Could not update planning permissions. Try again.',
    today: 'Today',
    unscheduled: 'Long-term',
    settings: 'Settings',
    noticeTitle: 'Plan reminder',
    enableNotify: 'Enable system notifications',
    notifyTest: 'Send a test notification',
    notifyState: 'Web notification permission · {s}',
    notifySending: 'Sending the test notification…',
    notifyDefault: 'not requested',
    notifyGranted: 'allowed',
    notifyDenied: 'denied by the system; allow DSH notifications in system settings',
    notifyUnsupported: 'this environment has no system notifications; reminders stay in the panel corner',
    notifySent: 'Test notification sent; check Do Not Disturb if it did not appear',
    notifyTestBody: 'Seeing this means system notifications work.',
    notifyWindowsSent: 'Sent to Windows as DSH. If no banner appears, check Notification Center.',
    notifyWindowsDisabled: 'Windows has disabled notifications for DSH or for all apps. Check Windows notification settings.',
    notifyWindowsUnregistered: 'Windows could not find a registered DSH app. Check for DeepSeek Harness in Start.',
    notifyWindowsUnavailable: 'Windows could not accept the DSH test notification. Check whether system notifications are available.',
    notifyNativeUnavailable: 'The system could not accept the test notification. Check notification settings.',
    notifyFailed: 'failed: {e}',
    fWeekdayWindows: 'Weekday reminder windows (e.g. 10:00-13:00,19:00-02:00)',
    fWeekendWindows: 'Weekend reminder windows',
    fLeadTaskDays: 'Task lead time (days)',
    fLeadProjectDays: 'Parent task lead time (days)',
    fGapMinutes: 'Gap between reminders (minutes)',
    fQuota: 'Non-urgent reminders per window',
    fMaxDefer: 'Deferral ceiling (hours)',
    fArchiveDays: 'Auto-archive after (days)',
    fDeleteDays: 'Auto-delete after archiving (days)',
    fLongTermHours: 'Long-term reminder cycle (hours)',
    fMaxPerWindow: 'Max reminders per window',
    dayLabel: '{m}/{d}',
    monthLabel: '{m}/{y}',
    itemsCount: '{n}',
    wd0: 'Mon',
    wd1: 'Tue',
    wd2: 'Wed',
    wd3: 'Thu',
    wd4: 'Fri',
    wd5: 'Sat',
    wd6: 'Sun',
  },
};

// ---- skin.js ----
// skin.js — generated from the original single-file client; edit here, then run node build-client.mjs.
const CSS = `
.lp-page{position:relative;display:flex;flex-direction:column;height:100%;min-height:0;background-color:var(--lp-bg-color,var(--dsw-alias-bg-base));background-image:var(--lp-bg-fade,none),var(--lp-bg-overlay,none),var(--lp-bg-image,none);background-size:cover,cover,cover;background-position:center,center,center;background-repeat:no-repeat;color:var(--dsw-alias-label-primary);position:relative;}
.lp-page input[type="checkbox"],.lp-page input[type="radio"]{accent-color:var(--dsw-alias-brand-primary);}
.lp-page :focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;}
.lp-page ::placeholder{color:var(--dsw-alias-label-secondary);opacity:.85;}
.lp-head{display:flex;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid var(--dsw-alias-border-l2);-webkit-app-region:drag;app-region:drag;}
/* Frameless hosts drag the window by this bar; controls must stay clickable. */
.lp-head button,.lp-head input,.lp-head select,.lp-head textarea,.lp-head a,.lp-head [role="button"],.lp-head .lp-dd,.lp-head .lp-select{-webkit-app-region:no-drag;app-region:no-drag;}
.lp-tabs{display:flex;gap:4px;flex:1;}
.lp-tab{border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);border-radius:8px;padding:6px 12px;font:inherit;cursor:pointer;}
.lp-tab[data-active="true"]{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 18%,transparent);color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-brand-primary);}
.lp-body{flex:1;min-height:0;overflow:auto;padding:16px;}
.lp-cal-scroll{flex:1;min-height:0;overflow:auto;position:relative;overflow-anchor:none;overscroll-behavior:contain;}
.lp-cal-sticky{position:sticky;top:0;z-index:5;overflow:hidden;background:var(--lp-surface-bg,var(--dsw-alias-bg-base));border:1px solid var(--dsw-alias-border-l2);border-radius:var(--lp-r-lg,12px);margin:8px 10px 0;height:var(--lp-cal-h,420px);transition:height .2s ease;}
.lp-cal-month{position:absolute;left:0;right:0;top:0;display:flex;flex-direction:column;transition:opacity .18s ease;}
.lp-cal-expand{position:absolute;right:10px;top:50%;transform:translateY(-50%);z-index:6;width:26px;height:26px;border-radius:50%;border:1px solid var(--dsw-alias-border-l2);background:var(--lp-control-bg,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-secondary);cursor:pointer;line-height:1;font-size:12px;display:inline-flex;align-items:center;justify-content:center;}
.lp-cal-expand:hover{color:var(--dsw-alias-label-primary);}
.lp-cal-week{position:absolute;left:0;right:0;top:0;height:64px;display:flex;align-items:center;gap:6px;padding:0 12px;box-sizing:border-box;transition:opacity .18s ease;}
.lp-cal-bar{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--dsw-alias-border-l2);}
.lp-cal-side{flex:1;display:flex;align-items:center;gap:6px;}
.lp-cal-side[data-right="true"]{justify-content:flex-end;}
.lp-iconbtn{width:28px;height:28px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);cursor:pointer;font:inherit;padding:0;line-height:1;}
.lp-iconbtn:hover{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);}
.lp-cal-title{font-weight:600;font-size:var(--lp-title-fs,15px);text-align:center;white-space:nowrap;}
.lp-wd{display:grid;grid-template-columns:repeat(7,1fr);color:var(--dsw-alias-label-secondary);font-size:var(--lp-cal-fs,12px);text-align:center;padding:7px 0;border-bottom:1px solid var(--dsw-alias-border-l2);}
.lp-grid{display:grid;grid-template-columns:repeat(7,1fr);grid-auto-rows:1fr;flex:1;min-height:0;}
.lp-cell{border-right:1px solid var(--dsw-alias-border-l2);border-bottom:1px solid var(--dsw-alias-border-l2);border-right-color:color-mix(in srgb,var(--dsw-alias-label-primary) 25%,transparent);border-bottom-color:color-mix(in srgb,var(--dsw-alias-label-primary) 25%,transparent);padding:6px 8px;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;gap:2px;overflow:hidden;min-height:0;}
.lp-cell:nth-child(7n){border-right:none;}
.lp-cell[data-edge-left="true"]{border-left:1px solid var(--dsw-alias-border-l2);border-left-color:color-mix(in srgb,var(--dsw-alias-label-primary) 25%,transparent);}
.lp-cell[data-edge-right="true"]{border-right:1px solid var(--dsw-alias-border-l2);border-right-color:color-mix(in srgb,var(--dsw-alias-label-primary) 25%,transparent);}
.lp-cell[data-edge-top="true"]{border-top:1px solid var(--dsw-alias-border-l2);border-top-color:color-mix(in srgb,var(--dsw-alias-label-primary) 25%,transparent);}
.lp-cell[data-edge-bottom="true"]{border-bottom:1px solid var(--dsw-alias-border-l2);border-bottom-color:color-mix(in srgb,var(--dsw-alias-label-primary) 25%,transparent);}
.lp-cell[data-dim="true"]{border-right-color:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);border-bottom-color:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);}
.lp-cell[data-dim="true"] .lp-num,
.lp-cell[data-dim="true"] .lp-cell-title,
.lp-cell[data-dim="true"] .lp-count{opacity:.5;}
.lp-cell[data-selected="true"]{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent);}
.lp-cell[data-selected="true"] .lp-cell-title{color:var(--dsw-alias-label-primary);}
.lp-cell[data-today="true"]{box-shadow:inset 0 0 0 2px var(--dsw-alias-brand-primary);}
.lp-cell:hover{background:var(--dsw-alias-bg-layer-1);background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent);}
.lp-cell-top{display:flex;align-items:center;justify-content:space-between;gap:4px;flex:none;}
.lp-num{font-size:var(--lp-cal-fs,12px);font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);}
.lp-count{font-size:var(--lp-cal-fs,12px);line-height:1;padding:2px 5px;border-radius:999px;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);}
.lp-cell-title{flex:none;min-width:0;font-size:var(--lp-cal-fs,12px);color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;}
.lp-weekcell{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px 0;border-radius:8px;border:1px solid transparent;cursor:pointer;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;}
.lp-weekcell[data-today="true"]{border-color:var(--dsw-alias-brand-primary);}
.lp-weekcell[data-selected="true"]{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 20%,transparent);}
.lp-weekcell span{font-size:var(--lp-meta-fs,11px);color:var(--dsw-alias-label-secondary);}
/* The strip's generic span rule must not repaint the count badge. */
.lp-weekcell .lp-count{font-size:var(--lp-meta-fs,11px);line-height:1;padding:2px 5px;border-radius:999px;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);}
.lp-day{padding:56px 16px 28px;}
.lp-day-title{display:flex;align-items:center;gap:8px;margin-bottom:10px;font-weight:600;font-size:var(--lp-title-fs,15px);}
.lp-day-sub{color:var(--dsw-alias-label-secondary);font-weight:400;font-size:var(--lp-fs-sm,12px);}
.lp-add{display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;}
.lp-input{flex:1;min-width:140px;padding:8px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;}
.lp-select{padding:8px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;}
.lp-btn{padding:8px 12px;border-radius:8px;border:1px solid var(--dsw-alias-brand-primary);background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);font:inherit;cursor:pointer;}
.lp-btn[disabled]{opacity:.5;cursor:default;}
.lp-btn-ghost{padding:6px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;}
.lp-page[data-scheme="dark"] .lp-btn{background:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base);}
.lp-page[data-scheme="dark"] .lp-modal{box-shadow:0 14px 56px rgba(0,0,0,.5);}
/* The study page reuses the planning page's components; one shared scale keeps
   the two panels identical in rhythm. */
.lp-study .lp-toolbar{padding:10px 0;border-bottom:1px solid var(--dsw-alias-border-l2);margin-bottom:4px;}
.lp-study .lp-toolbar .lp-input{flex:1;min-width:140px;max-width:none;}
.lp-study .lp-head .lp-meta{font-variant-numeric:tabular-nums;}
.lp-board .lp-card[draggable],.lp-drag-handle{cursor:grab;}
.lp-board .lp-col[data-drop="inside"],.lp-study-planner [data-drop="inside"]{outline:2px solid var(--lp-accent,var(--dsw-alias-brand-primary));outline-offset:-2px;}
.lp-board .lp-card[data-drop="before"],.lp-study-subject-head[data-drop="before"]{box-shadow:0 -3px var(--lp-accent,var(--dsw-alias-brand-primary));}
.lp-board .lp-card[data-drop="after"],.lp-study-subject-head[data-drop="after"]{box-shadow:0 3px var(--lp-accent,var(--dsw-alias-brand-primary));}
.lp-study-planner,.lp-card.lp-study-section{display:grid;gap:12px;}
.lp-study-planner-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--lp-layout-gap,12px);align-items:stretch;}
.lp-study-section{align-content:start;padding:12px;min-width:0;}
.lp-study-section-head,.lp-study-subject-head,.lp-study-link{display:flex;gap:8px;align-items:center;min-width:0;}
.lp-study-section-head h3{font-size:var(--lp-title-fs,15px);margin:0;}
.lp-study-section-head>button{margin-inline-start:auto;}
.lp-row.lp-study-task{display:grid;grid-template-columns:16px minmax(0,1fr) auto;align-items:center;min-width:0;}
.lp-study-task + .lp-study-task{border-top:1px solid var(--dsw-alias-border-l2);}
.lp-study-subject-head{border-bottom:1px solid var(--dsw-alias-border-l2);}
.lp-study-task[data-status="done"]>.lp-drag-handle{cursor:default;color:var(--dsw-alias-state-success-primary);}
.lp-study-actions>.lp-mini{min-width:24px;}
.lp-study-planner .lp-row:hover .lp-actions,.lp-study-planner .lp-row:focus-within .lp-actions{opacity:1;}
.lp-study-planner .lp-empty{min-height:80px;padding:12px;}
.lp-study-task-main,.lp-study-subject-head>.lp-study-task-title,.lp-study-link>.lp-study-task-title{flex:1 1 120px;min-width:0;}
.lp-study-task-title{border:0;background:none;color:inherit;font:inherit;font-weight:600;text-align:start;cursor:pointer;padding:0;overflow-wrap:anywhere;}
.lp-study-task-title{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.lp-study-task-title:hover{text-decoration:underline;}
.lp-study-task-detail{display:flex;flex-wrap:wrap;gap:4px 8px;margin-top:2px;}
.lp-study-links{margin:4px 0 0 15px;padding-left:12px;}
.lp-study-link{justify-content:space-between;}
.lp-study-link>.lp-input[type=date]{flex:0 1 160px;}
.lp-study-section summary{cursor:pointer;}
.lp-today-study-progress{margin-bottom:14px;}
.lp-today-study-head{gap:8px;flex-wrap:wrap;}
.lp-today-study-task{flex-wrap:wrap;}
.lp-today-study-task .lp-title{min-width:min(100%, 130px);}
.lp-today-study-targets{display:flex;flex-wrap:wrap;gap:4px 10px;font-variant-numeric:tabular-nums;}
.lp-today-study-done{color:var(--dsw-alias-state-success-primary,var(--dsw-alias-label-primary));}
.lp-cal-side{min-width:0;}
.lp-cal-side>.lp-btn-ghost,.lp-cal-side>.lp-iconbtn{flex:none;}
.lp-day-title{flex-wrap:wrap;}
.lp-cal-lunar{white-space:normal;}
.lp-weather{min-width:0;}
.lp-weather-trigger{display:inline-flex;align-items:center;gap:6px;max-width:100%;min-height:30px;padding:3px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--lp-r,8px);background:var(--lp-control-bg);color:var(--dsw-alias-label-primary);font:inherit;font-size:var(--lp-fs-sm,12px);font-variant-numeric:tabular-nums;white-space:nowrap;cursor:pointer;}
.lp-weather-trigger:hover,.lp-weather-trigger[aria-expanded="true"]{border-color:var(--lp-accent,var(--dsw-alias-brand-primary));}
.lp-weather-icon{display:inline-grid;place-items:center;flex:none;width:1.65em;height:1.65em;font-size:16px;line-height:1;border-radius:7px;background:color-mix(in srgb,var(--lp-accent,var(--dsw-alias-brand-primary)) 12%,transparent);}
.lp-weather-compact{overflow:hidden;text-overflow:ellipsis;min-width:0;}
.lp-weather-popup{position:fixed;z-index:80;display:flex;flex-direction:column;gap:7px;overflow:auto;overscroll-behavior:contain;box-sizing:border-box;padding:14px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--lp-r-lg,12px);background:var(--lp-modal-bg,var(--dsw-alias-bg-base));box-shadow:0 10px 30px #0003;font-size:var(--lp-fs,13px);text-align:left;}
.lp-weather-date{font-weight:650;font-size:var(--lp-title-fs,15px);}
.lp-weather-heading{display:flex;align-items:center;gap:9px;padding:9px 0 2px;border-top:1px solid var(--dsw-alias-border-l2);}
.lp-weather-heading .lp-weather-icon{font-size:21px;}
.lp-weather-heading button{margin-inline-start:auto;white-space:nowrap;}
.lp-weather-details{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:0;}
.lp-weather-details>div{min-width:0;padding:7px 8px;border-radius:var(--lp-r-sm,6px);background:var(--lp-control-bg,var(--dsw-alias-bg-layer-2));}
.lp-weather-details dt{color:var(--dsw-alias-label-secondary);font-size:var(--lp-fs-sm,12px);}
.lp-weather-details dd{margin:1px 0 0;font-variant-numeric:tabular-nums;}
.lp-weather-advice{border-top:1px solid var(--dsw-alias-border-l2);padding-top:8px;overflow-wrap:anywhere;}
.lp-weather-advice ul{padding-inline-start:18px;margin:5px 0 1px;}
.lp-weather-advice li+li{margin-top:4px;}
.lp-weather-advice p{margin:4px 0 0;}

.lp-page .lp-modal.lp-settings{box-sizing:border-box;width:min(850px,100%);max-height:min(88vh,830px);gap:0;padding:0;overflow:hidden;}
.lp-settings-layout{display:grid;grid-template-columns:minmax(132px,20%) minmax(0,1fr);min-height:0;}
.lp-settings-nav{display:flex;flex-direction:column;gap:4px;min-width:0;padding:12px;border-inline-end:1px solid var(--dsw-alias-border-l2);background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent);}
.lp-settings-nav-button{width:100%;border:1px solid transparent;border-radius:var(--lp-r,8px);padding:8px 9px;background:transparent;color:var(--dsw-alias-label-secondary);text-align:start;font:inherit;cursor:pointer;}
.lp-settings-nav-button:hover{color:var(--dsw-alias-label-primary);background:var(--lp-control-bg,var(--dsw-alias-bg-layer-2));}
.lp-settings-nav-button[aria-current="page"]{background:color-mix(in srgb,var(--lp-accent,var(--dsw-alias-brand-primary)) 13%,transparent);border-color:color-mix(in srgb,var(--lp-accent,var(--dsw-alias-brand-primary)) 35%,transparent);color:var(--dsw-alias-label-primary);font-weight:650;}
.lp-page .lp-settings .lp-settings-body{min-height:min(42vh,330px);max-height:none;padding:14px 16px;}
.lp-settings-sections,.lp-settings-group{display:grid;gap:10px;min-width:0;}
.lp-settings-group{padding:12px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--lp-r-lg,12px);}
.lp-settings-group .lp-form-section{margin:0;padding:0;border:0;color:var(--dsw-alias-label-primary);font:inherit;font-weight:650;}
.lp-settings-switch{display:flex;justify-content:space-between;align-items:center;gap:12px;min-width:0;}
.lp-settings-switch>div{min-width:0;}
.lp-settings-switch .lp-meta{margin-top:2px;}
.lp-settings-switch .lp-toggle{flex:none;}
.lp-settings-classification{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;}
.lp-settings-classification>.lp-field{grid-column:1 / -1;}
.lp-settings-classification .lp-swatch-panel{border-radius:var(--lp-r-sm,6px);}
.lp-settings-status{display:inline-block;border-radius:var(--lp-r-sm,6px);padding:3px 7px;color:var(--dsw-alias-label-secondary);background:var(--lp-control-bg,var(--dsw-alias-bg-layer-2));font-size:var(--lp-fs-sm,12px);}
@media (max-width:660px){
  .lp-settings-layout{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);}
  .lp-settings-nav{flex-direction:row;overflow:auto;padding:6px 8px;border-inline-end:0;border-bottom:1px solid var(--dsw-alias-border-l2);}
  .lp-settings-nav-button{width:auto;flex:none;white-space:nowrap;}
  .lp-page .lp-settings .lp-settings-body{min-height:0;padding:10px;}
  .lp-cal-bar .lp-weather-compact{display:none;}
}
.lp-study .lp-tree-row{min-height:var(--lp-row);padding:4px 8px;border-color:transparent;border-radius:var(--lp-r-sm);gap:var(--lp-gap);}
.lp-study .lp-tree-row:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);border-color:transparent;}
.lp-profile-panel,.lp-profile-fields{display:grid;gap:var(--lp-gap,8px);}
.lp-profile-grid{display:grid;gap:var(--lp-gap,8px);grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));}
.lp-profile-heading{display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0;}
.lp-profile-heading>h3,.lp-profile-heading>strong{margin:0 auto 0 0;min-width:0;overflow-wrap:anywhere;}
.lp-profile-entry{padding-block:8px;border-top:1px solid var(--lp-workspace-line,var(--dsw-alias-border-l2));}
.lp-profile-text{white-space:pre-wrap;overflow-wrap:anywhere;margin:4px 0;}
.lp-profile-grants{min-width:0;margin:0;padding:6px 8px;border:1px solid var(--lp-workspace-line,var(--dsw-alias-border-l2));border-radius:var(--lp-r-sm,6px);}
.lp-profile-check{display:inline-flex;align-items:center;gap:5px;padding:4px;}
.lp-page .lp-study-habits{display:grid;align-content:start;gap:var(--lp-layout-gap,12px);}
.lp-study-habits .lp-study-section{padding:var(--lp-layout-gap,12px);border-radius:var(--lp-r-lg);}
.lp-study-habits :is(.lp-card-title,.lp-profile-panel>.lp-section){margin:0;font-size:var(--lp-title-fs,15px);}
.lp-study-habits .lp-profile-panel>.lp-section{padding:0;border:0;color:inherit;font-weight:600;}
.lp-study-habits .lp-meta,.lp-study-advice-action .lp-meta{white-space:normal;overflow-wrap:anywhere;}
.lp-habit-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,130px),1fr));gap:var(--lp-gap,8px);margin:0;}
.lp-habit-metrics>div{display:grid;align-content:start;gap:3px;padding:8px 10px;background:var(--lp-workspace-muted);border-radius:var(--lp-r-sm);}
.lp-habit-metrics dd{margin:0;font-size:var(--lp-title-fs,15px);font-weight:600;font-variant-numeric:tabular-nums;}
.lp-habit-heading,.lp-habit-summary{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px var(--lp-gap,8px);}
.lp-habit-heading{justify-content:space-between;}
.lp-habit-summary{font-variant-numeric:tabular-nums;}
.lp-study-habits .lp-habit-note{margin:0;line-height:1.5;text-wrap:pretty;}
.lp-study-habits .lp-habit-week{grid-template-columns:repeat(auto-fit,minmax(min(100%,108px),1fr));margin:0;}
.lp-habit-week .lp-week-day{padding:8px;border-radius:var(--lp-r-sm);font-variant-numeric:tabular-nums;}
.lp-habit-week [aria-current="date"]{border-color:var(--lp-workspace-accent,var(--dsw-alias-brand-primary));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent);}
.lp-timetable-day{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:2px 6px;}
.lp-habit-history{display:grid;align-items:start;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:var(--lp-layout-gap,12px);}
.lp-habit-list{margin:0;padding:0;list-style:none;}
.lp-habit-row{display:flex;align-items:center;min-width:0;gap:var(--lp-gap,8px);padding:6px 0;font-variant-numeric:tabular-nums;}
.lp-habit-row+.lp-habit-row{border-block-start:1px solid var(--lp-workspace-line,var(--dsw-alias-border-l2));}
.lp-habit-session{flex:1;min-width:0;overflow-wrap:anywhere;}
.lp-habit-duration{white-space:nowrap;}
.lp-habit-track{flex:1;min-width:16px;background:var(--lp-workspace-muted);height:6px;border-radius:4px;}
.lp-habit-track .lp-bar{height:100%;}
.lp-study-habits .lp-empty{margin:0;min-height:0;white-space:normal;}
.lp-study-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;margin-top:8px;}
/* Mistakes must never be clipped or push the panel sideways. */
.lp-mistake-grid{--lp-mistake-gap:var(--lp-layout-gap,12px);gap:var(--lp-mistake-gap);grid-template-columns:repeat(auto-fit,minmax(max(min(260px,100%),calc((100% + var(--lp-mistake-gap))/var(--lp-mistake-cols,6) - var(--lp-mistake-gap))),1fr));}
.lp-mistake-grid .lp-card{min-width:0;max-width:100%;height:var(--lp-mistake-h,auto);overflow:hidden;}
.lp-mistake-grid .lp-card-title{white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere;line-height:1.45;font-size:var(--lp-mistake-title-fs,15px);}
.lp-mistake-grid .lp-card-meta{white-space:normal;overflow-wrap:anywhere;}
/* Answer and reason have their own size; clamping only applies when the user
   fixes the card height, otherwise the full text stays visible. */
.lp-mistake-grid .lp-mistake-answer{font-size:var(--lp-mistake-answer-fs,13px);white-space:normal;overflow-wrap:anywhere;}
.lp-mistake-grid .lp-mistake-reason{font-size:var(--lp-mistake-reason-fs,12px);white-space:normal;overflow-wrap:anywhere;}
html[data-lp-mistake-fixed="true"] .lp-mistake-grid :is(.lp-mistake-title,.lp-mistake-answer,.lp-mistake-reason){display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;}
html[data-lp-mistake-fixed="true"] .lp-mistake-grid .lp-mistake-title{-webkit-line-clamp:2;}
html[data-lp-mistake-fixed="true"] .lp-mistake-grid .lp-mistake-answer{-webkit-line-clamp:3;}
html[data-lp-mistake-fixed="true"] .lp-mistake-grid .lp-mistake-reason{-webkit-line-clamp:4;}
.lp-body .lp-toolbar .lp-input{min-width:0;}
.lp-external-workspaces .lp-group{margin:0;}
.lp-external-head{flex-wrap:wrap;justify-content:space-between;padding-block:10px;}
.lp-external-head strong{font-size:var(--lp-fs,16px);color:var(--dsw-alias-label-primary);}
.lp-external-folder{justify-content:space-between;flex-wrap:wrap;gap:10px;padding-block:10px;border-bottom:1px solid var(--lp-workspace-line,var(--dsw-alias-border-l2));}
.lp-external-info{display:grid;gap:3px;flex:1 1 240px;min-width:0;}
.lp-external-path{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.lp-external-actions,.lp-external-path-field{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.lp-external-path-field{align-items:end;}
.lp-external-path-field .lp-field{flex:1 1 190px;min-width:0;}
.lp-external-preview{max-block-size:40vh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;padding:12px;border:1px solid var(--lp-workspace-line,var(--dsw-alias-border-l2));border-radius:8px;font-size:var(--lp-meta-fs,12px);}
.lp-page .lp-modal textarea.lp-external-sample{display:block;box-sizing:border-box;width:100%;height:clamp(140px,40vh,430px);padding:12px;white-space:pre-wrap;overflow-wrap:anywhere;overscroll-behavior:contain;font:normal var(--lp-meta-fs,13px)/1.65 ui-monospace,Consolas,monospace;user-select:text;}
.lp-external-sample-status:empty{display:none;}
.lp-external-sample-command{display:flex;align-items:center;flex-wrap:wrap;gap:8px;}
.lp-external-sample-command input.lp-input{flex:1 1 29em;min-width:0;max-width:100%;font:normal var(--lp-meta-fs,13px)/1.5 ui-monospace,Consolas,monospace;user-select:text;}
.lp-external-badge{margin-inline-start:6px;vertical-align:middle;white-space:nowrap;}
.lp-mistake-preview{width:min(760px,100%);max-height:80vh;overflow:auto;}
.lp-mistake-preview .lp-pre-block{margin-top:10px;}
.lp-mistake-preview .lp-pre-body{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6;padding:10px 12px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);}
.lp-mistake-preview .lp-mistake-sources{margin:4px 0 0;padding-inline-start:28px;}
.lp-bar{display:block;height:8px;min-width:2px;border-radius:4px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,transparent);}
.lp-dd{position:relative;display:flex;min-width:0;width:100%;}
.lp-dd-btn{width:100%;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:left;cursor:pointer;}
.lp-dd-value{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.lp-dd-caret{color:var(--dsw-alias-label-secondary);font-size:var(--lp-meta-fs,11px);}
.lp-dd-menu{position:fixed;box-sizing:border-box;z-index:70;max-height:240px;overflow:auto;padding:6px;border-radius:12px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);box-shadow:0 12px 32px rgba(0,0,0,.28);display:flex;flex-direction:column;gap:2px;}
.lp-dd-item{flex:0 0 auto;padding:7px 10px;border:none;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:var(--lp-fs,13px);line-height:1.4;text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.lp-dd-item:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);}
.lp-dd-item[data-active="true"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent);}
/* aria-selected marks the chosen option when the keyboard highlight is elsewhere. */
.lp-dd-item[aria-selected="true"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent);}
.lp-toolbar{display:flex;align-items:center;gap:6px;padding:10px 14px;border-bottom:1px solid var(--dsw-alias-border-l2);flex-wrap:wrap;}
.lp-chip{padding:4px 10px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:var(--lp-tag-fs,12px);cursor:pointer;}
.lp-chip[data-active="true"]{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 18%,transparent);color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-brand-primary);}
.lp-search{padding:6px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;min-width:150px;}
.lp-node{position:relative;}
.lp-row{display:flex;align-items:center;gap:6px;padding:7px 8px;border-radius:6px;position:relative;}
.lp-row:hover{background:var(--dsw-alias-bg-layer-1);background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);}
.lp-row[data-selected="true"]{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent);box-shadow:inset 2px 0 0 var(--dsw-alias-brand-primary);}
.lp-row[data-context="true"]{opacity:.72;}
.lp-row[data-done="true"] .lp-title{opacity:.55;text-decoration:line-through;}
.lp-row[data-drop="before"]{box-shadow:inset 0 2px 0 var(--dsw-alias-brand-primary);}
.lp-row[data-drop="after"]{box-shadow:inset 0 -2px 0 var(--dsw-alias-brand-primary);}
.lp-row[data-drop="inside"]{box-shadow:inset 0 0 0 1px var(--dsw-alias-brand-primary);}
.lp-row[data-dragging="true"]{opacity:.45;}
.lp-ico{width:16px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:var(--lp-meta-fs,11px);flex:none;}
/* Hierarchy is already visible as indentation; colour is reserved for task types. */
.lp-children{margin-left:18px;border-left:1px solid var(--dsw-alias-border-l2);}
.lp-actions{display:flex;gap:2px;opacity:0;transition:opacity .12s;flex:none;}
.lp-row:hover .lp-actions{opacity:1;}
.lp-mini{width:22px;height:22px;border:none;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font:inherit;padding:0;}
.lp-mini:hover{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);color:var(--dsw-alias-label-primary);}
.lp-inline{flex:1;min-width:0;padding:4px 8px;border-radius:6px;border:1px solid var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;}
.lp-progress{font-size:var(--lp-meta-fs,11px);color:var(--dsw-alias-label-secondary);white-space:nowrap;flex:none;}
.lp-fill{flex:1;min-width:8px;align-self:stretch;}
.lp-caret{width:18px;height:18px;border:none;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font:inherit;padding:0;flex:none;}
.lp-caret[data-empty="true"]{cursor:default;opacity:0;}
.lp-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:default;}
.lp-meta{color:var(--dsw-alias-label-secondary);font-size:var(--lp-meta-fs,11px);white-space:nowrap;}
.lp-meta[data-overdue="true"]{color:var(--dsw-alias-state-error-primary);}
.lp-badge{font-size:var(--lp-meta-fs,11px);padding:1px 6px;border-radius:999px;border:1px solid var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary);white-space:nowrap;}
.lp-menu{position:fixed;box-sizing:border-box;z-index:70;overflow:auto;padding:4px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);box-shadow:0 6px 24px rgba(0,0,0,.18);}
.lp-menu button{display:block;width:100%;text-align:left;padding:6px 10px;border:none;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;}
.lp-menu button:hover,.lp-menu button[data-active="true"]{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);}
.lp-tree-row{position:relative;display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;border:1px solid transparent;}
.lp-tree-row:hover{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-border-l2);}
.lp-tree-row[data-done="true"] .lp-title{opacity:.5;text-decoration:line-through;}
.lp-tree-row[data-overdue="true"] .lp-title{color:var(--dsw-alias-state-error-primary);}
.lp-field{display:flex;flex-direction:column;gap:4px;}
.lp-field label{font-size:var(--lp-meta-fs,11px);color:var(--dsw-alias-label-secondary);}
.lp-row2{display:flex;gap:12px;}
.lp-row2 > *{flex:1;min-width:0;}
.lp-deps{max-height:160px;overflow:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:6px;}
.lp-deps label{display:flex;align-items:center;gap:8px;font-size:var(--lp-fs,13px);color:var(--dsw-alias-label-primary);}
.lp-form-section{display:flex;align-items:center;gap:10px;font-size:var(--lp-meta-fs,11px);color:var(--dsw-alias-label-secondary);margin:10px 0 0;}
.lp-settings-body{display:flex;flex-direction:column;gap:8px;max-height:min(70vh,620px);overflow-y:auto;overflow-x:hidden;padding:2px 4px 2px 2px;}
/* Settings never scrolls sideways: rows reflow instead. */
.lp-page .lp-settings .lp-settings-body{width:100%;box-sizing:border-box;}
.lp-page .lp-settings .lp-row2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:10px;align-items:start;}
/* Compact field groups: as many columns as the width allows. */
.lp-page .lp-settings .lp-setting-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:10px 14px;align-items:start;}
.lp-page .lp-settings .lp-setting-grid .lp-field{min-width:0;}
.lp-page .lp-settings .lp-field{min-width:0;}
.lp-page .lp-settings .lp-field label{white-space:normal;overflow-wrap:anywhere;}
.lp-page .lp-settings .lp-toolbar{flex-wrap:wrap;padding:0;border:0;}
.lp-page .lp-settings .lp-input,
.lp-page .lp-settings .lp-select,
.lp-page .lp-settings .lp-search{min-width:0;max-width:100%;width:100%;flex:0 0 auto;box-sizing:border-box;}
/* Only a horizontal row lets an input share space with its neighbours. */
.lp-page .lp-settings .lp-toolbar .lp-input,
.lp-page .lp-settings .lp-toolbar .lp-select,
.lp-page .lp-settings .lp-toolbar .lp-search{flex:1 1 140px;width:auto;}
.lp-page .lp-settings input[type="range"]{flex:1 1 120px;width:auto;}
.lp-page .lp-settings .lp-btn,
.lp-page .lp-settings .lp-btn-ghost{flex:none;white-space:nowrap;}
.lp-page .lp-settings .lp-taglist{flex-wrap:wrap;}
.lp-page .lp-settings .lp-meta{white-space:normal;overflow-wrap:anywhere;}
.lp-page .lp-settings .lp-section{white-space:normal;overflow-wrap:anywhere;}
.lp-page .lp-settings .lp-week{grid-template-columns:repeat(auto-fit,minmax(72px,1fr));}
/* Study panels follow the same surface rule so a background shows through. */
.lp-page .lp-study .lp-input,
.lp-page .lp-study .lp-select,
.lp-page .lp-study .lp-search{background:var(--lp-control-bg,var(--lp-surface-bg,var(--dsw-alias-bg-layer-1))) !important;backdrop-filter:blur(6px);}
/* Planning controls follow the same rule so one background looks consistent. */
.lp-page:not(.lp-study) .lp-input,
.lp-page:not(.lp-study) .lp-select,
.lp-page:not(.lp-study) .lp-search,
.lp-page:not(.lp-study) .lp-dd-btn{background:var(--lp-control-bg,var(--lp-surface-bg,var(--dsw-alias-bg-layer-1))) !important;backdrop-filter:blur(6px);}
.lp-page .lp-study .lp-dd-btn{background:var(--lp-control-bg,var(--lp-surface-bg,var(--dsw-alias-bg-layer-1))) !important;backdrop-filter:blur(6px);}
.lp-page .lp-study .lp-card{background:var(--lp-surface-bg,var(--dsw-alias-bg-layer-1));}
.lp-week{display:grid;grid-template-columns:repeat(7,minmax(64px,1fr));gap:6px;margin:6px 0;}
.lp-week-day{display:flex;flex-direction:column;gap:4px;padding:6px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--lp-r-sm,#6px);}
.lp-week-day .lp-input{width:100%;min-width:0;}
.lp-week-day .lp-week-value{font-size:var(--lp-task-fs,13px);color:var(--dsw-alias-label-primary);}
.lp-form-section::after{content:'';flex:1;height:1px;background:var(--dsw-alias-border-l2);}
.lp-plan{width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);background:var(--lp-surface-bg,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary);font:inherit;line-height:1.6;resize:vertical;}
.lp-empty{color:var(--dsw-alias-label-secondary);padding:24px 0;text-align:center;}
.lp-section{color:var(--dsw-alias-label-secondary);font-size:var(--lp-meta-fs,11px);margin:12px 0 4px;padding:0 0 6px;border-top:none;border-bottom:1px solid var(--dsw-alias-border-l2);font-weight:500;}
.lp-page .lp-tree-row[data-selected="true"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent);box-shadow:inset 2px 0 0 var(--dsw-alias-brand-primary);}
.lp-longterm{margin-top:26px;}
.lp-err{color:var(--dsw-alias-state-error-primary);font-size:var(--lp-fs-sm,12px);margin:8px 0;}
.lp-feedback{color:var(--dsw-alias-brand-primary);margin:8px 0;font-size:var(--lp-fs-sm,12px);}
.lp-notices{position:absolute;right:16px;top:64px;z-index:30;display:flex;flex-direction:column;gap:6px;max-width:min(340px,calc(100% - 32px));}
.lp-notice{display:flex;align-items:center;gap:4px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);box-shadow:0 8px 24px rgba(0,0,0,.18);font-size:var(--lp-fs,13px);}
.lp-notice-dismiss{flex:1;min-width:0;padding:9px 11px;border:0;border-radius:inherit;background:transparent;color:inherit;font:inherit;text-align:start;cursor:pointer;overflow-wrap:anywhere;}
.lp-notice-dismiss:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);}
.lp-notice-undo{flex:none;margin-inline-end:6px;}
.lp-notice-title,.lp-notice-body{display:block;font-size:var(--lp-fs-sm,12px);}
.lp-notice-title{font-weight:600;}
.lp-notice-body{margin-block-start:2px;color:var(--dsw-alias-label-secondary);}
.lp-archive-content{padding:8px 12px 28px;}
.lp-archive-trash{margin-block-start:16px;padding:12px;min-width:0;}
.lp-trash-heading,.lp-trash-row{display:flex;align-items:baseline;flex-wrap:wrap;gap:6px 10px;}
.lp-trash-heading h2{margin:0 auto 0 0;font-size:var(--lp-title-fs,15px);}
.lp-trash-heading .lp-meta{white-space:normal;}
.lp-trash-list{list-style:none;margin:8px 0 0;padding:0;}
.lp-trash-row{padding-block:6px;border-top:1px solid var(--dsw-alias-border-l2);}
.lp-trash-title{flex:1 1 140px;min-width:0;overflow-wrap:anywhere;}
.lp-archive-trash .lp-empty{min-height:0;margin-block:6px;}
.lp-prio{width:3px;align-self:stretch;min-height:14px;border-radius:2px;flex:none;opacity:.9;}
.lp-tag{font-size:var(--lp-tag-fs,12px);padding:0 6px;border-radius:6px;white-space:nowrap;flex:none;}
.lp-taglist{display:flex;flex-wrap:wrap;gap:6px;}
.lp-type{font-size:var(--lp-type-fs,11px);line-height:1.5;padding:0 6px;border-radius:6px;border:1px solid currentColor;opacity:.9;white-space:nowrap;flex:none;}
.lp-filters{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px var(--lp-pad);border-bottom:1px solid var(--dsw-alias-border-l2);}
.lp-filters .lp-dd{width:150px;flex:none;}
.lp-group{margin-top:6px;}
.lp-group-toggle{cursor:pointer;user-select:none;}
.lp-group-add{margin-left:auto;width:22px;height:22px;padding:0;font-size:14px;line-height:1;display:inline-flex;align-items:center;justify-content:center;opacity:.65;}
.lp-group-toggle:hover .lp-group-add{opacity:1;}
.lp-caret{display:inline-block;width:12px;text-align:center;font-size:10px;transition:transform .15s ease;}
.lp-caret[data-open="false"]{transform:rotate(-90deg);}
.lp-group-head{display:flex;align-items:center;gap:6px;font-size:var(--lp-type-fs,11px);color:var(--dsw-alias-label-secondary);padding:6px 8px;border-bottom:1px solid var(--dsw-alias-border-l2);}
.lp-group-dot{width:9px;height:9px;border-radius:50%;flex:none;}
.lp-swatch-panel{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:8px;}
.lp-swatch{width:18px;height:18px;border-radius:5px;border:1px solid var(--dsw-alias-border-l2);cursor:pointer;padding:0;}
.lp-swatch[data-active="true"]{outline:2px solid var(--dsw-alias-label-primary);outline-offset:1px;}
.lp-cell[data-priority="low"]:not([data-selected="true"]){background:color-mix(in srgb,var(--lp-tone-low) 12%,transparent);}
.lp-cell[data-priority="medium"]:not([data-selected="true"]){background:color-mix(in srgb,var(--lp-tone-medium) 12%,transparent);}
.lp-cell[data-priority="high"]:not([data-selected="true"]){background:color-mix(in srgb,var(--lp-tone-high) 12%,transparent);}
.lp-cell[data-priority="highest"]:not([data-selected="true"]){background:color-mix(in srgb,var(--lp-tone-highest) 14%,transparent);}
.lp-modal.lp-confirm-modal{box-sizing:border-box;width:min(380px,100%);}
.lp-pop-list{font-size:var(--lp-fs-sm,12px);color:var(--dsw-alias-label-secondary);max-height:180px;overflow:auto;display:flex;flex-direction:column;gap:2px;}
.lp-pop-actions{display:flex;justify-content:flex-end;gap:6px;}
.lp-card{border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:8px;background:var(--lp-surface-bg,var(--dsw-alias-bg-layer-1));cursor:pointer;display:flex;flex-direction:column;gap:4px;align-items:flex-start;}
.lp-card:hover{border-color:var(--dsw-alias-brand-primary);}
.lp-card[data-done="true"]{opacity:.6;}
.lp-card-title{font-size:var(--lp-task-fs,13px);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.lp-card-meta{display:flex;gap:8px;align-items:center;color:var(--dsw-alias-label-secondary);font-size:var(--lp-meta-fs,11px);}
.lp-card-prio{font-variant-numeric:tabular-nums;font-weight:600;min-width:22px;flex:none;}
.lp-switch{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 8px;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:var(--lp-meta-fs,11px);cursor:pointer;white-space:nowrap;}
.lp-switch:hover{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);}
.lp-switch[data-on="true"]{color:var(--dsw-alias-brand-primary);}
.lp-switch-track{position:relative;display:inline-block;width:28px;height:16px;border-radius:999px;background:var(--dsw-alias-state-idle-primary);transition:background .15s ease;}
.lp-switch-knob{position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:var(--dsw-alias-bg-base);transition:transform .15s ease;}
.lp-switch[data-on="true"] .lp-switch-track{background:var(--dsw-alias-brand-primary);}
.lp-switch[data-on="true"] .lp-switch-knob{transform:translateX(12px);}
.lp-switch-state{min-width:1em;line-height:1;}
/* The label keeps the switch's own 11px scale so the header control never grows. */
.lp-switch-label{font-size:var(--lp-meta-fs,11px);white-space:nowrap;}
/* Per-area font tokens: each block of the calendar page follows its own setting. */
.lp-tab{font-size:var(--lp-tab-fs,13px);}
.lp-cal-title{font-size:var(--lp-title-fs,15px);}
.lp-cal-sticky,.lp-cell,.lp-weekcell{font-size:var(--lp-cal-fs,12px);}
.lp-tree-row,.lp-row,.lp-card,.lp-plan{font-size:var(--lp-task-fs,13px);}
.lp-type{font-size:var(--lp-type-fs,11px);}
.lp-tag,.lp-chip{font-size:var(--lp-tag-fs,12px);}
.lp-meta{font-size:var(--lp-meta-fs,11px);}
.lp-chip{height:var(--lp-tag-h,22px);display:inline-flex;align-items:center;}
/* Default boolean control: oval slider, right aligned in its row. */
.lp-switch-row{display:flex;align-items:center;justify-content:space-between;gap:12px;}
/* A switch that follows its label on the same line. */
.lp-switch-inline{display:inline-flex;align-items:center;gap:8px;}
.lp-switch-inline label{white-space:nowrap;}
.lp-toggle{flex:none;display:inline-flex;align-items:center;justify-content:flex-end;padding:0;border:0;background:transparent;cursor:pointer;}
/* Off state needs a visible groove: a plain layer colour disappears on dark pages. */
.lp-toggle-track{position:relative;width:42px;height:24px;border-radius:999px;background:color-mix(in srgb, var(--dsw-alias-label-primary) 30%, transparent);box-shadow:inset 0 0 0 1.5px color-mix(in srgb, var(--dsw-alias-label-primary) 45%, transparent);transition:background .18s ease,box-shadow .18s ease;}
.lp-toggle-knob{position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 2px 5px rgba(0,0,0,.5),0 0 0 1px rgba(0,0,0,.22);transition:transform .18s ease;}
.lp-toggle[data-on="true"] .lp-toggle-track{background:var(--dsw-alias-brand-primary);box-shadow:inset 0 0 0 1.5px color-mix(in srgb, var(--dsw-alias-brand-primary) 70%, #000);}
.lp-toggle[data-on="true"] .lp-toggle-knob{transform:translateX(18px);}
.lp-toggle:hover .lp-toggle-track{box-shadow:inset 0 0 0 1.5px color-mix(in srgb, var(--dsw-alias-label-primary) 65%, transparent);}
.lp-toggle[disabled]{opacity:.5;cursor:default;}
/* --- polish pass: one type/spacing scale, consistent controls --- */
.lp-page{--lp-tone-low:#60a5fa;--lp-tone-medium:#34d399;--lp-tone-high:#fbbf24;--lp-tone-highest:#f87171;--lp-fs-sm:12px;--lp-fs:13px;--lp-fs-lg:15px;--lp-h:28px;--lp-r-sm:6px;--lp-r:8px;--lp-r-lg:12px;--lp-gap:8px;--lp-pad:14px;--lp-row:30px;--lp-cal-fs:12px;--lp-task-fs:13px;--lp-tag-fs:12px;--lp-title-fs:15px;--lp-type-fs:11px;--lp-meta-fs:11px;--lp-tab-fs:13px;--lp-tag-h:22px;--lp-cal-h:420px;background-image:var(--lp-bg-fade,none),var(--lp-bg-overlay,none),var(--lp-bg-image,none);background-size:cover,cover,var(--lp-bg-size,cover);background-position:center,center,var(--lp-bg-pos,center);background-repeat:no-repeat;font-size:var(--lp-fs,13px);line-height:1.5;}
.lp-page .lp-head{padding:10px var(--lp-pad);gap:10px;flex-wrap:nowrap;}
.lp-page .lp-tabs{gap:2px;overflow-x:auto;overflow-y:hidden;scrollbar-width:thin;scrollbar-color:var(--dsw-alias-border-l2) transparent;min-width:0;align-items:center;padding-block:2px;}
.lp-page .lp-tabs::-webkit-scrollbar{height:6px;}
.lp-page .lp-tabs::-webkit-scrollbar-thumb{background:var(--dsw-alias-border-l2);border-radius:999px;}
.lp-page .lp-tabs::-webkit-scrollbar-track{background:transparent;}
/* The settings dialog keeps a fixed 13px tab size and wraps instead of scrolling:
   settings tabs must not follow the panel's --lp-tab-fs, so 13px stays literal. */
.lp-page .lp-modal .lp-tabs{flex-wrap:wrap;overflow:visible;gap:6px;padding-block:0;}
.lp-page .lp-modal .lp-tab{height:auto;min-height:28px;font-size:13px;padding:6px 12px;line-height:1.25;}
.lp-page .lp-tab{flex:none;white-space:nowrap;}
.lp-page .lp-head > .lp-btn-ghost{flex:none;}
.lp-page .lp-tab{height:auto;min-height:calc(var(--lp-tab-fs,13px) + 16px);padding:4px 12px;border-radius:var(--lp-r);font-size:var(--lp-tab-fs,13px);line-height:1.3;display:inline-flex;align-items:center;justify-content:center;transition:background .12s ease,color .12s ease,border-color .12s ease;}
.lp-page .lp-body{padding:var(--lp-pad);}
.lp-page .lp-btn,.lp-page .lp-btn-ghost,.lp-page .lp-input,.lp-page .lp-select,.lp-page .lp-search,.lp-page .lp-dd-btn{box-sizing:border-box;font-size:var(--lp-fs);line-height:1.25;transition:background .12s ease,border-color .12s ease,color .12s ease;}
.lp-page .lp-btn,.lp-page .lp-btn-ghost{display:inline-flex;align-items:center;justify-content:center;height:var(--lp-h);padding:0 12px;border-radius:var(--lp-r);white-space:nowrap;}
.lp-page .lp-input,.lp-page .lp-select,.lp-page .lp-search{min-height:var(--lp-h);padding:5px 10px;border-radius:var(--lp-r);}
.lp-page .lp-dd-btn{min-height:var(--lp-h);padding:5px 10px;border-radius:var(--lp-r);}
.lp-page .lp-search{min-width:180px;}
.lp-page .lp-toolbar{gap:var(--lp-gap);padding:8px var(--lp-pad);}
.lp-page .lp-chip{height:var(--lp-tag-h,22px);padding:0 10px;line-height:1;font-size:var(--lp-tag-fs,12px);transition:background .12s ease,border-color .12s ease,color .12s ease;}
.lp-page .lp-row .lp-title,.lp-page .lp-tree-row .lp-title{font-size:var(--lp-task-fs,13px);}
.lp-page .lp-cal-scroll{font-size:var(--lp-cal-fs,12px);}
.lp-page .lp-badge{font-size:var(--lp-meta-fs,11px);}
.lp-page .lp-row,.lp-page .lp-tree-row{min-height:var(--lp-row);padding:4px 8px;gap:var(--lp-gap);border-radius:var(--lp-r-sm);transition:background .12s ease;}
.lp-page .lp-actions:focus-within{opacity:1;}
.lp-page .lp-ico{font-size:var(--lp-fs);}
.lp-page .lp-meta{font-size:var(--lp-meta-fs,11px);}
.lp-page .lp-empty{display:flex;align-items:center;justify-content:center;min-height:180px;padding:24px;font-size:var(--lp-fs);}
.lp-page .lp-section{margin:12px 0 4px;padding:0 0 6px;font-size:var(--lp-meta-fs,11px);}
.lp-page .lp-card{padding:10px;border-radius:var(--lp-r);gap:6px;transition:border-color .12s ease;}
.lp-page .lp-notices{top:56px;gap:8px;}
.lp-page .lp-notice{border-radius:var(--lp-r);}
.lp-page .lp-menu{padding:5px;border-radius:var(--lp-r-lg);}
.lp-page .lp-menu button{padding:6px 10px;border-radius:var(--lp-r-sm);font-size:var(--lp-fs);}
.lp-page .lp-dd-menu{padding:5px;border-radius:var(--lp-r-lg);}
.lp-page .lp-cal-bar{padding:10px var(--lp-pad);}
.lp-page *::-webkit-scrollbar{width:10px;height:10px;}
.lp-page *::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent);border-radius:999px;border:3px solid transparent;background-clip:padding-box;}
.lp-page *::-webkit-scrollbar-track{background:transparent;}
.lp-page .lp-tab[data-active="true"]{background:color-mix(in srgb,var(--lp-accent,var(--dsw-alias-brand-primary)) 18%,transparent);color:var(--dsw-alias-label-primary);border-color:var(--lp-accent,var(--dsw-alias-brand-primary));} 
.lp-page .lp-row[data-done="true"] .lp-ico,.lp-page .lp-tree-row[data-done="true"] .lp-ico{color:var(--dsw-alias-state-success-primary);}
.lp-page .lp-row[data-done="true"] .lp-prio{opacity:.35;}
.lp-page{font-family:var(--lp-font-family,inherit);}
.lp-page .lp-head{padding-inline:var(--lp-content-pad,16px);}
.lp-page .lp-body{padding:var(--lp-content-pad,16px);}
.lp-page .lp-week-day{font-size:var(--lp-cal-fs,13px);}
.lp-page .lp-btn{color:var(--lp-accent-ink,var(--dsw-alias-bg-base));}
.lp-page .lp-cell-title{line-height:1.25;}
.lp-cal-scroll[data-layout="split"]{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(270px,1fr);gap:var(--lp-layout-gap,12px);align-items:start;align-content:start;padding:var(--lp-content-pad,16px);box-sizing:border-box;}
.lp-cal-scroll[data-layout="split"] .lp-cal-sticky{position:relative;top:auto;margin:0;min-width:0;}
.lp-cal-scroll[data-layout="split"] .lp-cal-title{order:-1;margin-inline-end:auto;}
.lp-cal-scroll[data-layout="split"] .lp-cal-bar{flex-wrap:wrap;row-gap:4px;}
.lp-cal-scroll[data-layout="split"] .lp-cal-side{flex:0 0 auto;}
.lp-cal-scroll[data-layout="split"] .lp-day{min-width:0;padding:var(--lp-content-pad,16px);border:1px solid var(--lp-clawd-outline,var(--dsw-alias-border-l2));border-radius:var(--lp-r-lg);background:var(--lp-clawd-card,var(--lp-surface-bg));}
.lp-cal-scroll[data-layout="split"] .lp-day-title{flex-wrap:wrap;}
.lp-cal-scroll[data-layout="split"] .lp-cal-lunar{flex-basis:100%;}
.lp-cal-scroll[data-layout="split"] .lp-add{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;}
.lp-cal-scroll[data-layout="split"] .lp-add .lp-input{min-width:0;}
.lp-cal-scroll[data-layout="split"] .lp-empty,
.lp-page .lp-study-today-primary .lp-empty{min-height:104px;padding:16px;border-radius:var(--lp-r);background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);}
.lp-page .lp-study-today{container-type:inline-size;display:grid;align-content:start;gap:var(--lp-layout-gap,12px);}
.lp-study-today-head{display:flex;justify-content:space-between;align-items:center;gap:var(--lp-layout-gap,12px);}
.lp-study-today-head h2{margin:0;font-size:var(--lp-title-fs,24px);}
.lp-study-today-head small{margin-inline-start:.4em;color:var(--dsw-alias-label-secondary);font-size:var(--lp-meta-fs,14px);font-weight:400;}
.lp-study-today-grid,.lp-study-today-review{display:grid;min-width:0;gap:var(--lp-layout-gap,12px);}
.lp-study-today-grid{grid-template-columns:minmax(0,1fr);align-items:stretch;}
@container (min-width: 740px){
  .lp-study-today-grid{grid-template-columns:var(--lp-study-today-cols,minmax(0,1fr));}
}
.lp-page .lp-study-today .lp-card,.lp-page .lp-study-planner .lp-card{padding:var(--lp-layout-gap,12px);border-radius:var(--lp-r-lg);}
.lp-page .lp-study-today .lp-card-title,.lp-study-today-card-title strong,.lp-study-advice strong{font-size:var(--lp-title-fs,15px);}
.lp-study-today-card-title{display:flex;justify-content:space-between;align-items:baseline;gap:8px;}
.lp-study-advice summary{cursor:pointer;}
.lp-study-advice summary .lp-meta{margin-inline-start:.8em;}
.lp-advice-excerpt{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary);font-size:var(--lp-meta-fs,14px);}
.lp-study-advice details[open] .lp-advice-excerpt{display:none;}
.lp-study-advice-action{display:flex;flex-wrap:wrap;align-items:center;gap:var(--lp-gap,8px);margin-block-start:8px;}
.lp-advice-copy{margin-block-start:8px;overflow-wrap:anywhere;line-height:1.65;}
.lp-advice-copy :is(p,li){white-space:pre-wrap;}
.lp-advice-copy :is(p,ul,ol,blockquote,pre,h3,h4,h5,h6){margin:0 0 8px;}
.lp-advice-copy > :last-child,.lp-advice-copy li > :last-child{margin-block-end:0;}
.lp-advice-copy :is(ul,ol){padding-inline-start:1.5em;}
.lp-advice-copy li+li{margin-block-start:4px;}
.lp-advice-copy blockquote{margin-inline:0;padding-inline-start:12px;border-inline-start:2px solid var(--lp-workspace-line);}
.lp-advice-copy :is(code,pre){background:var(--lp-workspace-muted);border-radius:var(--lp-r-sm);}
.lp-advice-copy code{padding-inline:.25em;}
.lp-advice-copy pre{padding:8px 10px;white-space:pre-wrap;}
.lp-advice-copy pre code{padding:0;}
.lp-advice-copy a{color:var(--lp-workspace-accent);text-decoration:underline;}
.lp-advice-copy hr{border:0;border-block-start:1px solid var(--lp-workspace-line);margin:10px 0;}
.lp-page .lp-study-planner{container-type:inline-size;gap:var(--lp-layout-gap,12px);align-content:start;}
.lp-study-create-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;}
@container (min-width: 700px){
  .lp-study-planner-grid{grid-template-columns:var(--lp-study-plan-cols,repeat(2,minmax(0,1fr)));}
}
.lp-page .lp-study-planner .lp-empty{min-height:96px;margin:0;}
.lp-study-section-head{min-height:var(--lp-row);flex-wrap:wrap;}
.lp-study-section-head h3{overflow-wrap:anywhere;}
.lp-study-section-count{display:inline-grid;place-items:center;min-width:1.9em;padding:2px 5px;border-radius:var(--lp-r-sm);background:color-mix(in srgb,var(--lp-accent,var(--dsw-alias-brand-primary)) 9%,transparent);color:var(--dsw-alias-label-secondary);font:500 var(--lp-meta-fs,13px)/1.5 system-ui,sans-serif;font-variant-numeric:tabular-nums;}
.lp-study-lane-meta{min-height:1lh;}
.lp-study-branch{margin-block:4px;}
.lp-study-branch-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 8px;}
.lp-study-branch-toggle{display:flex;align-items:center;gap:8px;min-width:0;text-align:left;}
.lp-study-branch-toggle .lp-title{overflow-wrap:anywhere;white-space:normal;}
.lp-study-branch-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:4px 6px;}
.lp-study-branch-head .lp-study-branch-actions{opacity:0;}
.lp-study-branch-head:hover .lp-study-branch-actions,.lp-study-branch-head:focus-within .lp-study-branch-actions{opacity:1;}
@media(hover:none){.lp-study-branch-head .lp-study-branch-actions{opacity:1;}}
.lp-study-branch-children{margin-inline-start:14px;}
.lp-study-lane-spacer{display:none;}
@container (min-width: 700px){
  .lp-study-lane-spacer{display:var(--lp-study-plan-spacer,block);}
}
.lp-settings-color{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;}
.lp-settings-color .lp-input{width:100%;min-width:0;padding:4px;height:34px;}
.lp-settings-preview{position:absolute;z-index:39;inset:auto 20px 20px auto;padding:6px;border-radius:var(--lp-r);background:var(--lp-modal-bg,var(--dsw-alias-bg-base));box-shadow:0 4px 18px #0003;}
.lp-settings-background+.lp-settings-background{border-top:1px solid var(--dsw-alias-border-l2);padding-top:12px;}
.lp-settings-group .lp-field>span:first-child{display:block;min-height:1lh;}
.lp-settings-group .lp-field>.lp-input,.lp-settings-group .lp-field>.lp-select{min-width:0;width:100%;}
.lp-conversations-page>p:first-child{margin-block:0 14px;}
.lp-conversations-list{display:grid;gap:12px;}
.lp-conversations-heading,.lp-conversations-rename,.lp-conversations-scopes{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;}
.lp-conversations-scopes{border:0;padding:8px 0 0;margin:0;}
.lp-conversations-scopes label{display:inline-flex;align-items:center;gap:5px;}
@media (prefers-reduced-motion: reduce){.lp-page *{transition:none !important;}}
`;

// The stylesheet must exist for every panel, not only while the planning
// panel happens to be mounted, so it is attached to the document once.
if (typeof document !== 'undefined' && !document.getElementById('life-planner-styles')) {
  const sheet = document.createElement('style');
  sheet.id = 'life-planner-styles';
  sheet.textContent = CSS;
  document.head.appendChild(sheet);
}

// ---- skins.js ----
// Skins use their own stylesheet. The saved appearance stays independent.
const LP_SKIN_STORAGE = 'lpSkin';
const LP_SKIN_CHOICE = 'lpSkinChoice.v1';
let selectedSkin;
let selectedSkinChoice;
let skinPreferenceChanged = false;

const SKINS = {
  default: { label: '默认' },
  clawd: { label: 'Clawd' },
  compact: {
    label: '紧凑',
    values: {
      '--lp-fs': '12px',
      '--lp-fs-lg': '13px',
      '--lp-fs-sm': '11px',
      '--lp-h': '24px',
      '--lp-row': '26px',
      '--lp-pad': '12px',
      '--lp-gap': '6px',
      '--lp-r': '6px',
      '--lp-r-sm': '4px',
      '--lp-r-lg': '10px',
    },
  },
  large: {
    label: '大字',
    values: {
      '--lp-fs': '14px',
      '--lp-fs-lg': '16px',
      '--lp-fs-sm': '12px',
      '--lp-h': '32px',
      '--lp-row': '34px',
      '--lp-pad': '20px',
      '--lp-gap': '10px',
      '--lp-r': '10px',
      '--lp-r-sm': '6px',
      '--lp-r-lg': '16px',
    },
  },
};

const CLAWD_CSS = `
html[data-lp-skin="clawd"] .lp-page {
  --lp-clawd-base-accent: #a35039;
  --lp-clawd-surface: #fff3e8;
  --lp-clawd-accent: var(--lp-accent, var(--lp-clawd-base-accent));
  --lp-clawd-on-accent: var(--lp-accent-ink, #fff9f3);
  --lp-clawd-outline: color-mix(in srgb, var(--lp-clawd-accent) 22%, var(--dsw-alias-border-l2));
  --lp-clawd-tint: color-mix(in srgb, var(--lp-clawd-accent) 13%, transparent);
  --lp-surface-base: color-mix(in srgb, var(--lp-clawd-surface) 22%, var(--dsw-alias-bg-base));
  --lp-clawd-card: var(--lp-surface-bg, var(--lp-surface-base));
  --lp-preset-page-bg: color-mix(in srgb, var(--lp-clawd-surface) 28%, var(--dsw-alias-bg-base));
  --dsw-alias-brand-primary: var(--lp-clawd-accent);
  --lp-r: 9px;
  --lp-r-lg: 13px;
}
html[data-lp-skin="clawd"] .lp-page[data-scheme="dark"] {
  --lp-clawd-base-accent: #f29b78;
  --lp-clawd-surface: #342620;
  --lp-clawd-on-accent: var(--lp-accent-ink, #2b1812);
}
html[data-lp-skin="clawd"] .lp-page .lp-head {
  border-color: var(--lp-clawd-outline);
  background: color-mix(in srgb, var(--lp-clawd-surface) 84%, transparent);
  gap: 8px;
  padding-block: 8px;
}
html[data-lp-skin="clawd"] .lp-page .lp-head .lp-tab {
  min-height: 31px;
  padding-inline: 11px;
}
html[data-lp-skin="clawd"] .lp-page .lp-grid {
  gap: 4px;
  padding: 0 10px 10px;
}
html[data-lp-skin="clawd"] .lp-page .lp-cell {
  border: 1px solid var(--lp-clawd-outline);
  border-radius: var(--lp-r);
}
html[data-lp-skin="clawd"] .lp-page .lp-cell[data-weekend="true"]:not([data-selected="true"]) {
  background: color-mix(in srgb, var(--lp-clawd-surface) 56%, transparent);
}
html[data-lp-skin="clawd"] .lp-page .lp-cell[data-dim="true"] {
  border-color: color-mix(in srgb, var(--lp-clawd-outline) 55%, transparent);
}
html[data-lp-skin="clawd"] .lp-page .lp-tab[data-active="true"],
html[data-lp-skin="clawd"] .lp-page .lp-settings-nav-button[aria-current="page"],
html[data-lp-skin="clawd"] .lp-page .lp-cell[data-selected="true"],
html[data-lp-skin="clawd"] .lp-page .lp-weekcell[data-selected="true"] {
  background: var(--lp-clawd-tint);
  border-color: var(--lp-clawd-outline);
}
html[data-lp-skin="clawd"] .lp-page :is(.lp-cal-sticky, .lp-card, .lp-col-head, .lp-weather-details > div, .lp-settings-group) {
  border-color: var(--lp-clawd-outline);
  background: var(--lp-clawd-card);
}
html[data-lp-skin="clawd"] .lp-page[data-scheme="light"] .lp-backdrop:has(> .lp-settings) {
  background: rgba(24, 17, 13, 0.36);
}
html[data-lp-skin="clawd"] .lp-page :is(.lp-cal-bar, .lp-group-head, .lp-settings-nav) {
  border-color: var(--lp-clawd-outline);
}
html[data-lp-skin="clawd"] .lp-page .lp-cell[data-today="true"] {
  box-shadow: inset 0 0 0 1px var(--lp-clawd-accent);
}
html[data-lp-skin="clawd"] .lp-page .lp-cell[data-today="true"] .lp-num {
  padding-inline: .34em;
  border-radius: 6px;
  background: var(--lp-clawd-accent);
  color: var(--lp-clawd-on-accent);
}
html[data-lp-skin="clawd"] .lp-page .lp-btn {
  color: var(--lp-clawd-on-accent);
  background: var(--lp-clawd-accent);
  border-color: var(--lp-clawd-accent);
}
`;

function currentSkin() {
  if (selectedSkin) return selectedSkin;
  try {
    const name = localStorage.getItem(LP_SKIN_STORAGE) || 'default';
    return Object.hasOwn(SKINS, name) ? name : 'default';
  } catch {
    return 'default';
  }
}

function currentSkinChoice() {
  if (selectedSkinChoice) return selectedSkinChoice;
  try {
    const choice = localStorage.getItem(LP_SKIN_CHOICE);
    if (choice?.startsWith('user:') && choice.length > 5) return choice;
    if (choice?.startsWith('builtin:') && Object.hasOwn(SKINS, choice.slice(8))) return choice;
  } catch {}
  return `builtin:${currentSkin()}`;
}

function rememberSkinChoice(choice) {
  selectedSkinChoice = choice;
  try { localStorage.setItem(LP_SKIN_CHOICE, choice); } catch {}
}

function applySkin(name) {
  selectedSkin = Object.hasOwn(SKINS, name) ? name : 'default';
  if (typeof document === 'undefined') return selectedSkin;
  const skin = SKINS[selectedSkin];
  // Tokens live on `.lp-page`, so the override sheet must target it as well;
  // setting them on <html> would be shadowed by the page's own declarations.
  let sheet = document.getElementById('life-planner-skin');
  if (!sheet) {
    sheet = document.createElement('style');
    sheet.id = 'life-planner-skin';
    document.head.appendChild(sheet);
  }
  const body = Object.entries(skin.values || {})
    .map(([key, value]) => `${key}:${value};`)
    .join('');
  sheet.textContent = selectedSkin === 'clawd' ? CLAWD_CSS : body ? `.lp-page{${body}}` : '';
  document.documentElement.dataset.lpSkin = selectedSkin;
  try {
    localStorage.setItem(LP_SKIN_STORAGE, selectedSkin);
  } catch {
    // Storage may be unavailable; the skin still applies for this session.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('lp-skin-change'));
  return selectedSkin;
}

function restoreHostSkin(name, choice, force = false) {
  if ((!force && skinPreferenceChanged) || !Object.hasOwn(SKINS, name)) return;
  const builtin = `builtin:${name}`;
  const saved = typeof choice === 'string' && choice.startsWith('user:') && Object.hasOwn(userSkins(), choice.slice(5));
  const selected = saved ? choice : builtin;
  rememberSkinChoice(selected);
  applySkin(profileForSkin(selected).skin);
}

function saveActiveSkin() {
  skinPreferenceChanged = true;
  const activeSkin = currentSkin();
  const skinChoice = currentSkinChoice();
  const saving = flushAppearanceSave({ activeSkin, skinChoice });
  skinSelectionSave = saving;
  return saving.finally(() => { if (skinSelectionSave === saving) skinSelectionSave = null; });
}

// ---- appearance.js ----
// Appearance model: fonts, sizes, per-area accents, backgrounds and skins.
const APPEARANCE_KEY = 'lpAppearance.v1';
const SKIN_BACKGROUNDS_KEY = 'lpSkinBackgrounds.v1';
const SKIN_PROFILES_KEY = 'lpSkinProfiles.v2';
const DEFAULT_SKIN_CHOICE = 'builtin:default';
const APPEARANCE_AREAS = ['planning', 'study'];

function initializePlannerAppearance() {
  const initial = loadAppearance();
  applyAppearance(initial, { persist: false });
  const warm = () => currentAppearance() === initial && hydrateBackgrounds(initial, ['planning'])
    .then(() => {
      if (currentAppearance() === initial) return hydrateBackgrounds(initial, ['study']);
    })
    .catch(() => {});
  const storedAppearance = api('ui')
    .then((ui) => {
      if (!ui) return;
      setHostUi(ui);
      restoreHostSkin(ui.activeSkin, ui.skinChoice);
      const merged = loadAppearance();
      applyAppearance(merged, { persist: false });
      hydrateBackgrounds(merged).catch(() => {});
    })
    .catch(() => {});
  const syncBackgrounds = () => storedAppearance.then(() => api('background.info'))
    .then((info) => {
      if (!info) return;
      setLegacyBackgroundAssets({
        planning: info.assets?.planning || info.planning,
        study: info.assets?.study || info.study,
      });
      migrateSkinProfiles();
      const next = loadAppearance();
      applyAppearance(next, { persist: false });
      hydrateBackgrounds(next).catch(() => {});
    })
    .catch(() => {});
  setTimeout(syncBackgrounds, 50);
  setTimeout(syncBackgrounds, 900);
  if (typeof requestIdleCallback === 'function') requestIdleCallback(warm, { timeout: 1500 });
  else setTimeout(warm, 200);
}

// The artwork ships with the plugin, so every install starts with a background.
const BUILTIN_BACKGROUND_URL = '/life-planner/api/background?area=default&v=1'

const APPEARANCE_DEFAULTS = {
  // Ordered like the calendar page: tabs → titles → calendar → task rows →
  // type → tags → supporting text → mistake cards → everything else.
  font: {
    base: 16,
    tab: 24,
    title: 24,
    calendar: 18,
    task: 20,
    type: 20,
    tag: 20,
    meta: 16,
    mistakeTitle: 26,
    mistakeAnswer: 22,
    mistakeReason: 24,
  },
  // Mistake cards: 0 columns = as many as fit; 0 height = grow with the text.
  size: { calendarHeight: 580, mistakeColumns: 2, mistakeHeight: 0 },
  layout: { calendar: 'stacked', studyToday: 'stacked', studyPlan: 'auto', spacing: 'standard', fontFamily: 'system' },
  accent: { planning: '', study: '' },
  // How see-through the panels over a background image are: 0.15 = 15%.
  surface: 0.15,
  background: {
    planning: {
      mode: 'image',
      color: '#1b1e24',
      // Bundled artwork: served by the host, works for every install.
      imageUrl: BUILTIN_BACKGROUND_URL,
      opacity: 0.35,
      mask: { on: false, side: 'left', width: 25, strength: 0.35 },
    },
    study: {
      mode: 'image',
      color: '#1b1e24',
      imageUrl: BUILTIN_BACKGROUND_URL,
      opacity: 0.35,
      mask: { on: false, side: 'left', width: 25, strength: 0.6 },
    },
  },
};


// The shell changes port on every launch, so localStorage is only a paint
// cache: the durable copy of appearance and skins lives in the host database.
let HOST_UI = null;
let legacyBackgroundAssets = {};
let localSkinProfiles = {};
let changedSkinProfiles = {};
let skinSelectionSave = null;

function watchSharedAppearance() {
  let active = true;
  let loading = false;
  const hasEdits = () => Boolean(hostSaveTimer || skinSelectionSave || Object.keys(changedSkinProfiles).length);
  const refresh = async () => {
    if (loading || hasEdits() || document.visibilityState === 'hidden') return;
    loading = true;
    try {
      if (!(await api('local.status')).shared || !active) return;
      const ui = await api('ui', undefined, { fresh: true });
      if (!ui || !active || hasEdits() || JSON.stringify(ui) === JSON.stringify(HOST_UI)) return;
      const local = cachedAppearanceValue(SKIN_PROFILES_KEY);
      if (ui.skinProfiles) {
        localSkinProfiles = {};
        try { localStorage.setItem(SKIN_PROFILES_KEY, JSON.stringify(ui.skinProfiles)); } catch {}
      } else if (Object.keys(local).length) {
        // Old hosts may supply only the legacy fields. The migration reads them once.
        localSkinProfiles = local;
      }
      setHostUi(ui);
      restoreHostSkin(ui.activeSkin, ui.skinChoice, true);
      const next = loadAppearance();
      applyAppearance(next, { persist: false });
      await hydrateBackgrounds(next);
    } catch {
      // A disconnected peer leaves the last usable appearance in place.
    } finally { loading = false; }
  };
  const timer = setInterval(refresh, 15000);
  document.addEventListener('visibilitychange', refresh);
  return () => {
    active = false;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', refresh);
  };
}

function setHostUi(ui) {
  HOST_UI = ui && typeof ui === 'object' ? ui : null;
}

function setLegacyBackgroundAssets(assets) {
  legacyBackgroundAssets = assets || {};
}

let hostSaveTimer = null;
let hostAppearanceSave = Promise.resolve();

function scheduleHostSave() {
  clearTimeout(hostSaveTimer);
  hostSaveTimer = setTimeout(() => {
    flushAppearanceSave().catch(() => {});
  }, 240);
}

function flushAppearanceSave(selection) {
  clearTimeout(hostSaveTimer);
  hostSaveTimer = null;
  hostAppearanceSave = hostAppearanceSave.catch(() => {}).then(async () => {
    const profiles = changedSkinProfiles;
    const hasProfiles = Object.keys(profiles).length > 0;
    if (!selection && !hasProfiles) return;
    await api('ui.save', { ...selection, ...(hasProfiles ? { skinProfiles: profiles } : {}) });
    if (HOST_UI && hasProfiles) HOST_UI.skinProfiles = { ...HOST_UI.skinProfiles, ...profiles };
    for (const [choice, profile] of Object.entries(profiles)) {
      if (changedSkinProfiles[choice] !== profile) continue;
      const next = { ...changedSkinProfiles };
      delete next[choice];
      changedSkinProfiles = next;
    }
  });
  return hostAppearanceSave;
}

function cloneAppearance(value) {
  return JSON.parse(JSON.stringify(value));
}

function cachedAppearanceValue(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}');
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {
    // A corrupt cache must not prevent the host copy from loading.
  }
  return {};
}

function skinProfiles() {
  return { ...cachedAppearanceValue(SKIN_PROFILES_KEY), ...HOST_UI?.skinProfiles, ...localSkinProfiles };
}

function legacyImageArea(value) {
  if (!value) return '';
  try {
    const url = new URL(value, 'http://dsh.internal/');
    const area = url.searchParams.get('area');
    if (url.pathname === '/life-planner/api/background' && APPEARANCE_AREAS.includes(area)) return area;
  } catch {}
  return '';
}

const APPEARANCE_LIMITS = {
  calendarHeight: [0, 1600], mistakeColumns: [0, 6], mistakeHeight: [0, 1200],
};
const APPEARANCE_LAYOUTS = {
  calendar: ['auto', 'stacked'], studyToday: ['auto', 'stacked'], studyPlan: ['auto', 'stacked'],
  spacing: ['compact', 'standard', 'roomy'], fontFamily: ['system', 'serif'],
};

function skinDefaults(skin) {
  const appearance = cloneAppearance(APPEARANCE_DEFAULTS);
  if (skin === 'clawd') {
    appearance.layout = { ...appearance.layout, calendar: 'auto', studyToday: 'auto', fontFamily: 'serif' };
    appearance.font = { ...appearance.font, base: 15, tab: 16, calendar: 15, task: 16, type: 14, tag: 14, meta: 14 };
    for (const layer of Object.values(appearance.background)) Object.assign(layer, { mode: 'none', imageUrl: '' });
  } else if (skin === 'compact' || skin === 'large') {
    appearance.layout.spacing = skin === 'compact' ? 'compact' : 'roomy';
  }
  return appearance;
}

function appearanceNumber(value, min, max, fallback) {
  const number = typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

function skinImageUrl(value) {
  if (typeof value !== 'string') return '';
  const local = /^\/life-planner\/api\/background\?(?:area=(?:planning|study|default)(?:&v=\d+)?|asset=[a-f0-9]{64}\.(?:png|jpe?g|gif|webp))$/;
  return local.test(value) ? value : '';
}

function normalizeAppearance(raw, defaults) {
  const appearance = cloneAppearance(defaults);
  const validColor = (value) => typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value);
  for (const key of Object.keys(appearance.font)) {
    appearance.font[key] = Math.round(appearanceNumber(raw?.font?.[key], 8, 64, appearance.font[key]));
  }
  for (const [key, [min, max]] of Object.entries(APPEARANCE_LIMITS)) {
    appearance.size[key] = Math.round(appearanceNumber(raw?.size?.[key], min, max, appearance.size[key]));
  }
  if (appearance.size.calendarHeight > 0) appearance.size.calendarHeight = Math.max(320, appearance.size.calendarHeight);
  for (const [key, options] of Object.entries(APPEARANCE_LAYOUTS)) {
    if (options.includes(raw?.layout?.[key])) appearance.layout[key] = raw.layout[key];
  }
  appearance.surface = appearanceNumber(raw?.surface, 0, 0.9, appearance.surface);
  for (const area of APPEARANCE_AREAS) {
    const layer = appearance.background[area];
    const incoming = raw?.background?.[area] || {};
    if (['image', 'none', 'color'].includes(incoming.mode)) layer.mode = incoming.mode;
    else if (incoming.imageUrl) layer.mode = 'image';
    if (Object.hasOwn(incoming, 'imageUrl')) layer.imageUrl = skinImageUrl(incoming.imageUrl);
    if (validColor(incoming.color)) layer.color = incoming.color;
    layer.opacity = appearanceNumber(incoming.opacity, 0, 0.9, layer.opacity);
    const mask = incoming.mask || {};
    if (typeof mask.on === 'boolean') layer.mask.on = mask.on;
    if (['left', 'right', 'top', 'bottom'].includes(mask.side)) layer.mask.side = mask.side;
    layer.mask.width = appearanceNumber(mask.width, 5, 90, layer.mask.width);
    layer.mask.strength = appearanceNumber(mask.strength, 0.05, 0.9, layer.mask.strength);
    const oldArea = legacyImageArea(layer.imageUrl);
    if (oldArea && legacyBackgroundAssets[oldArea]) layer.imageUrl = legacyBackgroundAssets[oldArea];
    if (raw?.accent?.[area] === '' || validColor(raw?.accent?.[area])) appearance.accent[area] = raw.accent[area];
  }
  return appearance;
}

function profileForSkin(choice) {
  const profiles = skinProfiles();
  const saved = Object.hasOwn(profiles, choice) ? profiles[choice] : null;
  const named = choice.startsWith('user:') ? legacyUserSkins()[choice.slice(5)] : null;
  const skin = saved?.skin || named?.skin || (choice.startsWith('builtin:') ? choice.slice(8) : 'default');
  const base = Object.hasOwn(SKINS, skin) ? skin : 'default';
  const defaults = skinDefaults(base);
  if (saved?.appearance) return { skin: base, appearance: normalizeAppearance(saved.appearance, defaults) };
  const legacy = { ...cachedAppearanceValue(APPEARANCE_KEY), ...HOST_UI?.appearance };
  const legacyBackgrounds = { ...cachedAppearanceValue(SKIN_BACKGROUNDS_KEY), ...HOST_UI?.skinBackgrounds };
  const owned = legacyBackgrounds[choice];
  const activeNamed = named && HOST_UI?.skinChoice === choice;
  const raw = activeNamed
    ? { ...named.appearance, ...legacy, background: named.appearance?.background }
    : named?.appearance || (choice === DEFAULT_SKIN_CHOICE
      ? legacy : HOST_UI?.activeSkin === base && !HOST_UI?.skinChoice?.startsWith('user:') ? { ...legacy, background: undefined } : {});
  const appearance = normalizeAppearance({ ...raw, background: owned || raw.background }, defaults);
  if (!owned && choice === DEFAULT_SKIN_CHOICE) {
    for (const area of APPEARANCE_AREAS) {
      const layer = appearance.background[area];
      if (layer.mode === 'image' && (!layer.imageUrl || layer.imageUrl === BUILTIN_BACKGROUND_URL) && legacyBackgroundAssets[area]) {
        layer.imageUrl = legacyBackgroundAssets[area];
      }
    }
  }
  return { skin: base, appearance };
}

function loadAppearance() {
  return profileForSkin(currentSkinChoice()).appearance;
}

function saveSkinProfile(choice, profile) {
  localSkinProfiles = { ...localSkinProfiles, [choice]: profile };
  changedSkinProfiles = { ...changedSkinProfiles, [choice]: profile };
  try { localStorage.setItem(SKIN_PROFILES_KEY, JSON.stringify(skinProfiles())); } catch {}
  scheduleHostSave();
}

function saveAppearance(value) {
  saveSkinProfile(currentSkinChoice(), { skin: currentSkin(), appearance: value });
}

function migrateSkinProfiles() {
  if (!HOST_UI) return;
  const stored = HOST_UI.skinProfiles || {};
  for (const [choice, profile] of Object.entries(cachedAppearanceValue(SKIN_PROFILES_KEY))) {
    if (!Object.hasOwn(stored, choice) && !Object.hasOwn(localSkinProfiles, choice)) saveSkinProfile(choice, profile);
  }
  if (!HOST_UI.appearance && !HOST_UI.skinBackgrounds && !Object.values(legacyBackgroundAssets).some(Boolean)) return;
  const profiles = skinProfiles();
  for (const skin of new Set(['default', 'clawd', currentSkin()])) {
    const choice = 'builtin:' + skin;
    if (!Object.hasOwn(profiles, choice)) saveSkinProfile(choice, profileForSkin(choice));
  }
  const active = HOST_UI?.skinChoice;
  if (active?.startsWith('user:') && Object.hasOwn(legacyUserSkins(), active.slice(5)) && !Object.hasOwn(profiles, active)) {
    saveSkinProfile(active, profileForSkin(active));
  }
}

function updateSkinBackground(choice, layers) {
  const active = choice === currentSkinChoice();
  const profile = active ? { skin: currentSkin(), appearance: currentAppearance() } : profileForSkin(choice);
  const background = { ...profile.appearance.background };
  for (const [area, patch] of Object.entries(layers)) background[area] = { ...background[area], ...patch };
  const next = normalizeAppearance({ ...profile.appearance, background }, skinDefaults(profile.skin));
  if (active) {
    applyAppearance(next);
    return next;
  }
  if (!choice.startsWith('user:') || Object.hasOwn(userSkins(), choice.slice(5))) {
    saveSkinProfile(choice, { skin: profile.skin, appearance: next });
  }
  return null;
}

/**
 * The mask is a soft wash that covers one edge of the page and fades outwards.
 * It defaults to the left 25% so text on that side stays readable.
 */
function maskGradient(mask) {
  if (!mask || !mask.on) return 'none';
  const width = Math.min(90, Math.max(5, Number(mask.width) || 25));
  const strength = Math.min(1, Math.max(0.05, Number(mask.strength) || 0.6));
  const color = `color-mix(in srgb, var(--dsw-alias-bg-base) ${Math.round(strength * 100)}%, transparent)`;
  const direction =
    { left: 'to right', right: 'to left', top: 'to bottom', bottom: 'to top' }[mask.side] || 'to right';
  return `linear-gradient(${direction}, ${color} 0%, transparent ${width}%)`;
}

/**
 * Apply the appearance by writing one stylesheet plus per-page layers. Sizes are
 * emitted as variables so the tree, board and study panels inherit them.
 */
// Each host prepares a local image URL after fetching the protected bytes.
const BACKGROUND_BLOBS = { planning: '', study: '' };
// Remember the source route, so refreshing the same profile reuses its image.
const BACKGROUND_SOURCES = { planning: '', study: '' };
const BACKGROUND_PENDING = Object.create(null);

async function hydrateBackgrounds(appearance, onlyAreas) {
  const areas = Array.isArray(onlyAreas) && onlyAreas.length > 0 ? onlyAreas : ['planning', 'study'];
  const tasks = areas.map(async (area) => {
    const layer = appearance && appearance.background && appearance.background[area];
    const url = layer && layer.imageUrl;
    if (!url || layer.mode !== 'image') return { area, ok: true, skipped: true };
    if (BACKGROUND_SOURCES[area] === url && BACKGROUND_BLOBS[area]) return { area, ok: true, cached: true };
    if (!BACKGROUND_PENDING[url]) {
      BACKGROUND_PENDING[url] = loadPlannerImage(url).then((blob) => {
        if (!blob || blob.size === 0) throw new Error('empty image');
        return blob;
      }).finally(() => { delete BACKGROUND_PENDING[url]; });
    }
    try {
      const blob = await BACKGROUND_PENDING[url];
      const source = await createPlannerBackgroundUrl(blob);
      if (currentAppearance().background[area]?.imageUrl !== url ||
          (BACKGROUND_SOURCES[area] === url && BACKGROUND_BLOBS[area])) {
        if (source.startsWith('blob:')) URL.revokeObjectURL(source);
        return { area, ok: true, skipped: true };
      }
      if (BACKGROUND_BLOBS[area].startsWith('blob:')) URL.revokeObjectURL(BACKGROUND_BLOBS[area]);
      BACKGROUND_BLOBS[area] = source;
      BACKGROUND_SOURCES[area] = url;
      return { area, ok: true };
    } catch (error) {
      console.error('[life-planner] background could not be loaded', area, error);
      return { area, ok: false };
    }
  });
  const results = await Promise.all(tasks);
  const current = CURRENT_APPEARANCE;
  if (current && results.some(({ area, ok, cached, skipped }) => ok && !cached && !skipped &&
    current.background[area].mode === 'image' && current.background[area].imageUrl === BACKGROUND_SOURCES[area])) {
    applyAppearance(current, { persist: false });
  }
  return {
    loaded: results.filter((entry) => entry.ok && !entry.skipped).map((entry) => entry.area),
    failed: results.filter((entry) => !entry.ok).map((entry) => entry.area),
  };
}

// Last applied appearance, so layout code can read a configured size, plus a
// subscription so layout can follow a change made in the settings dialog.
let CURRENT_APPEARANCE = null;
const APPEARANCE_LISTENERS = new Set();

function onAppearanceChange(listener) {
  APPEARANCE_LISTENERS.add(listener);
  return () => APPEARANCE_LISTENERS.delete(listener);
}

function currentAppearance() {
  if (CURRENT_APPEARANCE) return CURRENT_APPEARANCE;
  try {
    return loadAppearance();
  } catch {
    return cloneAppearance(APPEARANCE_DEFAULTS);
  }
}

/**
 * Changing a stylesheet does not always invalidate the paint in the desktop
 * shell, which left the panel looking unchanged until a dialog forced a
 * repaint. Toggling a compositing hint and a resize event forces it.
 */
function nudgePaint() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const page = document.querySelector('.lp-page');
  if (page) {
    page.style.transform = 'translateZ(0)';
    // Reading layout flushes the style change before the hint is removed.
    void page.offsetHeight;
    window.requestAnimationFrame(() => {
      page.style.transform = '';
    });
  }
  window.dispatchEvent(new Event('resize'));
}

/**
 * The control fill as an inline-ready colour. Reading the theme colour here
 * avoids depending on a stylesheet rule being present and winning the cascade.
 */
function controlSurface(alpha = 0.45) {
  return 'color-mix(in srgb, var(--dsw-alias-bg-base) ' + Math.round(alpha * 100) + '%, transparent)';
}

function accentInk(color) {
  const [r, g, b] = color.slice(1).match(/../g).map((pair) => {
    const channel = parseInt(pair, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.179 ? '#171717' : '#ffffff';
}

function applyAppearance(value, { persist = true } = {}) {
  if (typeof document === 'undefined') return;
  const appearance = persist
    ? normalizeAppearance(value || loadAppearance(), skinDefaults(currentSkin()))
    : value || loadAppearance();
  CURRENT_APPEARANCE = appearance;
  const { font, size, accent, background, layout } = appearance;
  const sheetId = 'life-planner-appearance';
  let sheet = document.getElementById(sheetId);
  if (!sheet) {
    sheet = document.createElement('style');
    sheet.id = sheetId;
    document.head.appendChild(sheet);
  } else if (sheet.parentNode === document.head) {
    // Re-append so this sheet stays after every other plugin stylesheet: the
    // appearance must win the cascade even when a skin sheet was added later.
    document.head.appendChild(sheet);
  }
  const mix = (percent) => `color-mix(in srgb, var(--dsw-alias-bg-base) ${percent}%, transparent)`;
  const surfaceBase = 'var(--lp-surface-base, var(--dsw-alias-bg-base))';
  const spacing = { compact: [12, 8, 11], standard: [16, 12, 17], roomy: [22, 16, 23] }[layout.spacing];
  const fontFamily = layout.fontFamily === 'serif'
    ? 'Georgia, "Songti SC", "Noto Serif CJK SC", "SimSun", serif' : 'inherit';
  const css = [];
  const px = (value, fallback) => `${Number(value) || fallback}px`;
  css.push(
    `.lp-page{--lp-fs:${px(font.base, 13)};--lp-font-family:${fontFamily};` +
      `--lp-content-pad:${spacing[0]}px;--lp-layout-gap:${spacing[1]}px;` +
      (layout.studyPlan === 'stacked' ? '--lp-study-plan-cols:minmax(0,1fr);--lp-study-plan-spacer:none;' : '') +
      (layout.studyToday === 'auto' ? '--lp-study-today-cols:minmax(0,1.65fr) minmax(0,1fr);' : '') +
      // Two steps around the base keep every size a plain pixel value.
      `--lp-fs-sm:${Math.max(10, (Number(font.base) || 13) - 1)}px;` +
      `--lp-fs-xs:${Math.max(9, (Number(font.base) || 13) - 2)}px;` +
      `--lp-fs-lg:${(Number(font.base) || 13) + 2}px;` +
      `--lp-tab-fs:${px(font.tab, 13)};--lp-title-fs:${px(font.title, 15)};` +
      `--lp-cal-fs:${px(font.calendar, 12)};--lp-task-fs:${px(font.task, 13)};` +
      `--lp-type-fs:${px(font.type, 11)};--lp-tag-fs:${px(font.tag, 12)};--lp-meta-fs:${px(font.meta, 11)};` +
      // Mistake cards: three separate sizes plus a column count and card height.
      `--lp-mistake-title-fs:${px(font.mistakeTitle, 15)};` +
      `--lp-mistake-answer-fs:${px(font.mistakeAnswer, 13)};` +
      `--lp-mistake-reason-fs:${px(font.mistakeReason, 12)};` +
      (size.mistakeColumns > 0 ? `--lp-mistake-cols:${size.mistakeColumns};` : '') +
      `--lp-mistake-h:${Number(size.mistakeHeight) > 0 ? `${Math.round(Number(size.mistakeHeight))}px` : 'auto'};` +
      // Row and tag heights follow their text instead of being hand-tuned.
      `--lp-row:${Math.round((Number(font.task) || 13) + spacing[2])}px;` +
      `--lp-tag-h:${Math.round((Number(font.tag) || 12) + 10)}px;` +
      `--lp-cal-h:${Number(size.calendarHeight) > 0 ? `${Number(size.calendarHeight)}px` : '420px'};}`,
  );
  for (const area of APPEARANCE_AREAS) {
    if (!accent[area]) continue;
    const selector = area === 'study' ? '.lp-page.lp-study' : '.lp-page:not(.lp-study)';
    css.push(`${selector}{--lp-accent:${accent[area]};--lp-accent-ink:${accentInk(accent[area])};--dsw-alias-brand-primary:${accent[area]};}`);
  }
  for (const area of ['planning', 'study']) {
    const layer = background[area] || {};
    const mask = layer.mask || { on: false };
    const selector = area === 'study' ? '.lp-page.lp-study' : '.lp-page:not(.lp-study)';
    const source = layer.mode === 'image' && BACKGROUND_SOURCES[area] === layer.imageUrl
      ? BACKGROUND_BLOBS[area] : '';
    const solid = layer.mode === 'color' && layer.color ? layer.color : '';
    const keep = Math.round((1 - appearance.surface) * 100);
    const surface = `color-mix(in srgb, ${surfaceBase} ${keep}%, transparent)`;
    if (!source) {
      // A solid fill still paints, so only the image layers are cleared.
      css.push(
        `${selector}{--lp-bg-image:none;--lp-bg-overlay:none;--lp-bg-fade:none;` +
          `--lp-bg-color:${solid || 'var(--lp-preset-page-bg, var(--dsw-alias-bg-base))'};` +
          `--lp-surface-bg:${solid ? surface : surfaceBase};` +
          `--lp-control-bg:var(--dsw-alias-bg-layer-1);` +
          `--lp-modal-bg:var(--dsw-alias-bg-base);}`,
      );
      continue;
    }
    // Panels over a background go translucent so the image stays visible.
    // Controls sit on top of panels and are small, so they need a much lighter
    // fill: 45% of the base colour reads as translucent, 85% looks solid.
    const keepControl = 45;
    // `background-image` only accepts images, so a tint must be a gradient:
    // a bare colour there invalidates the whole declaration.
    const tint = mix(Math.round((1 - layer.opacity) * 100));
    const overlay = `linear-gradient(${tint}, ${tint})`;
    const fade = maskGradient(mask);
    const inlineImage = source.startsWith('data:');
    css.push(
      `${selector}{--lp-surface-bg:${surface};` +
        `--lp-control-bg:color-mix(in srgb, var(--dsw-alias-bg-base) ${keepControl}%, transparent);` +
        // Dialogs stay almost opaque so the page behind cannot distract reading or input.
        `--lp-modal-bg:color-mix(in srgb, var(--dsw-alias-bg-base) 97%, transparent);` +
        `--lp-bg-color:var(--dsw-alias-bg-base);--lp-bg-overlay:${overlay};--lp-bg-fade:${fade};` +
        (inlineImage ? 'isolation:isolate;background-image:none;}' : `--lp-bg-image:url("${source}");}`),
    );
    if (inlineImage) {
      // Keep large data URLs separate from CSS variable substitution in Chromium.
      const backdrop = 'content:"";position:absolute;inset:0;pointer-events:none;';
      css.push(`${selector}::before{${backdrop}z-index:-2;background-image:url("${source}");` +
        'background-size:var(--lp-bg-size,cover);background-position:var(--lp-bg-pos,center);background-repeat:no-repeat;}',
      `${selector}::after{${backdrop}z-index:-1;background-image:var(--lp-bg-fade),var(--lp-bg-overlay);}`);
    }
  }
  sheet.textContent = css.join('\n');
  document.documentElement.dataset.lpAccent = accent.planning || accent.study ? 'custom' : 'default';
  document.documentElement.dataset.lpMistakeFixed = String(size.mistakeHeight > 0);
  if (persist) {
    saveAppearance(appearance);
  }
  nudgePaint();
  // Layout that depends on a size (the calendar) re-measures on change.
  for (const listener of APPEARANCE_LISTENERS) {
    try {
      listener(appearance);
    } catch {
      // A listener must never break the appearance pass.
    }
  }
}

function skinLabel(name) {
  const entry = SKINS[name];
  return entry && entry.label ? entry.label : String(name || '');
}

// --- named skins ------------------------------------------------------------
// The skin dropdown lists the built-in token skins plus whatever the user saved.
// A saved skin is a full snapshot: appearance (fonts, sizes, background) + skin.
const USER_SKINS_KEY = 'lpUserSkins.v1';

function legacyUserSkins() {
  return { ...cachedAppearanceValue(USER_SKINS_KEY), ...HOST_UI?.skins };
}

function userSkins() {
  const skins = legacyUserSkins();
  for (const [choice, profile] of Object.entries(skinProfiles())) {
    if (!choice.startsWith('user:')) continue;
    const name = choice.slice(5);
    if (profile === null) delete skins[name];
    else Object.defineProperty(skins, name, { value: profile, configurable: true, enumerable: true });
  }
  return skins;
}

function listSkinOptions(t) {
  const options = [
    { value: 'builtin:default', label: t('skinDefault') },
    { value: 'builtin:clawd', label: t('skinClawd') },
  ];
  if (!['default', 'clawd'].includes(currentSkin())) {
    options.push({ value: `builtin:${currentSkin()}`, label: skinLabel(currentSkin()) });
  }
  for (const name of Object.keys(userSkins())) options.push({ value: `user:${name}`, label: name });
  return options;
}

function saveUserSkin(name, profile = { skin: currentSkin(), appearance: currentAppearance() }) {
  const clean = Array.from(String(name || '').trim()).slice(0, 24).join('');
  if (!clean || /[\u0000-\u001f]/.test(clean)) throw new Error('invalid skin name');
  saveSkinProfile(`user:${clean}`, { skin: profile.skin, appearance: cloneAppearance(profile.appearance) });
  return clean;
}

function deleteUserSkin(name) {
  if (!Object.hasOwn(userSkins(), name)) return false;
  saveSkinProfile(`user:${name}`, null);
  return true;
}

function applySkinChoice(value) {
  if (value.startsWith('user:') && !Object.hasOwn(userSkins(), value.slice(5))) return currentAppearance();
  const profile = profileForSkin(value);
  rememberSkinChoice(value);
  applySkin(profile.skin);
  applyAppearance(profile.appearance, { persist: false });
  return profile.appearance;
}

function readImageData(blob) {
  // The desktop bridge already transports validated, base64-encoded bytes.
  if (typeof blob?.dataUrl === 'string') return Promise.resolve(blob.dataUrl);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function exportAppearance(name) {
  const skin = currentSkin();
  const appearance = cloneAppearance(currentAppearance());
  const urls = new Set(Object.values(appearance.background).map((layer) => layer.imageUrl).filter(
    (url) => url && url !== BUILTIN_BACKGROUND_URL,
  ));
  const assets = {};
  for (const url of urls) {
    assets[url] = await readImageData(await loadPlannerImage(url));
  }
  return JSON.stringify({ version: 2, name, skin, appearance, assets }, null, 2);
}

async function importAppearance(text, fallbackName, legacySkin) {
  const parsed = JSON.parse(text);
  const incoming = parsed?.appearance || parsed;
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming) ||
    !Object.keys(APPEARANCE_DEFAULTS).some((section) => Object.hasOwn(incoming, section))) {
    throw new Error('invalid appearance file');
  }
  const skin = parsed.version === 2 && Object.hasOwn(SKINS, parsed.skin) ? parsed.skin : legacySkin;
  const appearance = normalizeAppearance(incoming, skinDefaults(skin));
  if (parsed.version === 2) {
    const images = new Map();
    for (const area of APPEARANCE_AREAS) {
      const layer = appearance.background[area];
      const oldUrl = skinImageUrl(incoming.background?.[area]?.imageUrl);
      if (!oldUrl || oldUrl === BUILTIN_BACKGROUND_URL) continue;
      const dataUrl = parsed.assets?.[oldUrl];
      if (typeof dataUrl !== 'string' || !/^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(dataUrl)) {
        throw new Error('skin file is missing a background image');
      }
      if (!images.has(oldUrl)) {
        const saved = await api('background.set', { area, dataUrl, forPreset: true });
        images.set(oldUrl, saved.url);
      }
      layer.imageUrl = images.get(oldUrl);
    }
  }
  const desired = typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : fallbackName;
  const names = userSkins();
  let name = Array.from(desired).slice(0, 24).join('');
  for (let index = 2; Object.hasOwn(names, name); index += 1) {
    const suffix = ' ' + index;
    name = Array.from(desired).slice(0, 24 - suffix.length).join('') + suffix;
  }
  return saveUserSkin(name, { skin, appearance });
}

// ---- helpers.js ----
// helpers.js — shared helpers for the panels and views.
function usePageScheme() {
  const pageRef = React.useRef(null);
  const [scheme, setScheme] = React.useState('light');
  React.useEffect(() => {
    const host = pageRef.current?.parentElement;
    if (!host) return undefined;
    // Resolve the host's base color outside the page's skin and custom background.
    const probe = document.createElement('span');
    probe.style.color = 'color-mix(in srgb, var(--dsw-alias-bg-base, white) 100%, transparent)';
    probe.style.display = 'none';
    host.appendChild(probe);
    const read = () => {
      const color = getComputedStyle(probe).color;
      const srgb = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(color);
      const rgb = srgb || /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(color);
      if (!rgb) return;
      const [r, g, b] = rgb.slice(1, 4).map(Number);
      setScheme(r * 0.299 + g * 0.587 + b * 0.114 > (srgb ? 0.5 : 128) ? 'light' : 'dark');
    };
    const observer = new MutationObserver(read);
    const attributeFilter = ['class', 'data-theme', 'data-color-scheme', 'style'];
    for (let node = host; node; node = node.parentElement) {
      observer.observe(node, { attributeFilter });
    }
    const preference = window.matchMedia('(prefers-color-scheme: dark)');
    preference.addEventListener('change', read);
    read();
    return () => {
      observer.disconnect();
      preference.removeEventListener('change', read);
      probe.remove();
    };
  }, []);
  return [pageRef, scheme];
}
const pad = (value) => String(value).padStart(2, '0');

function dayKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function studyLocalDayKey(now = new Date()) {
  const date = new Date(now);
  if (date.getHours() < 4) date.setDate(date.getDate() - 1);
  return dayKey(date);
}

function toLocalInput(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${dayKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalInput(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function timeLabel(item) {
  const timestamp = item.dueAt || item.startAt;
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function isOverdue(item) {
  return Boolean(item.dueAt) && !item.derived.done && new Date(item.dueAt).getTime() < Date.now();
}

// Semantic priority colours: four levels, readable on both themes.
const priorityOf = (item) => (Number.isFinite(Number(item.priority)) ? Number(item.priority) : 5);

const priorityBucket = (value) => (value >= 7 ? 'high' : value >= 3 ? 'medium' : 'low');
// Priority is an ordered ramp and owns the warm end (urgency). Low is a
// neutral so it never competes with the "done" green.
const PRIORITY_TONES = [
  { max: 2, key: 'low', color: '#8A8F98' }, // 中性灰
  { max: 5, key: 'medium', color: '#5976BA' }, // 苍苍
  { max: 8, key: 'high', color: '#EA5514' }, // 黄丹
  { max: 9, key: 'highest', color: '#D12920' }, // 银朱
];

const toneOf = (priority) => {
  const value = Number(priority);
  const safe = Number.isFinite(value) ? value : 5;
  return PRIORITY_TONES.find((tone) => safe <= tone.max) || PRIORITY_TONES[3];
};

// Categorical colours for task types and tags stay on the cool side so they
// never read as urgency (red/orange) or completion (green).
const PALETTE = [
  '#2E59A7', // 群青
  '#178069', // 石绿
  '#108B96', // 吉翠
  '#A6559D', // 紫蒲
  '#CB5C83', // 琅玕紫
  '#2B2E77', // 青金石
  '#B6A014', // 苍黄
  '#75C1C4', // 松石
];

const colorOfName = (name, overrides, kind = 'type') => {
  const scoped = kind + ':' + name;
  const saved = Object.hasOwn(overrides || {}, scoped) ? overrides[scoped] : overrides?.[name];
  if (typeof saved === 'string' && /^#[0-9a-f]{6}$/i.test(saved)) return saved;
  let hash = 0;
  const text = String(name || '');
  for (let index = 0; index < text.length; index += 1) hash = (hash * 31 + text.charCodeAt(index)) % 100000;
  return PALETTE[hash % PALETTE.length];
};

/** Every unfinished, unarchived entry due on a day (projects included). */
function openEntries(items) {
  return items.filter((item) => !item.derived.archived && !item.derived.done);
}

function compareBoardItems(a, b) {
  return (a.boardOrder ?? Infinity) - (b.boardOrder ?? Infinity) ||
    Number(isOverdue(b)) - Number(isOverdue(a)) ||
    priorityOf(b) - priorityOf(a) ||
    String(a.dueAt || '~').localeCompare(String(b.dueAt || '~')) ||
    a.id.localeCompare(b.id);
}

function topTask(items) {
  let best = null;
  for (const item of openEntries(items)) {
    if (!best || (priorityOf(best) - priorityOf(item) || compareBoardItems(item, best)) < 0) best = item;
  }
  return best;
}

function groupByDay(items) {
  const map = new Map();
  for (const item of items) {
    const timestamp = item.dueAt || item.startAt;
    if (!timestamp) continue;
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) continue;
    const key = dayKey(date);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  for (const list of map.values()) {
    list.sort((a, b) => {
      const rank = priorityOf(b) - priorityOf(a);
      if (rank !== 0) return rank;
      return String(a.dueAt || a.startAt).localeCompare(String(b.dueAt || b.startAt));
    });
  }
  return map;
}

function monthMatrix(anchor) {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
  const todayK = dayKey(new Date());
  const cells = [];
  for (let index = 0; index < 42; index += 1) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    cells.push({
      key: dayKey(date),
      day: date.getDate(),
      inMonth: date.getMonth() === anchor.getMonth(),
      isToday: dayKey(date) === todayK,
      date,
    });
  }
  return cells;
}

function weekMatrix(selectedKey) {
  const base = new Date(`${selectedKey}T12:00:00`);
  const offset = (base.getDay() + 6) % 7;
  const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() - offset);
  const todayK = dayKey(new Date());
  const cells = [];
  for (let index = 0; index < 7; index += 1) {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index);
    cells.push({
      key: dayKey(date),
      day: date.getDate(),
      inMonth: true,
      isToday: dayKey(date) === todayK,
      date,
    });
  }
  return cells;
}

function weekdayLabels(t) {
  return [0, 1, 2, 3, 4, 5, 6].map((index) => t(`wd${index}`));
}

function monthTitle(t, anchor) {
  return t('monthLabel').replace('{y}', String(anchor.getFullYear())).replace('{m}', String(anchor.getMonth() + 1));
}

function childrenMap(items) {
  const map = new Map();
  for (const item of items) {
    const key = item.parentId || null;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  for (const list of map.values()) {
    list.sort((a, b) => (a.order || 0) - (b.order || 0) || String(a.createdAt).localeCompare(String(b.createdAt)));
  }
  return map;
}

function descendantIds(items, rootId) {
  const map = childrenMap(items);
  const out = new Set();
  const stack = [rootId];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const child of map.get(current) || []) {
      if (!out.has(child.id)) {
        out.add(child.id);
        stack.push(child.id);
      }
    }
  }
  return out;
}

/**
 * Prerequisites worth showing: explicit ones that are not inside this node's
 * own subtree. A parent already waits for its descendants implicitly, so
 * repeating that as "blocked" would be noise.
 */
function displayBlockers(item, byId, items) {
  const below = descendantIds(items, item.id);
  return (item.dependsOn || [])
    .map((id) => byId.get(id))
    .filter((dep) => dep && !dep.derived.done && !below.has(dep.id));
}

// One node type only, so every label resolves to the same word.
// A tiny stale-while-revalidate cache: the panel paints the previous snapshot
// instantly, then the network answer replaces it.
const PLANNER_CACHE_KEY = 'lpPlannerCache.v1';

function readPlannerCache() {
  try {
    const raw = localStorage.getItem(PLANNER_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writePlannerCache(patch) {
  try {
    const current = readPlannerCache() || {};
    const next = { ...current, ...patch };
    const text = JSON.stringify(next);
    // The snapshot can grow large; keep well inside the storage quota.
    if (text.length > 3_500_000) return;
    localStorage.setItem(PLANNER_CACHE_KEY, text);
  } catch {
    // A full quota only costs the cache, never correctness.
  }
}

/** Numeric form fields: an empty box keeps the fallback instead of saving 0. */
function clampNumber(value, min, max, fallback) {
  const number = Number(value)
  if (value === '' || value === null || value === undefined || !Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, Math.round(number)))
}

function kindLabel(t) {
  return t('kindTask');
}

// Keep data shared by several panels current while the user can see it.
function useVisibleRefresh(load, interval, enabled = true, loadOnMount = false) {
  const latest = React.useRef(load);
  latest.current = load;
  React.useEffect(() => {
    if (!enabled || typeof document === 'undefined') return undefined;
    let active = true;
    const refresh = () => {
      if (document.visibilityState !== 'hidden') latest.current(() => active);
    };
    if (loadOnMount) latest.current(() => active);
    else refresh();
    const timer = setInterval(refresh, interval);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [enabled, interval, loadOnMount]);
}

/** "10:00-13:00,19:00-02:00" → ranges, or null when the text is malformed. */
function parseWindowsText(text) {
  const parts = String(text || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return [];
  const ranges = [];
  for (const part of parts) {
    const match = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/.exec(part);
    if (!match) return null;
    const [sh, sm, eh, em] = match.slice(1).map(Number);
    if (sh > 23 || eh > 23 || sm > 59 || em > 59) return null;
    ranges.push({ start: sh * 60 + sm, end: eh * 60 + em });
  }
  return ranges;
}

const KIND_GLYPH = { area: '○', project: '○', task: '○' };

// ---- ui.js ----
function SidebarIcon({ size = 18, variant = 'planning' } = {}) {
  const path = variant === 'study'
    ? 'M12 6.3C9.2 4.2 6 4.1 3.3 5.5v13.2c2.8-1.3 5.9-1.2 8.7.9 2.8-2.1 5.9-2.2 8.7-.9V5.5C18 4.1 14.8 4.2 12 6.3ZM12 6.3v13.3'
    : 'M8.5 5H6.3A2.3 2.3 0 0 0 4 7.3v11.4A2.3 2.3 0 0 0 6.3 21h11.4a2.3 2.3 0 0 0 2.3-2.3V7.3A2.3 2.3 0 0 0 17.7 5h-2.2M10 3h4a1.5 1.5 0 0 1 0 3h-4a1.5 1.5 0 0 1 0-3ZM8.5 13l2.1 2.1 4.9-5';
  return h(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true, focusable: 'false', style: { display: 'block' } },
    h('path', {
      d: path,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.6,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }),
  );
}

// The default boolean control: an oval slider, placed at the right edge of its
// row by the caller (`lp-switch-row`).
function Switch(props) {
  const on = Boolean(props.value);
  return h(
    'button',
    {
      type: 'button',
      role: 'switch',
      'aria-label': props.label,
      'aria-checked': String(on),
      className: 'lp-toggle',
      'data-on': String(on),
      disabled: props.disabled ? true : undefined,
      onClick: () => props.onChange && props.onChange(!on),
    },
    h('span', { className: 'lp-toggle-track' }, h('span', { className: 'lp-toggle-knob' })),
  );
}

/** Enter/Space on a custom row or card re-runs its click behaviour. */
function keyActivate(handler) {
  return (event) => {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
    event.preventDefault();
    handler(event);
  };
}

function DialogActions({ children }) {
  return h('footer', { className: 'lp-modal-actions' }, ...(Array.isArray(children) ? children : [children]));
}

function dialogField(label, attributes, tag = 'input') {
  return h('label', { className: 'lp-field' },
    h('span', null, label),
    h(tag, { className: 'lp-input', ...attributes }),
  );
}

function dialogSelect(label, attributes) {
  return h('div', { className: 'lp-field' },
    h('span', null, label),
    h(Dropdown, { label, ...attributes }),
  );
}

function DialogDisclosure({ title, hint, open, children }) {
  return h('details', { className: 'lp-dialog-disclosure', open },
    h('summary', null,
      h('span', { className: 'lp-chevron', 'data-direction': 'right', 'aria-hidden': true }),
      h('span', null, title),
      hint ? h('span', { className: 'lp-dialog-disclosure-hint' }, hint) : null,
    ),
    h('div', { className: 'lp-dialog-disclosure-body' }, ...(Array.isArray(children) ? children : [children])),
  );
}

/** Keep a trailing DialogActions outside the scrollable body. */
function Modal(props) {
  const panelRef = React.useRef(null);
  const closeRef = React.useRef(props.onClose);
  React.useEffect(() => {
    closeRef.current = props.onClose;
  });
  React.useEffect(() => {
    const node = panelRef.current;
    if (!node || typeof document === 'undefined') return undefined;
    const previous = document.activeElement;
    const focusables = () =>
      Array.from(
        node.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, a[href], [tabindex]',
        ),
      ).filter((element) => element.getClientRects().length > 0 && element.tabIndex >= 0);
    const first = focusables()[0];
    if (first && typeof first.focus === 'function') first.focus();
    const onKeyDown = (event) => {
      const dialogs = document.querySelectorAll('.lp-backdrop .lp-modal');
      if (dialogs[dialogs.length - 1] !== node || event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        if (typeof closeRef.current === 'function') closeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const list = focusables();
      if (list.length === 0) {
        event.preventDefault();
        return;
      }
      const index = list.indexOf(document.activeElement);
      const last = list.length - 1;
      if (event.shiftKey) {
        if (index <= 0) {
          event.preventDefault();
          list[last].focus();
        }
        return;
      }
      if (index === -1 || index === last) {
        event.preventDefault();
        list[0].focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (previous && typeof previous.focus === 'function') previous.focus();
    };
  }, []);
  const className = props.className ? `lp-modal ${props.className}` : 'lp-modal';
  const children = Array.isArray(props.children)
    ? props.children
    : props.children === undefined
      ? []
      : [props.children];
  const last = children[children.length - 1];
  const footer = last?.type === DialogActions ? last : null;
  return h(
    'div',
    {
      className: 'lp-backdrop',
      onClick: (event) => {
        if (event.target === event.currentTarget && typeof props.onClose === 'function') props.onClose();
      },
    },
    h(
      'div',
      {
        className,
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': typeof props.title === 'string' ? props.title : undefined,
        'data-lp-confirm': props.confirm ? 'centered' : undefined,
        ref: panelRef,
        style: props.wide ? { width: 'min(760px,100%)' } : undefined,
        onClick: (event) => event.stopPropagation(),
      },
      props.title ? h('header', { className: 'lp-modal-heading' },
        h('h2', { className: 'lp-modal-title' }, props.title),
        props.titleMeta ? h('span', { className: 'lp-dialog-version' }, props.titleMeta) : null,
      ) : null,
      h('div', { className: 'lp-modal-body' }, ...(footer ? children.slice(0, -1) : children)),
      footer,
    ),
  );
}

// Anchored menus share one placement model: fixed coordinates measured from
// the trigger, recomputed while the page scrolls (capture, so inner scrollers
// count) or resizes, and removed as soon as the menu closes.
let anchoredMenuSeq = 0;

function anchoredMenuPosition(rect, viewport, { minWidth, maxHeight, height, align }) {
  const margin = 8;
  const gap = 4;
  const width = Math.min(Math.max(rect.width, minWidth), Math.max(0, viewport.width - 2 * margin));
  const left = Math.max(margin, Math.min(align === 'end' ? rect.right - width : rect.left, viewport.width - width - margin));
  const below = Math.max(0, viewport.height - margin - rect.bottom - gap);
  const above = Math.max(0, rect.top - gap - margin);
  const desired = Math.min(maxHeight, height);
  const openBelow = below >= desired || below >= above;
  const cap = Math.min(maxHeight, openBelow ? below : above);
  const top = openBelow ? rect.bottom + gap : rect.top - gap - Math.min(desired, cap);
  return { left, top, width, maxHeight: cap };
}

function useAnchoredMenu(config) {
  const options = React.useRef(config);
  options.current = config;
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState(null);
  const [active, setActive] = React.useState(-1);
  const [menuId] = React.useState(() => `lp-menu-${(anchoredMenuSeq += 1)}`);
  const anchorRef = React.useRef(null);
  const menuRef = React.useRef(null);

  const measure = () => {
    const node = anchorRef.current;
    if (!node || !node.isConnected || typeof window === 'undefined') return null;
    const current = options.current || {};
    const count = Number(current.count) || 0;
    const rect = node.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= window.innerHeight || rect.right <= 0 || rect.left >= window.innerWidth) return null;
    return anchoredMenuPosition(rect, { width: window.innerWidth, height: window.innerHeight }, {
      minWidth: Number(current.minWidth) || 190,
      maxHeight: Number(current.maxHeight) || 240,
      height: menuRef.current ? menuRef.current.scrollHeight + 2 : Math.max(1, count) * (Number(current.itemHeight) || 34) + 12,
      align: current.align,
    });
  };

  const show = (anchor) => {
    if (typeof anchor?.getBoundingClientRect === 'function') anchorRef.current = anchor;
    const current = options.current || {};
    const next = measure();
    if (next) setPos(next);
    const count = Number(current.count) || 0;
    const start = Number(current.activeIndex);
    setActive(Number.isInteger(start) && start >= 0 && start < count ? start : -1);
    setOpen(true);
  };

  const hide = (restoreFocus = false) => {
    setOpen(false);
    setActive(-1);
    options.current.onClose?.();
    if (restoreFocus === true) anchorRef.current?.focus();
  };

  const toggle = () => (open ? hide() : show());

  const choose = (index) => {
    const current = options.current || {};
    const count = Number(current.count) || 0;
    if (index < 0 || index >= count) return;
    if (typeof current.onChoose === 'function') current.onChoose(index);
    if (current.closeOnChoose !== false) hide();
  };

  const onKeyDown = (event) => {
    const current = options.current || {};
    const count = Number(current.count) || 0;
    if (event.key === 'Escape') {
      if (!open) return;
      // Keep Esc inside the popup so an enclosing Modal stays open; the native
      // stop covers React delegating keydown at the document root.
      event.preventDefault();
      event.stopPropagation();
      if (event.nativeEvent && typeof event.nativeEvent.stopImmediatePropagation === 'function') {
        event.nativeEvent.stopImmediatePropagation();
      }
      hide(true);
      return;
    }
    if (open && event.key === 'Tab') {
      hide();
      return;
    }
    if (!open) {
      if (
        event.key === 'Enter' ||
        event.key === ' ' ||
        event.key === 'Spacebar' ||
        event.key === 'ArrowDown' ||
        event.key === 'ArrowUp'
      ) {
        event.preventDefault();
        show();
        if (event.key === 'ArrowUp') setActive(count > 0 ? count - 1 : -1);
      }
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((index) => (count === 0 ? -1 : (index + 1 + count) % count));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => (count === 0 ? -1 : (index - 1 + count) % count));
      return;
    }
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      choose(active);
    }
  };

  React.useEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const next = measure();
      if (!next) {
        hide();
        return;
      }
      setPos((previous) =>
        previous && previous.left === next.left && previous.top === next.top && previous.width === next.width &&
          previous.maxHeight === next.maxHeight
          ? previous
          : next,
      );
    };
    const outside = (event) => {
      if (!anchorRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) hide();
    };
    const escape = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      hide(true);
    };
    place();
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape, true);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    const observer = anchorRef.current && typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(([entry]) => { if (entry && !entry.isIntersecting) hide(); })
      : null;
    if (observer) observer.observe(anchorRef.current);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape, true);
      observer?.disconnect();
    };
  }, [open, config.count]);

  return {
    open,
    pos,
    active,
    anchorRef,
    menuRef,
    menuId,
    show,
    hide,
    toggle,
    onKeyDown,
    getItemProps: (index, selected) => ({
      key: `${menuId}-opt-${index}`,
      id: `${menuId}-opt-${index}`,
      className: 'lp-dd-item',
      type: 'button',
      role: 'option',
      tabIndex: -1,
      'aria-selected': String(Boolean(selected)),
      'data-active': String(active === index),
      onMouseEnter: () => setActive(index),
      onClick: () => choose(index),
    }),
  };
}

function Dropdown(props) {
  const options = Array.isArray(props.options) ? props.options : [];
  const selectedIndex = options.findIndex((option) => option.value === props.value);
  const current = options[selectedIndex];
  const menu = useAnchoredMenu({
    count: options.length,
    activeIndex: selectedIndex,
    minWidth: 190,
    itemHeight: 34,
    maxHeight: 240,
    onChoose: (index) => {
      const option = options[index];
      if (!option) return;
      if (option.value !== props.value) props.onChange(option.value);
    },
  });

  return h(
    'div',
    { className: 'lp-dd' },
    h(
      'button',
      {
        className: 'lp-select lp-dd-btn',
        type: 'button',
        disabled: Boolean(props.disabled),
        ref: menu.anchorRef,
        // Inline fill: the toolbar control must be visibly translucent even if
        // an outer stylesheet rule is missing or loses the cascade.
        style: { background: controlSurface(0.45), backdropFilter: 'blur(6px)' },
        'data-lp-surface': 'control',
        'aria-haspopup': 'listbox',
        'aria-label': props.label ? [props.label, current?.label].filter(Boolean).join(' · ') : undefined,
        'aria-expanded': String(menu.open),
        'aria-controls': menu.open ? menu.menuId : undefined,
        'aria-activedescendant':
          menu.open && menu.active >= 0 && menu.active < options.length
            ? `${menu.menuId}-opt-${menu.active}`
            : undefined,
        onClick: menu.toggle,
        onKeyDown: menu.onKeyDown,
      },
      h('span', { className: 'lp-dd-value' }, current ? current.label : props.placeholder || ''),
      h('span', { className: 'lp-dd-caret', 'aria-hidden': true }, '▾'),
    ),
    menu.open && menu.pos && !props.disabled
      ? h(
          'div',
          null,
          h(
            'div',
            {
              className: 'lp-dd-menu',
              role: 'listbox',
              ref: menu.menuRef,
              id: menu.menuId,
              tabIndex: -1,
              style: menu.pos,
              onKeyDown: menu.onKeyDown,
            },
            options.map((option, index) =>
              h('button', menu.getItemProps(index, option.value === props.value), option.label),
            ),
          ),
        )
      : null,
  );
}

/** Tag chips plus the location marker, shown wherever a task appears. */
function TagChips(props) {
  const item = props.item || {};
  const list = props.tags || item.tags || [];
  const location = item.location;
  if (list.length === 0 && !location) return null;
  const max = props.max || 2;
  const shown = list.slice(0, max);
  const rest = list.length - shown.length;
  return h(
    React.Fragment,
    null,
    shown.map((tag) =>
      h(
        'span',
        {
          key: tag,
          className: 'lp-tag',
          title: tag,
          style: { color: colorOfName(tag, props.colorOverrides, 'tag'), border: `1px solid ${colorOfName(tag, props.colorOverrides, 'tag')}` },
        },
        tag,
      ),
    ),
    rest > 0 ? h('span', { className: 'lp-meta' }, `+${rest}`) : null,
    location ? h('span', { className: 'lp-meta', title: location }, `📍${location}`) : null,
  );
}

/** Task type chip; an unset type still shows so the slot stays readable. */
function TypeChip(props) {
  const type = props.type || '';
  return h(
    'span',
    {
      className: 'lp-type',
      title: props.fallback,
      style: { color: type ? colorOfName(type, props.colorOverrides) : 'var(--dsw-alias-label-secondary)' },
    },
    type || props.fallback,
  );
}

// ---- background.js ----
const background = { listeners: new Set() };

const describeReminder = (note, t) => {
  const title = note.kind === 'study' ? t('notifyStudy') : note.kind === 'long' ? t('notifyLong') : t('notifyShort');
  if (note.kind === 'study') return { title, body: note.title };
  const parts = [note.title];
  if (note.dueAt) {
    parts.push(`${t('dueLabel')} ${toLocalInput(note.dueAt).replace('T', ' ')}`);
    if (new Date(note.dueAt).getTime() < Date.now()) parts.push(t('overdueLabel'));
  } else {
    parts.push(t('noDueDate'));
  }
  if (note.priority !== undefined && note.priority !== null) {
    const bucket = priorityBucket(Number(note.priority));
    parts.push(t(`priority${bucket.charAt(0).toUpperCase()}${bucket.slice(1)}`));
  }
  return { title, body: parts.join(' · ') };
};

const pullReminders = (t) => {
  if (typeof document === 'undefined') return;
  api('notifications')
    .then(async (list) => {
      if (!Array.isArray(list) || list.length === 0) return;
      if (browserNotificationsAllowed && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        const note = list.find((entry) => entry.browserFallback);
        if (note) deliverBrowserReminder(note, t).catch(() => {});
      }
      const pending = list.filter((entry) => entry.inAppPending !== false);
      if (!pending.length || !background.listeners.size || document.visibilityState === 'hidden') return;
      const result = await api('notifications.ack', { ids: pending.map(({ id }) => id) });
      const claimed = new Set(result?.claimed ?? pending.map(({ id }) => id));
      const notices = pending.filter(({ id }) => claimed.has(id));
      if (!notices.length) return;
      for (const listener of Array.from(background.listeners)) {
        try {
          listener(notices);
        } catch {
          // One broken panel must not stop the reminder loop.
        }
      }
    })
    .catch(() => {});
};

async function deliverBrowserReminder(note, t) {
  const { claim } = await api('notifications.system.claim', { id: note.id });
  if (!claim) return;
  let sent = false;
  try {
    const notice = describeReminder(note, t);
    new Notification(notice.title, { body: notice.body, tag: note.id });
    sent = true;
  } finally {
    await api('notifications.system', { id: note.id, claim, sent });
  }
}

const startBackgroundReminders = (t) => {
  pullReminders(t);
  return setInterval(() => pullReminders(t), 30000);
};

// ---- api.js ----
// api.js — generated from the original single-file client; edit here, then run node build-client.mjs.
// Reads can retry after a transport failure. A write may already have committed
// when its response is lost, so a new write requires an explicit user action.
const API_TIMEOUT_MS = 15000;
const API_INFLIGHT = new Map();
const browserNotificationsAllowed = true;

function confirmPlanner(message) {
  return typeof window === 'undefined' || window.confirm(message);
}

async function loadPlannerImage(url) {
  let source = url;
  try { source = new URL(url, typeof document === 'undefined' ? 'http://dsh.internal/' : document.baseURI).href; }
  catch { /* The fetch below reports an invalid URL. */ }
  const response = await fetch(source);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.blob();
}

function createPlannerBackgroundUrl(blob) {
  return URL.createObjectURL(blob);
}

function api(method, body, { fresh = false, timeout = API_TIMEOUT_MS, retries = 2 } = {}) {
  const key = body === undefined && !fresh ? `GET ${method}` : '';
  if (key && API_INFLIGHT.has(key)) return API_INFLIGHT.get(key);
  const request = apiRequest(method, body, body === undefined ? retries : 0, timeout);
  if (key) {
    API_INFLIGHT.set(key, request);
    request.then(
      () => API_INFLIGHT.delete(key),
      () => API_INFLIGHT.delete(key),
    );
  }
  return request;
}

async function apiRequest(method, body, retriesLeft, timeout) {
  const url = new URL('life-planner/api/' + method, document.baseURI);
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeout) : null;
  const init =
    body === undefined
      ? { method: 'GET', signal: controller ? controller.signal : undefined }
      : {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller ? controller.signal : undefined,
        };
  let response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    // A boot-time race makes the first calls fail; retry before surfacing it.
    if (retriesLeft > 0) {
      await new Promise((resolve) => setTimeout(resolve, 250 * (3 - retriesLeft)));
      return apiRequest(method, body, retriesLeft - 1, timeout);
    }
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (response.status >= 500 && retriesLeft > 0) {
    await new Promise((resolve) => setTimeout(resolve, 250 * (3 - retriesLeft)));
    return apiRequest(method, body, retriesLeft - 1, timeout);
  }
  const payload = await response
    .json()
    .catch(() => ({ ok: false, error: `HTTP ${response.status}: ${url.pathname}` }));
  if (!payload.ok) throw new Error(payload.error || 'request failed');
  return payload.data;
}

// ---- advice-markdown.js ----
// Advice is model output. Build React nodes so embedded HTML remains text.
function adviceInline(text, plain = false, depth = 0) {
  if (depth >= 6) return [text];
  const tokens = /\\(?<escaped>[\\`*_{}\[\]()#+!>-])|`(?<code>[^`\n]+)`|\[(?<label>[^\]\n]+)\]\((?<url>https?:\/\/[^\s)]+)\)|\*\*(?<strong>[^\n]+?)\*\*|__(?<strongAlt>[^\n]+?)__|\*(?<emphasis>[^*\n]+)\*|(?<!\w)_(?<italic>[^_\n]+)_(?!\w)/g;
  const result = [];
  let end = 0;
  for (const match of text.matchAll(tokens)) {
    const { escaped, code, label, url, strong, strongAlt, emphasis, italic } = match.groups;
    if (match.index > end) result.push(text.slice(end, match.index));
    end = match.index + match[0].length;
    const key = match.index;
    if (escaped) result.push(escaped);
    else if (code) result.push(plain ? code : h('code', { key }, code));
    else if (label) {
      const content = adviceInline(label, plain, depth + 1);
      result.push(...(plain ? content : [h('a', { key, href: url, target: '_blank', rel: 'noopener noreferrer' }, ...content)]));
    } else {
      const bold = strong || strongAlt;
      const content = adviceInline(bold || emphasis || italic, plain, depth + 1);
      result.push(...(plain ? content : [h(bold ? 'strong' : 'em', { key }, ...content)]));
    }
  }
  if (end < text.length) result.push(text.slice(end));
  return result;
}

function adviceListMarker(line) {
  const match = /^( *)([-+*]|\d{1,9}[.)]) +(.+)$/.exec(line || '');
  if (!match) return null;
  const ordered = /^\d/.test(match[2]);
  return { indent: match[1].length, ordered, start: ordered ? parseInt(match[2], 10) : undefined, text: match[3] };
}

function adviceBlocks(lines, depth = 0) {
  if (depth >= 8) return [h('p', { key: 0 }, lines.join('\n'))];
  const blocks = [];
  const heading = /^(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/;
  const fence = /^(?:`{3,}|~{3,})/;
  const rule = /^(?:-\s*){3,}$|^(?:\*\s*){3,}$|^(?:_\s*){3,}$/;
  const startsBlock = (line) => heading.test(line) || fence.test(line) || line.startsWith('>') ||
    rule.test(line) || Boolean(adviceListMarker(line));
  for (let index = 0; index < lines.length;) {
    const key = index;
    const line = lines[index++];
    if (!line.trim()) continue;
    const title = heading.exec(line);
    if (title) {
      blocks.push(h('h' + Math.min(6, title[1].length + 2), { key }, ...adviceInline(title[2])));
    } else if (fence.test(line)) {
      const marker = line.match(fence)[0];
      const content = [];
      while (index < lines.length && !lines[index].trim().startsWith(marker)) content.push(lines[index++]);
      if (index < lines.length) index++;
      blocks.push(h('pre', { key }, h('code', null, content.join('\n'))));
    } else if (rule.test(line)) {
      blocks.push(h('hr', { key }));
    } else if (line.startsWith('>')) {
      const quote = [line.replace(/^> ?/, '')];
      while (index < lines.length && lines[index].startsWith('>')) quote.push(lines[index++].replace(/^> ?/, ''));
      blocks.push(h('blockquote', { key }, ...adviceBlocks(quote, depth + 1)));
    } else {
      const marker = adviceListMarker(line);
      if (marker) {
        const items = [];
        let item = marker;
        while (item && item.indent === marker.indent && item.ordered === marker.ordered) {
          const content = [item.text];
          while (index < lines.length) {
            const next = lines[index];
            if (!next.trim()) {
              const sibling = adviceListMarker(lines[index + 1]);
              if (sibling?.indent === marker.indent && sibling.ordered === marker.ordered) index++;
              else if ((lines[index + 1]?.match(/^ */)[0].length || 0) > marker.indent) {
                content.push('');
                index++;
                continue;
              }
              break;
            }
            const indent = next.match(/^ */)[0].length;
            if (indent <= marker.indent) break;
            content.push(next.slice(Math.min(indent, marker.indent + 2)));
            index++;
          }
          items.push(h('li', { key: items.length }, ...adviceBlocks(content, depth + 1)));
          item = adviceListMarker(lines[index]);
          if (item && item.indent === marker.indent && item.ordered === marker.ordered) index++;
        }
        blocks.push(h(marker.ordered ? 'ol' : 'ul', { key, start: marker.start }, ...items));
      } else {
        const paragraph = [line];
        while (index < lines.length && lines[index].trim() && !startsBlock(lines[index])) paragraph.push(lines[index++]);
        blocks.push(h('p', { key }, ...adviceInline(paragraph.join('\n'))));
      }
    }
  }
  return blocks;
}

function adviceExcerpt(lines) {
  const first = lines.find((line) => line.trim() && !/^(?:`{3,}|~{3,}|[-*_ ]{3,}$)/.test(line)) || '';
  const text = first.replace(/^(?:\s{0,3}>\s*)+/, '').replace(/^#{1,6}\s+(.+?)(?:\s+#+)?\s*$/, '$1').trim();
  return adviceInline(adviceListMarker(text)?.text || text, true).join('');
}

// ---- board-skin.js ----
const BOARD_CSS = `
.lp-page .lp-board-page {
  display: flex;
  overflow: hidden;
  padding: 0;
}

.lp-page .lp-board {
  --lp-board-gap: var(--lp-layout-gap, 12px);
  --lp-board-lane-width: 170px;
  display: flex;
  flex-direction: column;
  flex: 1;
  gap: var(--lp-board-gap);
  box-sizing: border-box;
  width: 100%;
  max-width: 1440px;
  min-width: 0;
  margin-inline: auto;
  padding: var(--lp-content-pad, 16px);
}

.lp-board-toolbar,
.lp-board-filters,
.lp-board-hint,
.lp-board-keys {
  display: flex;
  align-items: center;
  min-width: 0;
}

.lp-board-toolbar {
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 0 1px 11px;
  border-bottom: 1px solid var(--lp-workspace-line);
}

.lp-board-filters {
  flex-wrap: wrap;
  max-width: 100%;
  gap: 6px;
}

.lp-board-filters .lp-dd {
  width: min(132px, 100%);
}

.lp-page .lp-board-filters :is(.lp-dd-btn, .lp-input, .lp-btn-ghost) {
  font-size: var(--lp-workspace-meta);
  min-height: 29px;
}

.lp-page .lp-board-filters input[type="date"] {
  width: min(150px, 100%);
  min-width: 0;
  flex: none;
}

.lp-board-hint {
  flex-wrap: wrap;
  gap: 4px 10px;
  font-size: var(--lp-workspace-meta);
  color: var(--lp-workspace-text-muted);
}

.lp-board-keys { gap: 3px; }

.lp-board-keys kbd {
  padding: 1px 5px;
  border: 1px solid var(--lp-workspace-line);
  border-radius: 4px;
  background: var(--lp-workspace-surface);
  font: inherit;
  font-size: max(10px, calc(var(--lp-workspace-meta) - 1px));
  line-height: 1.4;
}

.lp-board-scroll {
  flex: 1;
  min-height: 0;
  margin-inline: -3px;
  padding: 2px 3px 6px;
  overflow: auto;
  overscroll-behavior: contain;
  scroll-padding: 46px 10px 10px;
}

.lp-board-scroll:focus-visible {
  outline-offset: -2px;
  border-radius: var(--lp-r-sm, 6px);
}

.lp-board-lanes {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--lp-board-gap);
  min-width: calc(4 * var(--lp-board-lane-width) + 3 * var(--lp-board-gap));
  min-height: clamp(236px, 49vh, 380px);
}

.lp-board .lp-col {
  --lp-board-status-color: var(--lp-workspace-text-muted);
  --lp-board-lane-surface: color-mix(in srgb, var(--lp-workspace-muted) 62%, var(--lp-workspace-surface));
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid var(--lp-workspace-line);
  border-radius: var(--lp-r-lg, 12px);
  background: var(--lp-board-lane-surface);
  transition: border-color var(--lp-workspace-motion), background-color var(--lp-workspace-motion);
}

.lp-board .lp-col[data-column="doing"] { --lp-board-status-color: var(--lp-workspace-accent); }
.lp-board .lp-col[data-column="blocked"] {
  --lp-board-status-color: var(--dsw-alias-state-warn-primary, var(--lp-workspace-text-muted));
}
.lp-board .lp-col[data-column="done"] {
  --lp-board-status-color: var(--dsw-alias-state-success-primary, var(--lp-workspace-text-muted));
}

.lp-board .lp-col[data-drop="inside"] {
  --lp-board-lane-surface: color-mix(in srgb, var(--lp-workspace-accent) 9%, var(--lp-workspace-surface));
  border-color: var(--lp-workspace-accent);
}

.lp-board .lp-col-head {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 44px;
  padding: 0 10px;
  border: 0;
  border-bottom: 1px solid var(--lp-workspace-line);
  border-radius: var(--lp-r-lg, 12px) var(--lp-r-lg, 12px) 0 0;
  background: var(--lp-board-lane-surface);
  box-shadow: none;
}

.lp-board .lp-col-head h2 {
  flex: 1;
  margin: 0;
  font-size: max(13px, calc(var(--lp-workspace-title) - 5px));
  font-weight: 650;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.lp-board-status,
.lp-board-count {
  display: grid;
  flex: none;
  place-items: center;
}

.lp-board-status {
  width: 24px;
  height: 24px;
  border-radius: var(--lp-r-sm, 6px);
  color: color-mix(in srgb, var(--lp-board-status-color) 80%, var(--lp-workspace-text-muted));
  background: color-mix(in srgb, var(--lp-board-status-color) 13%, var(--lp-board-lane-surface));
}

.lp-board-count {
  min-width: 16px;
  min-height: 19px;
  padding: 0 3px;
  border-radius: 999px;
  background: var(--lp-workspace-surface);
  color: var(--lp-workspace-text-muted);
  font-family: system-ui, sans-serif;
  font-size: var(--lp-workspace-meta);
  font-variant-numeric: tabular-nums;
}

.lp-board-cards {
  display: flex;
  flex-direction: column;
  flex: 1;
  gap: 8px;
  padding: 8px;
}

.lp-board .lp-col-space {
  flex: 1;
  min-height: 34px;
}

.lp-board-empty {
  display: grid;
  place-items: center;
  box-sizing: border-box;
  min-height: 62px;
  padding: 8px;
  border: 1px dashed color-mix(in srgb, var(--lp-board-status-color) 24%, var(--lp-workspace-line));
  border-radius: var(--lp-r, 8px);
  color: var(--lp-workspace-text-muted);
  font-size: var(--lp-workspace-meta);
  text-align: center;
}

.lp-board .lp-col[data-drop="inside"] .lp-board-empty {
  border-color: var(--lp-workspace-accent);
  color: var(--lp-workspace-accent);
}

.lp-board-create {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 7px;
  border: 1px solid transparent;
  border-radius: var(--lp-r-sm, 6px);
  background: transparent;
  color: var(--lp-workspace-text-muted);
  font: inherit;
  cursor: pointer;
  transition: background-color var(--lp-workspace-motion), color var(--lp-workspace-motion);
}

.lp-board-create:hover {
  background: var(--lp-workspace-accent-fill);
  color: var(--lp-workspace-accent);
}

.lp-board-create span { font-size: 16px; line-height: 1; }

.lp-board .lp-card {
  position: relative;
  box-sizing: border-box;
  min-width: 0;
  gap: 7px;
  padding: 10px;
  border-color: var(--lp-workspace-line);
  background: var(--lp-workspace-surface);
  cursor: grab;
  transition: border-color var(--lp-workspace-motion), box-shadow var(--lp-workspace-motion), opacity var(--lp-workspace-motion);
}

.lp-board:not([data-dragging="true"]) .lp-card:hover {
  border-color: color-mix(in srgb, var(--lp-workspace-accent) 40%, var(--lp-workspace-line));
  box-shadow: 0 2px 8px color-mix(in srgb, var(--lp-workspace-text-muted) 10%, transparent);
}

.lp-board .lp-card[data-done="true"] { opacity: 1; }
.lp-board .lp-card[data-done="true"] .lp-card-title { color: var(--lp-workspace-text-muted); }
.lp-board .lp-card[data-dragging="true"] { opacity: .5; cursor: grabbing; }

.lp-board .lp-card::after {
  position: absolute;
  inset-inline: 0;
  bottom: -6px;
  height: 2px;
  border-radius: 2px;
  background: var(--lp-workspace-accent);
  opacity: 0;
  content: '';
  pointer-events: none;
  transition: opacity var(--lp-workspace-motion);
}

.lp-board .lp-card[data-drop="before"]::after { top: -6px; bottom: auto; }
.lp-board .lp-card[data-drop]::after { opacity: 1; }

.lp-board-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
}

.lp-board .lp-card-title {
  display: -webkit-box;
  min-width: 0;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  font-size: max(12px, calc(var(--lp-task-fs, 20px) - 5px));
  font-weight: 650;
  line-height: 1.4;
  white-space: normal;
  overflow-wrap: anywhere;
}

.lp-board .lp-card-prio {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 4px;
  padding: 1px 5px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--lp-board-priority) 15%, var(--lp-workspace-surface));
  color: var(--lp-workspace-text-muted);
  font-size: max(10px, calc(var(--lp-workspace-meta) - 1px));
  font-variant-numeric: tabular-nums;
}

.lp-board .lp-card-prio::before {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--lp-board-priority);
  content: '';
}

.lp-board-labels,
.lp-board-deadline {
  display: flex;
  align-items: center;
  gap: 3px 4px;
  max-width: 100%;
}

.lp-board-labels { flex-wrap: wrap; }

.lp-page .lp-board :is(.lp-board-labels .lp-meta, .lp-board-deadline) {
  font-size: var(--lp-workspace-meta);
}

.lp-board-labels :is(.lp-tag, .lp-type, .lp-meta) {
  box-sizing: border-box;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lp-board-labels .lp-type { font-size: max(10px, calc(var(--lp-type-fs, 20px) - 9px)); }
.lp-board-labels .lp-tag { font-size: max(10px, calc(var(--lp-tag-fs, 20px) - 9px)); }

.lp-board-deadline {
  font-variant-numeric: tabular-nums;
  white-space: normal;
}

.lp-board-deadline svg { flex: none; }

@media (prefers-reduced-motion: no-preference) {
  .lp-board-lanes { animation: lp-workspace-enter var(--lp-workspace-motion) backwards; }
}
`;

if (typeof document !== 'undefined' && !document.getElementById('life-planner-board-styles')) {
  const sheet = document.createElement('style');
  sheet.id = 'life-planner-board-styles';
  sheet.textContent = BOARD_CSS;
  document.head.appendChild(sheet);
}

// ---- dialog-skin.js ----
const DIALOG_CSS = `
.lp-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: grid;
  place-items: center;
  box-sizing: border-box;
  padding: clamp(10px, 2.5vw, 24px);
  background: rgba(0, 0, 0, .44);
}

.lp-page .lp-modal {
  --lp-dialog-width: 550px;
  --lp-dialog-padding: clamp(12px, 2.3vw, 18px);
  --lp-dialog-surface: var(--lp-modal-bg, var(--dsw-alias-bg-base));
  --lp-dialog-muted: color-mix(in srgb, var(--lp-dialog-surface) 94%, var(--dsw-alias-label-primary));
  --lp-dialog-line: var(--lp-workspace-line);
  --lp-dialog-text-muted: var(--lp-workspace-text-muted);
  --lp-dialog-accent: var(--lp-workspace-accent);
  --lp-dialog-on-accent: var(--lp-workspace-on-accent);
  --lp-dialog-accent-fill: color-mix(in srgb, var(--lp-dialog-accent) 12%, var(--lp-dialog-surface));
  --lp-dialog-motion: var(--lp-workspace-motion);
  --lp-dialog-font: var(--lp-fs, 16px);
  --lp-dialog-meta: var(--lp-meta-fs, 14px);
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: min(var(--lp-dialog-width), 100%);
  max-height: min(88vh, 760px);
  min-width: 0;
  padding: 0;
  gap: 0;
  overflow: hidden;
  border: 1px solid var(--lp-dialog-line);
  border-radius: var(--lp-r-lg, 12px);
  background: var(--lp-dialog-surface);
  box-shadow: 0 14px 44px rgba(0, 0, 0, .22);
  font-size: var(--lp-dialog-font);
}

.lp-page .lp-item-editor { --lp-dialog-width: 530px; }
.lp-page .lp-confirm-modal { --lp-dialog-width: 390px; }
.lp-page .lp-mistake-preview { --lp-dialog-width: 680px; }
.lp-page .lp-settings { --lp-dialog-width: 700px; }

.lp-modal-heading,
.lp-modal-actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px 9px;
  padding-inline: var(--lp-dialog-padding);
}

.lp-modal-heading {
  justify-content: space-between;
  padding-block: 11px;
  border-bottom: 1px solid var(--lp-dialog-line);
}

.lp-modal-heading .lp-modal-title {
  min-width: 0;
  margin: 0;
  font-size: var(--lp-title-fs, 24px);
  font-weight: 650;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.lp-dialog-version {
  flex: none;
  color: var(--lp-dialog-text-muted);
  font-size: var(--lp-dialog-meta);
  font-variant-numeric: tabular-nums;
}

.lp-modal-body {
  display: flex;
  flex: 0 1 auto;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
  padding: 12px var(--lp-dialog-padding);
  overflow: auto;
  overscroll-behavior: contain;
}

.lp-modal-body > * { flex-shrink: 0; }

.lp-modal > .lp-modal-actions {
  flex-wrap: wrap;
  justify-content: flex-end;
  margin: 0;
  padding: 8px var(--lp-dialog-padding);
  border-top: 1px solid var(--lp-dialog-line);
  background: color-mix(in srgb, var(--lp-dialog-muted) 55%, var(--lp-dialog-surface));
}

.lp-modal-actions .lp-dialog-side-action { margin-inline-end: auto; }

.lp-page .lp-modal :is(.lp-input, .lp-select, .lp-dd-btn, .lp-btn, .lp-btn-ghost) {
  min-height: 30px;
  font-size: var(--lp-dialog-font);
  transition: background-color var(--lp-dialog-motion), border-color var(--lp-dialog-motion), box-shadow var(--lp-dialog-motion);
}

.lp-page .lp-modal :is(.lp-input, .lp-select, .lp-dd-btn) {
  min-width: 0;
  max-width: 100%;
  background: var(--lp-dialog-surface) !important;
  border-color: var(--lp-dialog-line);
  backdrop-filter: none;
}

.lp-page .lp-modal .lp-field :is(.lp-input, .lp-select) { width: 100%; }

.lp-page .lp-modal :is(.lp-input, .lp-select, .lp-dd-btn):focus-visible {
  border-color: var(--lp-dialog-accent);
  outline: 0;
  box-shadow: 0 0 0 2px var(--lp-dialog-accent-fill);
}

.lp-page .lp-modal input[type="range"].lp-input {
  min-height: 22px;
  padding: 0;
  accent-color: var(--lp-dialog-accent);
}

.lp-page .lp-modal .lp-input[type="color"] {
  padding-block: 3px;
  cursor: pointer;
}

.lp-modal textarea.lp-input {
  height: auto;
  resize: vertical;
}

.lp-page .lp-modal .lp-btn {
  color: var(--lp-dialog-on-accent);
  background: var(--lp-dialog-accent);
  border-color: var(--lp-dialog-accent);
}

.lp-page .lp-modal .lp-btn:not(:disabled):hover {
  background: color-mix(in srgb, var(--lp-dialog-accent) 90%, var(--dsw-alias-label-primary));
}

.lp-page .lp-modal .lp-btn-ghost:hover:not(:disabled) {
  background: var(--lp-dialog-muted);
}

.lp-page .lp-modal :is(.lp-btn, .lp-btn-ghost) {
  height: auto;
  white-space: normal;
  padding: 4px 10px;
}

.lp-modal .lp-field {
  min-width: 0;
  gap: 3px;
  color: var(--lp-dialog-text-muted);
  font-size: var(--lp-dialog-meta);
}

.lp-modal .lp-field > :is(label, span) {
  font-size: var(--lp-dialog-meta);
  overflow-wrap: anywhere;
}

.lp-page .lp-modal :is(.lp-meta, .lp-pop-list) {
  margin: 0;
  color: var(--lp-dialog-text-muted);
  font-size: var(--lp-dialog-meta);
  white-space: normal;
  overflow-wrap: anywhere;
}

.lp-modal .lp-pre-block {
  display: grid;
  gap: 4px;
}

.lp-modal .lp-pre-body {
  padding: 8px 10px;
  border: 1px solid var(--lp-dialog-line);
  border-radius: var(--lp-r, 8px);
  background: var(--lp-dialog-muted);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  line-height: 1.55;
}

.lp-modal :is(.lp-err, .lp-feedback) { margin: 0; }

.lp-modal .lp-dialog-grid,
.lp-modal .lp-row2,
.lp-settings .lp-setting-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(182px, 100%), 1fr));
  gap: 8px 10px;
  align-items: start;
  min-width: 0;
}

.lp-dialog-stack,
.lp-dialog-options,
.lp-dialog-disclosure-body {
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-width: 0;
}

.lp-dialog-options { gap: 6px; }

.lp-dialog-inline,
.lp-dialog-check,
.lp-modal .lp-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.lp-modal .lp-toolbar { padding: 0; border: 0; }
.lp-modal .lp-toolbar > .lp-input:not([type="range"]),
.lp-dialog-inline > .lp-input { flex: 1 1 min(120px, 100%); width: auto; }
.lp-modal .lp-toolbar > input[type="range"] { flex: 1 1 120px; width: auto; }
.lp-dialog-check input { margin: 0; }

.lp-dialog-disclosure {
  min-width: 0;
  border: 1px solid var(--lp-dialog-line);
  border-radius: var(--lp-r, 8px);
  background: var(--lp-dialog-surface);
}

.lp-dialog-disclosure > summary {
  display: flex;
  box-sizing: border-box;
  align-items: center;
  min-height: 32px;
  padding: 5px 9px;
  gap: 8px;
  border-radius: inherit;
  background: color-mix(in srgb, var(--lp-dialog-muted) 48%, var(--lp-dialog-surface));
  cursor: pointer;
  list-style: none;
  font-weight: 550;
}

.lp-dialog-disclosure > summary:hover { background: var(--lp-dialog-muted); }
.lp-dialog-disclosure > summary::-webkit-details-marker { display: none; }
.lp-dialog-disclosure > summary .lp-chevron {
  color: var(--lp-dialog-text-muted);
  margin-inline: 1px 2px;
  transition: transform var(--lp-dialog-motion);
}
.lp-dialog-disclosure[open] > summary .lp-chevron { transform: rotate(45deg); }

.lp-dialog-disclosure-hint {
  flex: none;
  margin-inline-start: auto;
  color: var(--lp-dialog-text-muted);
  font-size: var(--lp-dialog-meta);
  font-weight: 400;
}

.lp-dialog-disclosure-body {
  padding: 9px;
  border-top: 1px solid var(--lp-dialog-line);
}

.lp-page .lp-settings > .lp-modal-body {
  padding: 0;
  overflow: hidden;
}

.lp-page .lp-settings .lp-settings-layout { flex: 1; flex-shrink: 1; }
.lp-settings-collections { grid-template-columns: repeat(auto-fit, minmax(min(250px, 100%), 1fr)); align-items: start; }
.lp-settings-classification > .lp-dialog-disclosure { grid-column: 1 / -1; }

@keyframes lp-dialog-fade { from { opacity: .65; } to { opacity: 1; } }

@media (prefers-reduced-motion: no-preference) {
  .lp-modal,
  .lp-dialog-disclosure[open] > .lp-dialog-disclosure-body {
    animation: lp-dialog-fade var(--lp-dialog-motion);
  }
}
`;

if (typeof document !== 'undefined' && !document.getElementById('life-planner-dialog-styles')) {
  const sheet = document.createElement('style');
  sheet.id = 'life-planner-dialog-styles';
  sheet.textContent = DIALOG_CSS;
  document.head.appendChild(sheet);
}

// ---- grading.js ----
// Injected by build-client from the same policy table as offline grading.
const gradingPresets = {"lenient":"+++0+","neutral":"+0--0","strict":"0----"};

function gradingCode(value) {
  return value?.startsWith('custom:') ? value.slice(7) : gradingPresets[value];
}

function gradingFields(t, value, change, inherited = true, disabled = false, globalPolicy = 'neutral') {
  const mode = value?.startsWith('custom:') ? 'custom' : value;
  const rules = gradingCode(value === 'inherit' ? globalPolicy : value);
  const options = [...(inherited ? ['inherit'] : []), 'lenient', 'neutral', 'strict', 'custom'];
  return dialogSelect(t('studyGrading'), {
    value: mode, disabled,
    options: options.map(key => ({ value: key, label: t('studyGrading_' + key) })),
    onChange: key => change(key === 'custom' ? 'custom:' + (rules || gradingPresets.neutral) : key),
  });
}

function gradingRules(t, value, change, disabled = false, globalPolicy = 'neutral') {
  const custom = value?.startsWith('custom:');
  const effective = value === 'inherit' ? globalPolicy : value;
  const rules = gradingCode(effective);
  const hint = value === 'inherit' ? t('studyGrading_inherit') + ' · ' +
    t('studyGrading_' + (effective.startsWith('custom:') ? 'custom' : effective)) : undefined;
  const labels = ['hintOne','hintTwo','hintThree','hintFour','gradePartial'];
  const outcomes = ['+', '0', '-'].map((key, index) => ({ value: key, label: t(['gradeRight','gradeHold','gradeWrong'][index]) }));
  return h('div', { className: 'lp-field' },
    h('div', { className: 'lp-meta' }, t('gradeGoal')),
    rules ? h(DialogDisclosure, { title: t('gradeRules'), hint, open: custom ? true : undefined },
      h('p', { className: 'lp-meta' }, t('gradeExplain')),
      ...labels.map((label, index) => h('div', { key: label, style: {
        display: 'grid', alignItems: 'center', gridTemplateColumns: 'minmax(0,1fr) minmax(130px,.65fr)', gap: 10, padding: '5px 0',
      } }, h('span', null, t(label)), custom ? h(Dropdown, {
        label: t(label), options: outcomes, value: rules[index], disabled,
        onChange: key => change('custom:' + rules.slice(0, index) + key + rules.slice(index + 1)),
      }) : h('span', null, outcomes.find(o => o.value === rules[index])?.label)))) : null);
}

// ---- study-activity.js ----
const STUDY_ACTIVITY_SAMPLE = 15000;
const STUDY_ACTIVITY_IDLE = 300000;
const STUDY_ACTIVITY_MAX_SPAN = 45000;
const studyActivityReports = new Map();
let lastStudyView;

function createStudyClock({ now, visible, report, lastActivity = now() }) {
  let start = null;
  const sample = (stop = false) => {
    const at = now();
    const idleAt = lastActivity + STUDY_ACTIVITY_IDLE;
    if (start !== null && at - start <= STUDY_ACTIVITY_MAX_SPAN) {
      const end = Math.min(at, idleAt);
      if (end > start) report(start, end);
    }
    start = !stop && visible() && at < idleAt ? at : null;
  };
  return {
    sample,
    activity() {
      const at = now();
      const resume = start === null || at >= lastActivity + STUDY_ACTIVITY_IDLE || at - start > STUDY_ACTIVITY_MAX_SPAN;
      if (resume) sample(true);
      lastActivity = at;
      if (resume) sample();
    },
    stop() { sample(true); return lastActivity; },
  };
}

async function sendStudyActivity(sessionId, state) {
  if (state.sending || state.retry) return;
  state.spans = state.spans.filter((span) => span.from >= Date.now() - STUDY_ACTIVITY_IDLE);
  if (state.spans.length === 0) { studyActivityReports.delete(sessionId); return; }
  state.sending = true;
  const spans = state.spans.slice(0, 32);
  try {
    const response = await fetch(new URL('life-planner/api/habit.beat', document.baseURI), {
      method: 'POST', keepalive: true, signal: AbortSignal.timeout(10000),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId, spans }),
    });
    if (response.ok || [400, 403].includes(response.status)) state.spans.splice(0, spans.length);
    else throw new Error('Study activity report could not be sent');
  } catch {
    state.retry = setTimeout(() => {
      state.retry = null;
      sendStudyActivity(sessionId, state);
    }, 5000);
  } finally {
    state.sending = false;
  }
  if (!state.retry) sendStudyActivity(sessionId, state);
}

function queueStudyActivity(sessionId, from, to) {
  const state = studyActivityReports.get(sessionId) || { spans: [], sending: false, retry: null };
  state.spans.push({ from, to });
  studyActivityReports.set(sessionId, state);
  sendStudyActivity(sessionId, state);
}

function watchStudyActivity(sessionId, element, reportSpan = (from, to) => queueStudyActivity(sessionId, from, to)) {
  const now = Date.now();
  const clock = createStudyClock({
    now: Date.now,
    lastActivity: lastStudyView?.sessionId === sessionId && now - lastStudyView.at < 1000 ? lastStudyView.activity : now,
    visible: () => {
      if (document.visibilityState !== 'visible' || !document.hasFocus()) return false;
      const view = element();
      return Boolean(view?.checkVisibility?.({ visibilityProperty: true }) ?? view?.getClientRects().length);
    },
    report: reportSpan,
  });
  const activity = () => clock.activity();
  const stop = () => clock.stop();
  const onVisibility = () => document.visibilityState === 'visible' ? activity() : stop();
  const events = ['pointerdown', 'keydown', 'wheel', 'input'];
  for (const event of events) document.addEventListener(event, activity, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('focus', activity);
  window.addEventListener('blur', stop);
  window.addEventListener('pagehide', stop);
  const timer = setInterval(() => clock.sample(), STUDY_ACTIVITY_SAMPLE);
  clock.sample();
  return () => {
    clearInterval(timer);
    for (const event of events) document.removeEventListener(event, activity);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('focus', activity);
    window.removeEventListener('blur', stop);
    window.removeEventListener('pagehide', stop);
    lastStudyView = { sessionId, at: Date.now(), activity: clock.stop() };
  };
}

// ---- tree-skin.js ----
const TREE_CSS = `
.lp-page .lp-tree-page {
  padding: 0;
  overscroll-behavior: contain;
}

.lp-tree-workspace {
  box-sizing: border-box;
  width: 100%;
  max-width: 1180px;
  margin-inline: auto;
  padding: var(--lp-content-pad, 16px);
}

.lp-tree-empty {
  display: grid;
  justify-items: center;
  gap: 7px;
  max-width: 460px;
  margin: clamp(12px, 6vh, 52px) auto 0;
  padding: clamp(18px, 5vw, 30px) 16px;
  text-align: center;
}

.lp-tree-empty h2 {
  margin: 4px 0 0;
  font-size: var(--lp-workspace-title);
  font-weight: 650;
  line-height: 1.3;
}

.lp-tree-empty p {
  max-width: 34ch;
  margin: 0;
  color: var(--lp-workspace-text-muted);
  font-size: var(--lp-workspace-body);
  text-wrap: pretty;
}

.lp-page .lp-tree-empty .lp-btn {
  gap: 5px;
  height: 31px;
  margin-top: 6px;
  font-size: var(--lp-workspace-meta);
}

.lp-tree-toolbar,
.lp-tree-status-filters,
.lp-tree-toolbar-actions,
.lp-tree-fold-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  min-width: 0;
}

.lp-tree-toolbar {
  gap: 8px 10px;
  padding-bottom: 11px;
  border-bottom: 1px solid var(--lp-workspace-line);
  margin-bottom: 12px;
}

.lp-page .lp-tree-toolbar .lp-search {
  flex: 1 1 160px;
  min-width: min(160px, 100%);
  min-height: 30px;
  padding: 4px 9px;
  border-radius: var(--lp-r, 8px);
  font-size: var(--lp-workspace-meta);
  background: var(--lp-workspace-surface);
}

.lp-tree-status-filters {
  gap: 2px;
  max-width: 100%;
  padding: 2px;
  border-radius: var(--lp-r, 8px);
  background: var(--lp-workspace-muted);
}

.lp-page .lp-tree-status-filters .lp-chip {
  height: 25px;
  padding-inline: 7px;
  color: var(--lp-workspace-text-muted);
  border: 1px solid transparent;
  border-radius: var(--lp-r-sm, 6px);
  font-size: var(--lp-workspace-meta);
  white-space: nowrap;
}

.lp-page .lp-tree-status-filters .lp-chip[data-active="true"] {
  color: var(--dsw-alias-label-primary);
  border-color: var(--lp-workspace-line);
  background: var(--lp-workspace-surface);
}

.lp-tree-toolbar-actions .lp-dd { width: min(128px, 100%); }

.lp-page .lp-tree-toolbar-actions :is(.lp-btn-ghost, .lp-dd-btn) {
  min-height: 30px;
  padding-inline: 8px;
  font-size: var(--lp-workspace-meta);
}

.lp-tree-content {
  min-height: 200px;
  padding-bottom: 20px;
}

.lp-tree-content .lp-group {
  margin: 0 0 9px;
}

.lp-tree-content .lp-group-head {
  min-height: 36px;
  padding: 3px 8px;
  box-sizing: border-box;
  border-color: var(--lp-workspace-line);
  border-radius: var(--lp-r-lg, 12px) var(--lp-r-lg, 12px) 0 0;
  background: color-mix(in srgb, var(--lp-workspace-muted) 72%, transparent);
}

.lp-tree-content .lp-group-head:last-child {
  border-bottom: 0;
  border-radius: inherit;
}

.lp-tree-group-toggle {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 7px;
  min-width: 0;
  min-height: 28px;
  padding: 0 2px;
  background: transparent;
  color: inherit;
  border: 0;
  border-radius: var(--lp-r-sm, 6px);
  text-align: start;
  font: inherit;
  cursor: pointer;
}

.lp-tree-group-toggle:hover { color: var(--dsw-alias-label-primary); }

.lp-tree-group-label {
  flex: 1;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--dsw-alias-label-primary);
  font-size: var(--lp-workspace-body);
  font-weight: 650;
}

.lp-tree-group-count {
  flex: none;
  min-width: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--lp-workspace-surface);
  color: var(--lp-workspace-text-muted);
  text-align: center;
  font-size: var(--lp-workspace-meta);
  font-variant-numeric: tabular-nums;
}

.lp-tree-content .lp-group-add {
  flex: none;
  border-color: transparent;
}

.lp-tree-content .lp-group-add:hover {
  background: var(--lp-workspace-accent-fill);
  opacity: 1;
}

.lp-tree-group-body { padding: 4px; }
.lp-tree-content .lp-tree-flat-row { margin: 2px 4px; }
.lp-tree-content .lp-group[data-drop="inside"] {
  outline: 2px solid var(--lp-accent, var(--dsw-alias-brand-primary));
  outline-offset: -2px;
}

.lp-tree-content .lp-children {
  margin-left: 15px;
  padding-left: 3px;
  border-color: var(--lp-workspace-line);
}

.lp-page .lp-tree-workspace .lp-row {
  min-width: 0;
  min-height: 31px;
  padding: 5px 6px;
  gap: 6px;
}

.lp-tree-row-leading {
  display: grid;
  flex: none;
  grid-template-columns: 14px 3px 14px 15px;
  place-items: center;
  gap: 4px;
}

.lp-tree-row-leading input { margin: 0; }
.lp-tree-row-leading .lp-prio { align-self: center; }

.lp-tree-row-content {
  display: flex;
  flex: 1;
  align-items: center;
  flex-wrap: wrap;
  gap: 3px 9px;
  min-width: 0;
}

.lp-tree-row-name {
  display: grid;
  flex: 1 1 136px;
  gap: 2px;
  min-width: 0;
}

.lp-page .lp-tree-workspace .lp-row .lp-title {
  font-size: max(12px, calc(var(--lp-task-fs, 20px) - 5px));
}

.lp-tree-row-name > .lp-title {
  justify-self: start;
  max-width: 100%;
}

.lp-tree-row-name .lp-inline {
  box-sizing: border-box;
  width: 100%;
}

.lp-tree-row-details,
.lp-tree-row-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px 5px;
  min-width: 0;
}

.lp-tree-row-details:empty,
.lp-tree-row-tags:empty {
  display: none;
}

.lp-page .lp-tree-workspace .lp-row :is(.lp-meta, .lp-badge, .lp-progress) {
  font-size: var(--lp-workspace-meta);
  font-variant-numeric: tabular-nums;
}

.lp-tree-row-tags :is(.lp-type, .lp-tag, .lp-meta) {
  box-sizing: border-box;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lp-tree-row-tags .lp-type { font-size: max(10px, calc(var(--lp-type-fs, 20px) - 9px)); }
.lp-tree-row-tags .lp-tag { font-size: max(10px, calc(var(--lp-tag-fs, 20px) - 9px)); }

.lp-tree-entry > .lp-actions { opacity: 0; }

.lp-tree-entry:is(:hover, :focus-within, [data-selected="true"]) > .lp-actions {
  opacity: 1;
}

.lp-tree-no-match {
  min-height: 82px;
  padding: 10px;
  text-align: center;
}

@media (prefers-reduced-motion: no-preference) {
  .lp-tree-empty { animation: lp-workspace-enter var(--lp-workspace-motion) backwards; }
}
`;

if (typeof document !== 'undefined' && !document.getElementById('life-planner-tree-styles')) {
  const sheet = document.createElement('style');
  sheet.id = 'life-planner-tree-styles';
  sheet.textContent = TREE_CSS;
  document.head.appendChild(sheet);
}

// ---- workspace-skin.js ----
const VIEW_SURFACES_CSS = `
.lp-page {
  --lp-workspace-accent: var(--lp-accent, var(--dsw-alias-brand-primary));
  --lp-workspace-on-accent: var(--lp-clawd-on-accent, var(--lp-accent-ink, var(--dsw-alias-bg-base)));
  --lp-workspace-surface: var(--lp-clawd-card, var(--lp-surface-bg, var(--dsw-alias-bg-base)));
  --lp-workspace-muted: color-mix(in srgb, var(--lp-workspace-surface) 95%, var(--dsw-alias-label-primary));
  --lp-workspace-accent-fill: color-mix(in srgb, var(--lp-workspace-accent) 12%, var(--lp-workspace-surface));
  --lp-workspace-text-muted: var(--dsw-alias-label-secondary);
  --lp-workspace-line: var(--lp-clawd-outline, var(--dsw-alias-border-l2));
  --lp-workspace-motion: 180ms ease;
  --lp-workspace-title: var(--lp-title-fs, 24px);
  --lp-workspace-body: var(--lp-fs, 16px);
  --lp-workspace-meta: var(--lp-meta-fs, 14px);
}

.lp-page .lp-workspace-primary {
  color: var(--lp-workspace-on-accent);
  background: var(--lp-workspace-accent);
  border-color: var(--lp-workspace-accent);
}

.lp-workspace-card {
  min-width: 0;
  box-sizing: border-box;
  border: 1px solid var(--lp-workspace-line);
  border-radius: var(--lp-r-lg, 12px);
  background: var(--lp-workspace-surface);
}

.lp-empty-symbol {
  display: grid;
  flex: none;
  place-items: center;
  width: 35px;
  height: 35px;
  border-radius: var(--lp-r, 8px);
  background: var(--lp-workspace-accent-fill);
  color: var(--lp-workspace-accent);
}

.lp-workspace-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--lp-workspace-text-muted);
}

.lp-chevron {
  display: inline-block;
  box-sizing: border-box;
  flex: none;
  width: 6px;
  height: 6px;
  border: solid currentColor;
  border-width: 0 1.5px 1.5px 0;
  transform: rotate(45deg);
}

.lp-chevron[data-direction="right"] { transform: rotate(-45deg); }

@keyframes lp-workspace-enter {
  from { opacity: .7; }
  to { opacity: 1; }
}
`;

if (typeof document !== 'undefined' && !document.getElementById('life-planner-workspace-styles')) {
  const sheet = document.createElement('style');
  sheet.id = 'life-planner-workspace-styles';
  sheet.textContent = VIEW_SURFACES_CSS;
  document.head.appendChild(sheet);
}

// ---- views/archive.js ----
function ArchiveView(props) {
  const t = props.t;
  const byId = new Map(props.items.map((item) => [item.id, item]));
  const [collapsed, setCollapsed] = React.useState(new Set());

  // Keep archived nodes plus the ancestors that explain where they sat; the
  // rest of the tree stays hidden so the page reads like a pruned work tree.
  const keep = new Set();
  for (const item of props.items) {
    if (!item.derived.archived) continue;
    keep.add(item.id);
    let node = item.parentId ? byId.get(item.parentId) : null;
    while (node) {
      keep.add(node.id);
      node = node.parentId ? byId.get(node.parentId) : null;
    }
  }
  const items = props.items.filter((item) => keep.has(item.id));
  const map = childrenMap(items);

  const toggle = (id) => {
    const next = new Set(collapsed);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setCollapsed(next);
  };

  const renderLevel = (parentId) => {
    const list = map.get(parentId) || [];
    if (list.length === 0) return null;
    return h('div', { className: parentId ? 'lp-children' : undefined }, list.map(renderNode));
  };

  const renderNode = (item) => {
    const kids = map.get(item.id) || [];
    const open = !collapsed.has(item.id);
    const archived = Boolean(item.derived.archived);
    return h(
      'div',
      { key: item.id, className: 'lp-node' },
      h(
        'div',
        {
          className: 'lp-row',
          'data-context': String(!archived),
          'data-done': String(item.derived.done),
        },
        kids.length > 0
          ? h(
              'button',
              { className: 'lp-caret', onClick: () => toggle(item.id), 'aria-label': item.title },
              open ? '▾' : '▸',
            )
          : h('span', { className: 'lp-caret', 'data-empty': 'true' }, '▸'),
        h('span', { className: 'lp-ico', 'data-kind': item.kind, style: item.taskType ? { color: colorOfName(item.taskType, props.colorOverrides) } : undefined }, KIND_GLYPH[item.kind] || '○'),
        h('span', { className: 'lp-title', title: item.title }, item.title),
        archived
          ? h(
              'span',
              { className: 'lp-meta' },
              `${t('archivedAt')} ${item.archivedAt ? new Date(item.archivedAt).toLocaleDateString() : '-'}`,
            )
          : null,
        archived
          ? h(
              'span',
              { className: 'lp-actions', style: { opacity: 1 } },
              h('button', { className: 'lp-btn-ghost', onClick: () => props.onRestore(item) }, t('restore')),
            )
          : null,
      ),
      kids.length > 0 && open ? renderLevel(item.id) : null,
    );
  };

  return h('div', { className: 'lp-archive-content' },
    items.length ? renderLevel(null) : h('div', { className: 'lp-empty' }, t('emptyArchive')),
    h('section', { className: 'lp-card lp-archive-trash' },
      h('header', { className: 'lp-trash-heading' },
        h('h2', null, t('trashTitle')),
        h('span', { className: 'lp-meta' }, t('trashHint'))),
      props.trashError ? h('div', { className: 'lp-err', role: 'alert' }, props.trashError) : null,
      props.trash?.length ? h('ul', { className: 'lp-trash-list' }, props.trash.map((item) =>
        h('li', { key: item.id, className: 'lp-trash-row' },
          h('span', { className: 'lp-trash-title' }, item.title),
          h('time', { className: 'lp-meta', dateTime: item.deletedAt }, new Date(item.deletedAt).toLocaleString()),
          h('button', { className: 'lp-btn-ghost', type: 'button', disabled: props.busy,
            'aria-label': `${t('trashUndo')} · ${item.title}`, onClick: () => props.onUndo(item.id) }, t('trashUndo'))))) :
        !props.trashError && h('div', { className: 'lp-empty' }, t(props.trash ? 'trashEmpty' : 'loading'))));
}

// ---- views/board.js ----
const BOARD_ICON_PATHS = {
  todo: 'M5 4h14v16H5z M8 9h8 M8 13h6',
  doing: 'M12 7v5l3 2 M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z',
  blocked: 'M4 12a8 8 0 1 1 16 0 8 8 0 0 1-16 0Z M8.5 15.5l7-7',
  done: 'M4 12a8 8 0 1 1 16 0 8 8 0 0 1-16 0Z M8.5 12l2.3 2.3 4.6-4.6',
  time: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z M12 7v5l3.5 2',
};

function BoardIcon({ name }) {
  return h('svg', {
    viewBox: '0 0 24 24',
    width: 14,
    height: 14,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    focusable: 'false',
  }, h('path', { d: BOARD_ICON_PATHS[name] }));
}

function BoardView(props) {
  const t = props.t;
  const byId = new Map(props.items.map((item) => [item.id, item]));
  const [filterDim, setFilterDim] = React.useState('');
  const [filterValue, setFilterValue] = React.useState('');
  const [beforeDate, setBeforeDate] = React.useState('');
  const dragging = React.useRef(null);
  const [draggedId, setDraggedId] = React.useState('');
  const [dropTarget, setDropTarget] = React.useState('');
  const canMove = (item, from, to) => {
    if (from === to) return true;
    if (item.derived.studyTask) return from !== 'done' && (to === 'todo' || to === 'doing');
    return !item.derived.studyManaged || (from !== 'done' && to !== 'done');
  };
  const endDrag = () => {
    dragging.current = null;
    setDraggedId('');
    setDropTarget('');
  };
  const drop = (event, column, anchorId, after) => {
    const source = dragging.current;
    if (!source) return;
    event.preventDefault();
    event.stopPropagation();
    endDrag();
    if (source.item.id !== anchorId && canMove(source.item, source.column, column)) {
      props.onMove({ id: source.item.id, column, anchorId, after });
    }
  };
  const dragOver = (event, column, key, anchorId) => {
    const source = dragging.current;
    if (!source) return;
    event.preventDefault();
    event.stopPropagation();
    const allowed = source.item.id !== anchorId && canMove(source.item, source.column, column);
    event.dataTransfer.dropEffect = allowed ? 'move' : 'none';
    setDropTarget(allowed ? key : '');
  };
  const afterMiddle = (event) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return event.clientY >= bounds.top + bounds.height / 2;
  };
  const tagSet = new Set();
  const typeSet = new Set();
  for (const item of props.items) {
    for (const tag of item.tags || []) tagSet.add(tag);
    if (item.taskType) typeSet.add(item.taskType);
  }
  const valueOptions =
    filterDim === 'tag'
      ? Array.from(tagSet).map((name) => ({ value: name, label: name }))
      : filterDim === 'type'
        ? Array.from(typeSet).map((name) => ({ value: name, label: name }))
        : filterDim === 'priority'
          ? [
              { value: 'low', label: t('toneLow') },
              { value: 'medium', label: t('toneMedium') },
              { value: 'high', label: t('toneHigh') },
              { value: 'highest', label: t('toneHighest') },
            ]
          : filterDim === 'due'
            ? [
                { value: 'overdue', label: t('dueOverdue') },
                { value: 'today', label: t('dueToday') },
                { value: 'soon', label: t('dueSoon') },
                { value: 'none', label: t('dueNone') },
                { value: 'before', label: t('dueBefore') },
              ]
            : [];
  const matchesFilter = (item) => {
    if (!filterDim || !filterValue) return true;
    if (filterDim === 'tag') return (item.tags || []).includes(filterValue);
    if (filterDim === 'type') return item.taskType === filterValue;
    if (filterDim === 'priority') return toneOf(item.priority).key === filterValue;
    if (filterDim === 'due') {
      if (filterValue === 'overdue') return isOverdue(item);
      if (filterValue === 'none') return !item.dueAt;
      if (filterValue === 'before') {
        if (!beforeDate) return true;
        if (!item.dueAt) return false;
        return dayKey(new Date(item.dueAt)) < beforeDate;
      }
      if (!item.dueAt) return false;
      const days = (new Date(item.dueAt).getTime() - Date.now()) / 86400000;
      if (filterValue === 'today') return days >= 0 && days < 1;
      if (filterValue === 'soon') return days >= 0 && days <= 3;
    }
    return true;
  };
  const buckets = { todo: [], doing: [], blocked: [], done: [] };
  for (const item of props.items) {
    if (item.derived.archived) continue;
    if (!matchesFilter(item)) continue;
    const column = item.derived.boardColumn || (item.derived.done ? 'done' :
      item.status === 'blocked' || displayBlockers(item, byId, props.items).length > 0 ? 'blocked' :
        item.status === 'doing' ? 'doing' : 'todo');
    buckets[column].push(item);
  }
  for (const list of Object.values(buckets)) {
    list.sort(compareBoardItems);
  }
  const columns = [
    { key: 'todo', label: t('colTodo') },
    { key: 'doing', label: t('colDoing') },
    { key: 'blocked', label: t('colBlocked') },
    { key: 'done', label: t('colDone') },
  ];
  const onCardKey = (item, column, index, event) => {
    const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    if (!event.altKey || !keys.includes(event.key)) return keyActivate(() => props.onEdit(item))(event);
    event.preventDefault();
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const after = event.key === 'ArrowDown';
      const anchor = buckets[column][index + (after ? 1 : -1)];
      if (anchor) props.onMove({ id: item.id, column, anchorId: anchor.id, after });
      return;
    }
    const position = columns.findIndex((entry) => entry.key === column);
    const target = columns[position + (event.key === 'ArrowRight' ? 1 : -1)];
    if (target && canMove(item, column, target.key)) props.onMove({ id: item.id, column: target.key });
  };
  const dateFilter = filterDim === 'due' && filterValue === 'before';
  const filterActive = Boolean(filterValue && (!dateFilter || beforeDate));

  const renderCard = (item, column, index) => {
    const priority = item.priority;
    const deadline = item.dueAt ? toLocalInput(item.dueAt).replace('T', ' ') : '';
    const overdue = isOverdue(item);
    return h(
      'div',
      {
        key: item.id,
        className: 'lp-card',
        tabIndex: 0,
        role: 'button',
        draggable: true,
        'data-item-id': item.id,
        'aria-keyshortcuts': 'Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight',
        'data-drop': dropTarget === item.id + ':after' ? 'after'
          : dropTarget === item.id + ':before' ? 'before' : undefined,
        'data-done': String(item.derived.done),
        'data-dragging': draggedId === item.id ? 'true' : undefined,
        onClick: () => props.onEdit(item),
        onKeyDown: (event) => onCardKey(item, column, index, event),
        onDragStart: (event) => {
          dragging.current = { item, column };
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('application/x-life-planner-board-task', item.id);
          setDraggedId(item.id);
        },
        onDragEnd: endDrag,
        onDragOver: (event) => dragOver(event, column, item.id + (afterMiddle(event) ? ':after' : ':before'), item.id),
        onDrop: (event) => drop(event, column, item.id, afterMiddle(event)),
      },
      h('div', { className: 'lp-board-card-head' },
        h('div', { className: 'lp-card-title', title: item.title }, item.title),
        priority != null ? h('span', {
          className: 'lp-card-prio',
          title: `${t('priorityLabel')} ${priority}`,
          style: { '--lp-board-priority': toneOf(priority).color },
        }, `P${priority}`) : null,
      ),
      item.taskType || item.tags?.length || item.location ? h('div', { className: 'lp-board-labels' },
        item.taskType
          ? h(TypeChip, { type: item.taskType, fallback: t('typeNone'), colorOverrides: props.colorOverrides })
          : null,
        h(TagChips, { item, colorOverrides: props.colorOverrides }),
      ) : null,
      deadline ? h('time', {
        className: 'lp-meta lp-board-deadline',
        dateTime: item.dueAt,
        'data-overdue': String(overdue),
        title: `${t(overdue ? 'dueOverdue' : 'dueLabel')} ${deadline}`,
      }, h(BoardIcon, { name: 'time' }), deadline) : null,
    );
  };

  return h(
    'div',
    { className: 'lp-board', 'data-dragging': draggedId ? 'true' : undefined },
    h(
      'div',
      { className: 'lp-board-toolbar' },
      h('div', { className: 'lp-board-filters' },
        h(Dropdown, {
          value: filterDim,
          onChange: (next) => {
            setFilterDim(next);
            setFilterValue('');
          },
          options: [
            { value: '', label: t('filterNone') },
            { value: 'tag', label: t('filterTag') },
            { value: 'type', label: t('filterType') },
            { value: 'priority', label: t('filterPriority') },
            { value: 'due', label: t('filterDue') },
          ],
        }),
        filterDim ? h(Dropdown, {
          value: filterValue,
          onChange: setFilterValue,
          placeholder: t('filterValue'),
          options: valueOptions,
        }) : null,
        dateFilter ? h('input', {
          className: 'lp-input',
          type: 'date',
          'aria-label': t('dueBefore'),
          value: beforeDate,
          onChange: (event) => setBeforeDate(event.target.value),
        }) : null,
        filterValue ? h('button', {
          className: 'lp-btn-ghost',
          type: 'button',
          onClick: () => {
            setFilterDim('');
            setFilterValue('');
          },
        }, t('filterClear')) : null,
      ),
      h('div', { className: 'lp-board-hint', title: t('boardDragHint') },
        h('span', null, t('boardDragAction')),
        h('span', { className: 'lp-board-keys' },
          h('kbd', null, 'Alt'), h('span', { 'aria-hidden': true }, '+'), h('kbd', null, t('boardArrowKeys')),
        ),
      ),
    ),
    h('div', { className: 'lp-board-scroll', role: 'region', tabIndex: 0, 'aria-label': t('tabBoard') },
      h('div', { className: 'lp-board-lanes' }, columns.map((column) => {
        const cards = buckets[column.key];
        const isDropColumn = dropTarget === column.key || cards.some((item) =>
          dropTarget === item.id + ':before' || dropTarget === item.id + ':after');
        let empty = t(filterActive ? 'boardNoMatches' : 'boardEmpty');
        if (isDropColumn) empty = t('boardDropHere');
        else if (!filterActive && !draggedId && column.key === 'todo' && props.onCreate) {
          empty = h('button', {
            className: 'lp-board-create',
            type: 'button',
            onClick: props.onCreate,
          }, h('span', { 'aria-hidden': true }, '+'), t('newTask'));
        }
        return h(
          'section',
          {
            key: column.key,
            className: 'lp-col',
            'aria-label': column.label,
            'data-column': column.key,
            'data-drop': isDropColumn ? 'inside' : undefined,
            onDragOver: (event) => dragOver(event, column.key, column.key),
            onDragLeave: (event) => {
              if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropTarget('');
            },
            onDrop: (event) => drop(event, column.key),
          },
          h('header', { className: 'lp-col-head' },
            h('span', { className: 'lp-board-status' }, h(BoardIcon, { name: column.key })),
            h('h2', null, column.label),
            h('span', { className: 'lp-board-count' }, cards.length),
          ),
          h('div', { className: 'lp-board-cards' },
            cards.length
              ? cards.map((item, index) => renderCard(item, column.key, index))
              : h('div', { className: 'lp-board-empty' }, empty),
            h('div', { className: 'lp-col-space', 'aria-hidden': true }),
          ),
        );
      })),
    ),
  );
}

// ---- views/calendar-today.js ----
function lunarDateLabel(date) {
  const parts = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
    year: 'numeric', month: 'long', day: 'numeric',
  }).formatToParts(date);
  const year = parts.find((part) => part.type === 'yearName')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = Number(parts.find((part) => part.type === 'day')?.value);
  if (!month || day < 1 || day > 30 || !Number.isInteger(day)) return '';
  const numbers = '一二三四五六七八九十';
  const label = day <= 10 ? '初' + numbers[day - 1]
    : day === 20 ? '二十' : day === 30 ? '三十'
      : (day < 20 ? '十' : '廿') + numbers[day % 10 - 1];
  return (year ? year + '年 ' : '') + month + label;
}

function weatherAppearance(code) {
  if (code === 0) return ['☀️', 'weatherClear'];
  if (code === 1 || code === 2) return ['🌤️', 'weatherPartly'];
  if (code === 3) return ['☁️', 'weatherCloud'];
  if (code === 45 || code === 48) return ['🌫️', 'weatherFog'];
  if (code >= 95) return ['⛈️', 'weatherStorm'];
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['🌨️', 'weatherSnow'];
  if (code >= 51) return ['🌧️', 'weatherRain'];
  return ['◌', 'weatherUnavailable'];
}

function CalendarToday({ t, data, date, lunar, onSettings }) {
  const popup = useAnchoredMenu({ count: 10, minWidth: 330, maxHeight: 480 });
  const weather = data?.weather;
  const [icon, condition] = weatherAppearance(weather?.wmoCode);
  const temperature = Number.isFinite(weather?.minC) && Number.isFinite(weather?.maxC)
    ? `${Math.round(weather.minC)}–${Math.round(weather.maxC)} °C` : '';
  const weatherPending = !data || data.weatherUpdating;
  const weatherState = weather ? condition : weatherPending ? 'calendarWeatherLoading' : condition;
  const format = (key, value) => t(key).replace('{n}', String(value));
  const details = [
    [t('calendarTemperature'), temperature],
    [t('calendarRain'), Number.isFinite(weather?.precipitationProbability) ? weather.precipitationProbability + '%' : ''],
    [t('calendarWind'), Number.isFinite(weather?.windKph) ? Math.round(weather.windKph) + ' km/h' : ''],
    [t('calendarSun'), weather?.sunrise && weather?.sunset ? weather.sunrise + ' / ' + weather.sunset : ''],
  ].filter(([, value]) => value);
  const advice = data?.advice;
  const updated = data?.updatedAt ? new Date(data.updatedAt) : null;
  const fullDate = t('calendarFullDate').replace('{y}', date.getFullYear())
    .replace('{m}', date.getMonth() + 1).replace('{d}', date.getDate()) +
    ' · ' + weekdayLabels(t)[(date.getDay() + 6) % 7];
  return h(
    'div', { className: 'lp-weather' },
    h('button', {
      className: 'lp-weather-trigger', ref: popup.anchorRef, type: 'button',
      onClick: popup.toggle, 'aria-expanded': popup.open, 'aria-controls': popup.open ? popup.menuId : undefined,
      'aria-label': t('calendarTodayInfo'), title: t('calendarTodayInfo'),
    },
    h('span', { className: 'lp-weather-icon', 'aria-hidden': true }, icon),
    h('span', { className: 'lp-weather-compact' }, temperature || t('calendarTodayShort'))),
    popup.open && popup.pos ? h('section', {
      ref: popup.menuRef, id: popup.menuId, className: 'lp-weather-popup', 'aria-label': t('calendarTodayInfo'),
      style: popup.pos,
    },
    h('div', { className: 'lp-weather-date' }, fullDate),
    lunar ? h('div', { className: 'lp-meta' }, t('calendarLunar') + ' · ' + lunar) : null,
    data?.holiday?.name ? h('div', { className: 'lp-meta' }, data.holiday.name) : null,
    h('div', { className: 'lp-weather-heading' },
      h('span', { className: 'lp-weather-icon', 'aria-hidden': true }, icon),
      h('div', null, h('strong', null, t(weatherState)), h('div', { className: 'lp-meta' }, data?.region || t('calendarRegionUnknown'))),
      h('button', { className: 'lp-btn-ghost', type: 'button', onClick: () => { popup.hide(); onSettings(); } }, t('tipRegion'))),
    !weather && !weatherPending ? h('div', { className: 'lp-meta', role: 'status' },
      t(data.weatherAutomatic ? 'calendarWeatherRetry' : 'calendarWeatherManual')) : null,
    details.length ? h('dl', { className: 'lp-weather-details' }, details.map(([label, value]) =>
      h('div', { key: label }, h('dt', null, label), h('dd', null, value)))) : null,
    h('div', { className: 'lp-weather-advice' },
      h('strong', null, t('calendarLifeAdvice')),
      updated ? h('div', { className: 'lp-meta' }, t('calendarAdviceUpdated') + ' ' +
        (data.adviceDay !== data.day ? data.adviceDay + ' · ' : '') +
        updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })) : null,
      data?.updating ? h('div', { className: 'lp-meta', role: 'status' }, t('calendarRefreshing')) : null,
      advice ? h('ul', null,
        advice.weatherAdvice ? h('li', null, t('calendarAdvice_' + advice.weatherAdvice)) : null,
        h('li', null, advice.top ? format('calendarAdviceTask', advice.top)
          : t(advice.due || advice.starting ? 'calendarAdviceBlocked' : 'calendarAdviceNoTasks')),
        advice.overdue > 0 ? h('li', null, format('calendarAdviceOverdue', advice.overdue)) : null)
        : !data?.updating ? h('p', { className: 'lp-meta' }, t('calendarAdvicePending')) : null,
    )) : null,
  );
}

// ---- views/calendar.js ----
function CalendarView(props) {
  const t = props.t;
  const items = props.items;
  const selectedKey = props.selectedKey;
  const anchor = props.anchor;
  const scrollRef = React.useRef(null);
  const band = React.useRef(0);
  const collapsedRef = React.useRef(false);
  const [split, setSplit] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(false);
  const [expanded, setExpanded] = React.useState(420);
  // Collapsed always parks at scrollTop 0 so the sticky bar sits above the
  // day list instead of covering it.
  const ANCHOR = 0;

  const setCollapse = (next) => {
    collapsedRef.current = next;
    setCollapsed(next);
  };
  const byDay = groupByDay(items);
  const [selectedId, setSelectedId] = React.useState('');
  const [renaming, setRenaming] = React.useState(null);
  // A row selected on one day should not stay highlighted on another.
  React.useEffect(() => {
    setSelectedId('');
    setRenaming(null);
  }, [selectedKey]);
  const commitRename = () => {
    if (!renaming) return;
    const next = renaming.value.trim();
    const target = renaming.id;
    setRenaming(null);
    if (next && target) props.onRename(target, next);
  };
  // Click selects, double-click on the name renames, double-click elsewhere
  // opens the editor — the same gestures as the work tree.
  const dayRow = (item) =>
    h(
      'div',
      {
        key: item.id,
        className: 'lp-tree-row',
        'data-done': String(item.derived.done),
        'data-selected': String(selectedId === item.id),
        'data-overdue': String(isOverdue(item)),
        onClick: () => setSelectedId(item.id),
        onDoubleClick: (event) => {
          if (!event.target.closest('button, input')) props.onEdit(item);
        },
      },
      h('input', {
        type: 'checkbox',
        checked: Boolean(item.derived.done),
        disabled: Boolean(item.derived.studyManaged),
        title: item.derived.studyManaged ? t('studyStatusManaged') : undefined,
        onClick: (event) => event.stopPropagation(),
        onChange: (event) => props.onToggle(item, event.target.checked, event),
        'aria-label': item.title,
      }),
      h(
        TypeChip,
        { type: item.taskType, fallback: t('typeNone'), colorOverrides: props.colorOverrides },
      ),
      renaming && renaming.id === item.id
        ? h('input', {
            className: 'lp-inline',
            autoFocus: true,
            value: renaming.value,
            onClick: (event) => event.stopPropagation(),
            onChange: (event) => setRenaming({ id: item.id, value: event.target.value }),
            onBlur: commitRename,
            onKeyDown: (event) => {
              if (event.key === 'Enter') commitRename();
              if (event.key === 'Escape') setRenaming(null);
            },
          })
        : h(
            'span',
            {
              className: 'lp-title',
              title: item.title,
              onDoubleClick: (event) => {
                event.stopPropagation();
                setRenaming({ id: item.id, value: item.title });
              },
            },
            item.title,
          ),
      h(TagChips, { item, colorOverrides: props.colorOverrides }),
      item.derived.blocked
        ? h('span', { className: 'lp-badge' }, t('blocked'))
        : null,
      item.dueAt || item.startAt
        ? h('span', { className: 'lp-meta', 'data-overdue': String(isOverdue(item)) }, timeLabel(item))
        : null,
    );
  const cells = monthMatrix(anchor);
  const week = weekMatrix(selectedKey);
  const labels = weekdayLabels(t);
  const [today, setToday] = React.useState(() => new Date());
  const [todayInfo, setTodayInfo] = React.useState(null);
  React.useEffect(() => {
    let stopped = false;
    let timer;
    let generation = 0;
    const refresh = async () => {
      clearTimeout(timer);
      const requested = ++generation;
      let next;
      try {
        next = await api('calendar.context', undefined, { fresh: true });
      } catch {}
      if (!stopped && requested === generation) {
        if (next) setTodayInfo(next);
        setToday((previous) => dayKey(previous) === dayKey(new Date()) ? previous : new Date());
        timer = setTimeout(refresh, !next || next.weatherUpdating || next.updating ? 2500 : 30000);
      }
    };
    refresh();
    window.addEventListener('lp-calendar-context-change', refresh);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener('lp-calendar-context-change', refresh);
    };
  }, []);
  const todayKey = dayKey(today);
  const lunar = React.useMemo(() => lunarDateLabel(today), [today]);
  const renderTodayInfo = () => h(CalendarToday, {
    t, data: todayInfo?.day === todayKey ? todayInfo : null, date: today, lunar, onSettings: props.onRegionSettings,
  });

  // The month fills whatever height the panel gives us, leaving a strip of
  // the day list visible so it is obvious there is more below.
  React.useEffect(() => {
    const node = scrollRef.current;
    if (!node) return undefined;
    const measure = () => {
      const height = Math.round(node.clientHeight || 0);
      if (height <= 0) return;
      const room = Math.max(320, height - 150);
      const appearance = currentAppearance();
      const sideBySide = appearance.layout.calendar === 'auto' && node.clientWidth >= 860;
      setSplit(sideBySide);
      if (sideBySide && collapsedRef.current) setCollapse(false);
      const configured = appearance.size.calendarHeight;
      // A configured height wins, clamped to sane bounds so the day list below
      // always keeps a scrollable surface.
      const capped = Math.max(320, height - 40);
      const next = configured > 0 ? Math.min(Math.max(320, configured), capped) : room;
      setExpanded(Number.isFinite(next) && next >= 200 ? Math.round(next) : room);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    const off = onAppearanceChange(measure);
    return () => {
      observer.disconnect();
      off();
    };
  }, []);

  const onScroll = (event) => {
    if (split) return;
    const node = event.currentTarget;
    const at = node.scrollTop;
    if (!collapsedRef.current) {
      if (at > 4) {
        setCollapse(true);
        // Park at the top so the collapsed bar never overlaps the day list;
        // the same wheel then continues scrolling the list.
        node.scrollTop = 0;
      }
      return;
    }
  };

  // Expanding deliberately costs more: reach the top, then keep pushing up
  // through an elastic band before the month comes back.
  const onWheel = (event) => {
    if (split) return;
    const node = scrollRef.current;
    if (!node) return;
    if (!collapsedRef.current) {
      if (event.deltaY > 0) band.current = 0;
      return;
    }
    // Upward scrolling expands once the list is back at the top; the explicit
    // expand button covers hosts that eat wheel events.
    if (event.deltaY < 0) {
      // Only accumulate once the list is back at the top: scrolling up first
      // reveals the top, then expands.
      if (node.scrollTop > 0) {
        band.current = 0;
        return;
      }
      band.current += -event.deltaY;
      if (band.current >= 90) {
        band.current = 0;
        setCollapse(false);
      }
    } else {
      band.current = 0;
    }
  };

  const pick = (cell) => {
    props.onSelect(cell.key);
    if (!cell.inMonth) props.onAnchor(new Date(cell.date.getFullYear(), cell.date.getMonth(), 1));
  };

  const dayItems = (byDay.get(selectedKey) || []).filter((item) => !item.derived.archived);
  const openCount = openEntries(dayItems).length;
  const selectedDate = new Date(`${selectedKey}T12:00:00`);
  // Long-term work plus anything that blew its deadline: overdue tasks keep
  // their red date and join the long-term cycle instead of disappearing.
  const longTerm =
    selectedKey === todayKey
      ? items
          .filter(
            (item) =>
              item.kind === 'task' &&
              !item.derived.archived &&
              !item.derived.done &&
              !(item.derived.studyTask && item.derived.boardColumn === 'todo') &&
              (item.dueAt ? isOverdue(item) && dayKey(new Date(item.dueAt)) < todayKey :
                !item.startAt || dayKey(new Date(item.startAt)) < todayKey),
          )
          .sort((a, b) => {
            const ao = isOverdue(a) ? 0 : 1;
            const bo = isOverdue(b) ? 0 : 1;
            if (ao !== bo) return ao - bo;
            return String(a.dueAt || '~').localeCompare(String(b.dueAt || '~'));
          })
      : [];

  return h(
    'div',
    { className: 'lp-cal-scroll', 'data-layout': split ? 'split' : 'stacked', ref: scrollRef, onScroll, onWheel },
    h(
      'div',
      {
        className: 'lp-cal-sticky',
        style: { height: collapsed ? 64 : expanded, transition: 'height .2s ease' },
      },
      h(
        'div',
        {
          className: 'lp-cal-month',
          style: {
            height: expanded,
            opacity: collapsed ? 0 : 1,
            pointerEvents: collapsed ? 'none' : 'auto',
            transition: 'opacity .18s ease',
          },
          'aria-hidden': collapsed,
          inert: collapsed,
        },
        h(
          'div',
          { className: 'lp-cal-bar' },
          h(
            'div',
            { className: 'lp-cal-side' },
            h(
              'button',
              {
                className: 'lp-btn-ghost',
                onClick: () => {
                  const now = new Date();
                  props.onAnchor(new Date(now.getFullYear(), now.getMonth(), 1));
                  props.onSelect(dayKey(now));
                },
              },
              t('today'),
            ),
            collapsed ? null : renderTodayInfo(),
          ),
          h('div', { className: 'lp-cal-title' }, monthTitle(t, anchor)),
          h(
            'div',
            { className: 'lp-cal-side', 'data-right': 'true' },
            h(
              'button',
              {
                className: 'lp-iconbtn',
                onClick: () => props.onAnchor(new Date(anchor.getFullYear(), anchor.getMonth() - 1, 1)),
                'aria-label': t('previousMonth'),
              },
              '‹',
            ),
            h(
              'button',
              {
                className: 'lp-iconbtn',
                onClick: () => props.onAnchor(new Date(anchor.getFullYear(), anchor.getMonth() + 1, 1)),
                'aria-label': t('nextMonth'),
              },
              '›',
            ),
          ),
        ),
        h('div', { className: 'lp-wd' }, labels.map((label) => h('div', { key: label }, label))),
        h(
          'div',
          { className: 'lp-grid' },
          cells.map((cell, index) => {
            const list = byDay.get(cell.key) || [];
            const open = openEntries(list);
            const shown = topTask(list);
            // The month block is a staircase, not a rectangle: give each
            // in-month cell the sides its dimmed neighbours cannot draw.
            const leftEdge = cell.inMonth && (index % 7 === 0 || !(cells[index - 1] || {}).inMonth);
            const rightEdge = cell.inMonth && (index % 7 === 6 || !(cells[index + 1] || {}).inMonth);
            const topEdge = cell.inMonth && (index < 7 || !(cells[index - 7] || {}).inMonth);
            const bottomEdge = cell.inMonth && (index >= 35 || !(cells[index + 7] || {}).inMonth);
            return h(
              'div',
              {
                key: cell.key,
                className: 'lp-cell',
                tabIndex: 0,
                role: 'button',
                'data-priority': shown && cell.inMonth ? toneOf(priorityOf(shown)).key : undefined,
                'data-dim': String(!cell.inMonth),
                'data-today': String(cell.isToday),
                'data-selected': String(cell.key === selectedKey),
                'data-weekend': String(index % 7 >= 5),
                'data-edge-left': String(leftEdge),
                'data-edge-right': String(rightEdge),
                'data-edge-top': String(topEdge),
                'data-edge-bottom': String(bottomEdge),
                onClick: () => pick(cell),
                onKeyDown: keyActivate(() => pick(cell)),
              },
              h(
                'div',
                { className: 'lp-cell-top' },
                h('span', { className: 'lp-num' }, String(cell.day)),
                open.length > 0 ? h('span', { className: 'lp-count' }, String(open.length)) : null,
              ),
              shown ? h('div', { className: 'lp-cell-title', title: shown.title }, shown.title) : null,
            );
          }),
        ),
      ),
      h(
        'div',
        {
          className: 'lp-cal-week',
          style: {
            opacity: collapsed ? 1 : 0,
            pointerEvents: collapsed ? 'auto' : 'none',
            transition: 'opacity .18s ease',
          },
          'aria-hidden': !collapsed,
          inert: !collapsed,
        },
        week.map((cell) => {
          const list = byDay.get(cell.key) || [];
          const count = openEntries(list).length;
          return h(
            'button',
            {
              key: cell.key,
              className: 'lp-weekcell',
              type: 'button',
              'data-today': String(cell.isToday),
              'data-selected': String(cell.key === selectedKey),
              onClick: () => {
                props.onSelect(cell.key);
                if (cell.date.getMonth() !== anchor.getMonth() || cell.date.getFullYear() !== anchor.getFullYear()) {
                  props.onAnchor(new Date(cell.date.getFullYear(), cell.date.getMonth(), 1));
                }
              },
            },
            h('span', null, labels[(cell.date.getDay() + 6) % 7]),
            h('strong', { className: 'lp-week-day' }, String(cell.day)),
            count > 0 ? h('span', { className: 'lp-count' }, String(count)) : null,
          );
        }),
      ),
      // Explicit affordance: the collapsed bar can always be opened by click,
      // even if a host eats wheel events or the page is mid-scroll.
      collapsed
        ? h(
            'button',
            {
              className: 'lp-cal-expand',
              type: 'button',
              title: t('expandCalendar'),
              'aria-label': t('expandCalendar'),
              onClick: () => {
                setCollapse(false);
                const node = scrollRef.current;
                if (node) node.scrollTop = 0;
              },
            },
            '▾',
          )
        : null,
    ),
    h(
      'div',
      { className: 'lp-day', style: split ? undefined : { minHeight: expanded } },
      h(
        'div',
        { className: 'lp-day-title' },
        h(
          'span',
          null,
          `${t('dayLabel').replace('{m}', String(selectedDate.getMonth() + 1)).replace('{d}', String(selectedDate.getDate()))} · ${labels[(selectedDate.getDay() + 6) % 7]}`,
        ),
        h('span', { className: 'lp-day-sub' }, t('itemsCount').replace('{n}', String(openCount))),
        selectedKey === todayKey && lunar ? h('span', { className: 'lp-day-sub lp-cal-lunar' }, lunar) : null,
        collapsed ? renderTodayInfo() : null,
      ),
      h(
        'form',
        { className: 'lp-add', onSubmit: props.onQuickAdd },
        h('input', {
          className: 'lp-input',
          value: props.draft,
          placeholder: t('addPlaceholder'),
          onChange: (event) => props.onDraft(event.target.value),
          // Focusing the box collapses the calendar so the whole plan area
          // is visible instead of the box sitting half under the bar.
          onFocus: () => {
            const node = scrollRef.current;
            if (!split && node && node.scrollTop < 48) node.scrollTo({ top: 48, behavior: 'smooth' });
          },
        }),
        h('button', { className: 'lp-btn', type: 'submit', disabled: !props.draft.trim() }, t('addButton')),
      ),
      dayItems.length === 0
        ? h('div', { className: 'lp-empty' }, t('emptyDay'))
        : dayItems.map((item) => dayRow(item)),
      longTerm.length > 0
        ? h(
            'div',
            { className: 'lp-longterm' },
            h('div', { className: 'lp-section' }, t('unscheduled')),
            longTerm.map((item) => dayRow(item)),
          )
        : null,
    ),
  );
}

// ---- views/conversation-permissions.js ----
function ConversationPermissions({ t }) {
  const [state, setState] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [editing, setEditing] = React.useState(null);
  const [label, setLabel] = React.useState('');
  const generation = React.useRef(0);
  useVisibleRefresh((active) => {
    if (busy) return;
    const request = ++generation.current;
    api('conversation.permissions', undefined, { fresh: true })
      .then((data) => { if (active() && request === generation.current) { setState(data); setError(''); } })
      .catch((failure) => { if (active() && request === generation.current) setError(failure.message); });
  }, 6000, true, true);

  const update = (input, closeEditor = false) => {
    generation.current += 1;
    setBusy(true);
    setError('');
    api('conversation.permissions', input).then((data) => {
      setState(data);
      if (closeEditor) setEditing(null);
    }).catch((failure) => setError(failure.message)).finally(() => setBusy(false));
  };
  return h('div', { className: 'lp-body lp-conversations-page' },
    h('p', { className: 'lp-meta' }, t('conversationPermissionsHint')),
    error ? h('p', { className: 'lp-err', role: 'alert' }, error) : null,
    state?.chats.length ? h('div', { className: 'lp-conversations-list' }, state.chats.map((chat) => {
      const title = chat.label || t('conversationEntry').replace('{code}', chat.id.slice(0, 8));
      return h('section', { key: chat.id, className: 'lp-card' },
        h('div', { className: 'lp-conversations-heading' },
          editing === chat.id ? h('form', { className: 'lp-conversations-rename', onSubmit: (event) => {
            event.preventDefault();
            update({ id: chat.id, label }, true);
          } },
            h('input', { className: 'lp-input', value: label, maxLength: 80, autoFocus: true, 'aria-label': t('conversationName'),
              onChange: (event) => setLabel(event.target.value) }),
            h('button', { className: 'lp-btn', type: 'submit', disabled: busy }, t('save')),
            h('button', { className: 'lp-btn-ghost', type: 'button', onClick: () => setEditing(null) }, t('cancel'))) :
            h(React.Fragment, null,
              h('strong', null, title),
              h('button', { className: 'lp-btn-ghost', type: 'button', disabled: busy,
                onClick: () => { setLabel(chat.label); setEditing(chat.id); } }, t('rename'))),
          h('span', { className: 'lp-meta' }, new Date(chat.lastUsed).toLocaleString())),
        h('fieldset', { className: 'lp-conversations-scopes', 'aria-label': title, disabled: busy },
          state.scopes.map((scope) => h('label', { key: scope },
            h('input', { type: 'checkbox', checked: chat.granted.includes(scope), onChange: (event) => {
              update({ id: chat.id, scope, enabled: event.target.checked });
            } }), t(`conversationScope_${scope}`)))));
    })) : h('div', { className: 'lp-empty' }, t(state ? 'conversationPermissionsEmpty' : 'loading')));
}

// ---- views/tree.js ----
function TreeView(props) {
  const t = props.t;
  const items = props.items.filter((item) => !item.derived.archived);
  const [collapsed, setCollapsed] = React.useState(new Set());
  const [filter, setFilter] = React.useState('all');
  const [query, setQuery] = React.useState('');
  const [menuFor, setMenuFor] = React.useState('');
  const [renaming, setRenaming] = React.useState(null);
  const [creating, setCreating] = React.useState(null);
  const [selectedId, setSelectedId] = React.useState('');
  const [draggingId, setDraggingId] = React.useState('');
  const [dropHint, setDropHint] = React.useState(null);
  const [groupBy, setGroupBy] = React.useState('hierarchy');
  // The dragged id must be readable synchronously inside dragover; React
  // state is not guaranteed to have committed by then, and without
  // preventDefault the browser refuses the drop entirely.
  const dragRef = React.useRef('');
  const cancelled = React.useRef(false);
  const map = childrenMap(items);
  const byId = new Map(items.map((item) => [item.id, item]));
  const menuItem = byId.get(menuFor);
  const actions = menuItem ? [
    { label: t('edit'), run: () => props.onEdit(menuItem) },
    !menuItem.derived.studyManaged && { label: t(menuItem.derived.done ? 'markUndone' : 'markDone'),
      run: () => props.onToggle(menuItem, !menuItem.derived.done) },
    { label: t('rename'), run: () => setRenaming({ id: menuItem.id, value: menuItem.title }) },
    { label: t('moveUp'), run: () => props.onReorder(menuItem, 'up') },
    { label: t('moveDown'), run: () => props.onReorder(menuItem, 'down') },
    menuItem.parentId && { label: t('outdent'), run: () => props.onOutdent(menuItem) },
    !menuItem.derived.studyTask && { label: t('delete'), run: () => remove(menuItem) },
  ].filter(Boolean) : [];
  const rowMenu = useAnchoredMenu({
    count: actions.length, minWidth: 150, maxHeight: 300, align: 'end',
    onChoose: (index) => actions[index]?.run(),
    onClose: () => setMenuFor(''),
  });
  const openRowMenu = (item, event) => {
    event.stopPropagation();
    setSelectedId(item.id);
    if (rowMenu.open && menuFor === item.id) {
      rowMenu.hide();
      return;
    }
    setMenuFor(item.id);
    rowMenu.show(event.currentTarget);
  };
  const focusId = props.focusId || '';
  const text = query.trim().toLowerCase();
  const filtering = text !== '' || filter !== 'all';

  // A restored item asks the tree to reveal it: select it, open its path,
  // and bring the row into view. The snapshot may still be stale when this
  // runs, so a missing target waits for the next items update instead of
  // consuming the request.
  React.useEffect(() => {
    if (!focusId) return undefined;
    const target = byId.get(focusId);
    if (!target) return undefined;
    setSelectedId(focusId);
    const chain = [];
    let node = target.parentId ? byId.get(target.parentId) : null;
    while (node) {
      chain.push(node.id);
      node = node.parentId ? byId.get(node.parentId) : null;
    }
    if (chain.length > 0) {
      setCollapsed((current) => {
        const next = new Set(current);
        for (const id of chain) next.delete(id);
        return next;
      });
    }
    requestAnimationFrame(() => {
      const element = document.querySelector(`[data-item-id="${focusId}"]`);
      if (element && element.scrollIntoView) element.scrollIntoView({ block: 'center' });
    });
    props.onFocusHandled();
    return undefined;
  }, [focusId, items]);

  if (items.length === 0) {
    return h(
      'div',
      { className: 'lp-tree-workspace' },
      h('section', { className: 'lp-workspace-card lp-tree-empty' },
        h('span', { className: 'lp-empty-symbol' }, h(SidebarIcon, { variant: 'planning', size: 20 })),
        h('h2', null, t('emptyTree')),
        h('p', null, t('emptyTreeHint')),
        h('button', { className: 'lp-btn lp-workspace-primary', type: 'button', onClick: () => props.onNew() },
          h('span', { className: 'lp-workspace-plus', 'aria-hidden': true }, '+'),
          t('newTask'),
        ),
      ),
    );
  }

  const matches = (item) => {
    if (text && !item.title.toLowerCase().includes(text)) return false;
    if (filter === 'open') return !item.derived.done;
    if (filter === 'blocked') return item.derived.blocked;
    if (filter === 'done') return item.derived.done;
    return true;
  };

  // Filtering keeps every ancestor of a match, so the tree never loses the
  // path that explains where a hit lives.
  const visible = new Set();
  if (filtering) {
    for (const item of items) {
      if (!matches(item)) continue;
      let node = item;
      while (node) {
        visible.add(node.id);
        node = node.parentId ? byId.get(node.parentId) : null;
      }
    }
  } else {
    for (const item of items) visible.add(item.id);
  }

  // Flat grouping across the whole filtered set: a task with three tags
  // appears under each of them.
  const renderGroups = () => {
    const groups = new Map();
    for (const item of items) {
      if (!visible.has(item.id)) continue;
      const keys =
        groupBy === 'tag'
          ? item.tags && item.tags.length > 0
            ? item.tags
            : [t('untagged')]
          : [item.taskType || t('untyped')];
      for (const key of keys) {
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(item);
      }
    }
    return [...groups.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([key, list]) =>
        h(
          'div',
          { key, className: 'lp-group lp-workspace-card' },
          h(
            'div',
            { className: 'lp-group-head' },
            h('span', {
              className: 'lp-group-dot',
              style: { background: colorOfName(key, props.colorOverrides) },
            }),
            h('h2', { className: 'lp-tree-group-label' }, key),
            h('span', { className: 'lp-tree-group-count' }, list.length),
          ),
          list.map((item) =>
            h(
              'div',
              {
                key: item.id,
                className: 'lp-row lp-tree-flat-row',
                tabIndex: 0,
                role: 'button',
                'data-done': String(item.derived.done),
                'data-selected': String(selectedId === item.id),
                onClick: () => setSelectedId(item.id),
                onKeyDown: keyActivate(() => setSelectedId(item.id)),
                onDoubleClick: (event) => openRowEditor(event, item),
              },
              h('span', { className: 'lp-prio', style: { background: toneOf(item.priority).color } }),
              h('span', { className: 'lp-ico', 'data-kind': item.kind, style: item.taskType ? { color: colorOfName(item.taskType, props.colorOverrides) } : undefined }, KIND_GLYPH[item.kind] || '○'),
              renderName(item),
              item.dueAt
                ? h(
                    'span',
                    { className: 'lp-meta', 'data-overdue': String(isOverdue(item)) },
                    toLocalInput(item.dueAt).replace('T', ' '),
                  )
                : null,
            ),
          ),
        ),
      );
  };

  // Only prerequisites outside this node's own subtree count as blockers; a
  // parent already depends on its children implicitly.
  const blockersOf = (item) => displayBlockers(item, byId, items);

  const progressOf = (item) => {
    let total = 0;
    let done = 0;
    const stack = [item.id];
    while (stack.length > 0) {
      const id = stack.pop();
      for (const child of map.get(id) || []) {
        if (child.kind === 'task') {
          total += 1;
          if (child.derived.done) done += 1;
        } else {
          stack.push(child.id);
        }
      }
    }
    return { total, done };
  };

  const toggle = (id) => {
    const next = new Set(collapsed);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setCollapsed(next);
  };

  const remove = (item, event) => {
    const kids = (map.get(item.id) || []).length;
    props.onConfirm(event, {
      title: t('treeDeleteAsk').replace('{name}', item.title),
      lines: kids > 0 ? [t('treeDeleteMove').replace('{n}', String(kids))] : [],
      confirmLabel: t('delete'),
      onConfirm: () => props.onDelete(item.id),
    });
  };

  const commitCreate = () => {
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    const draft = creating;
    if (!draft) return;
    setCreating(null);
    const title = draft.value.trim();
    if (title) props.onCreate(draft.parentId, title, 'task');
  };

  const commitRename = () => {
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    const draft = renaming;
    if (!draft) return;
    setRenaming(null);
    const title = draft.value.trim();
    const current = byId.get(draft.id);
    if (title && (!current || title !== current.title)) props.onRename(draft.id, title);
  };

  const openRowEditor = (event, item) => {
    if (!event.target.closest('button, input')) props.onEdit(item);
  };

  const renderName = (item) => renaming?.id === item.id
    ? h('input', {
        className: 'lp-inline',
        autoFocus: true,
        value: renaming.value,
        'aria-label': item.title,
        onChange: (event) => setRenaming({ id: item.id, value: event.target.value }),
        onKeyDown: (event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') {
            cancelled.current = true;
            setRenaming(null);
          }
        },
        onBlur: commitRename,
      })
    : h('span', {
        className: 'lp-title',
        title: item.title,
        onDoubleClick: (event) => {
          event.stopPropagation();
          setRenaming({ id: item.id, value: item.title });
        },
      }, item.title);

  const zoneOf = (event, node) => {
    const rect = node.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    // Right of 25% nests; everything left of it reorders by vertical
    // position, so an up/down drag never turns into a child drop.
    const xRatio = (event.clientX - rect.left) / width;
    if (xRatio > 0.25) return 'inside';
    const yRatio = (event.clientY - rect.top) / height;
    return yRatio < 0.5 ? 'before' : 'after';
  };

  const categoryOf = (item) => {
    let root = item;
    while (root.parentId && byId.has(root.parentId)) root = byId.get(root.parentId);
    return root.taskType || '';
  };

  const canDropIn = (item, type, toRoot) => Boolean(item) &&
    (!item.derived.studyTask || item.taskType === type || (!toRoot && categoryOf(item) === type));

  const canDropOn = (item, target, type, zone) => {
    if (!canDropIn(item, type, zone !== 'inside' && !target.parentId)) return false;
    for (let node = target; node; node = byId.get(node.parentId)) {
      if (node.id === item.id) return false;
    }
    return true;
  };

  const resetDrag = () => {
    dragRef.current = '';
    setDraggingId('');
    setDropHint(null);
  };

  const showDrop = (event, id, zone) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dropHint?.id !== id || dropHint.zone !== zone) setDropHint({ id, zone });
  };

  const leaveDrop = (event, id) => {
    if (dropHint?.id === id && !event.currentTarget.contains(event.relatedTarget)) setDropHint(null);
  };

  const dropOn = (event, target, type) => {
    event.stopPropagation();
    const dragged = byId.get(dragRef.current);
    const zone = zoneOf(event, event.currentTarget);
    if (!canDropOn(dragged, target, type, zone)) return;
    event.preventDefault();
    const parentId = zone === 'inside' ? target.id : target.parentId || null;
    const nextType = parentId && categoryOf(dragged) === type ? undefined : type;
    resetDrag();
    if (zone === 'inside') {
      props.onMove(dragged.id, parentId, null, nextType);
      return;
    }
    const siblings = (map.get(parentId) || []).filter((item) =>
      item.id !== dragged.id && (parentId || (item.taskType || '') === type));
    const index = siblings.findIndex((item) => item.id === target.id);
    const beforeId = zone === 'before' ? target.id : siblings[index + 1]?.id ?? null;
    props.onMove(dragged.id, parentId, beforeId, nextType);
  };

  const renderCreateRow = (parentId) =>
    h(
      'div',
      { key: '__create', className: 'lp-row' },
      h('span', { className: 'lp-caret', 'data-empty': 'true' }, '▸'),
      h('span', { className: 'lp-ico', 'data-kind': 'task' }, KIND_GLYPH.task),
      h('input', {
        className: 'lp-inline',
        autoFocus: true,
        value: creating.value,
        placeholder: t('newChildPlaceholder'),
        onChange: (event) => setCreating({ parentId, value: event.target.value }),
        onKeyDown: (event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') {
            cancelled.current = true;
            setCreating(null);
          }
        },
        onBlur: commitCreate,
      }),
    );

  // Empty categories only appear as drop targets during a drag.
  const renderHierarchy = () => {
    const roots = (map.get(null) || []).filter((item) => visible.has(item.id));
    const byType = new Map();
    for (const item of roots) {
      const key = item.taskType || '';
      if (!byType.has(key)) byType.set(key, []);
      byType.get(key).push(item);
    }
    const groups = [...byType.entries()].sort(([a], [b]) => a.localeCompare(b));
    if (draggingId) {
      for (const type of new Set([...(props.taskTypes || []), ''])) {
        if (!byType.has(type) && canDropIn(byId.get(draggingId), type, true)) groups.push([type, []]);
      }
    }
    const blocks = groups
      .map(([type, list]) => {
        const label = type || t('untyped');
        const groupId = `cat:${type}`;
        const open = filtering || !collapsed.has(groupId);
        return h(
          'div',
          { key: groupId, className: 'lp-group lp-workspace-card',
            'data-drop': dropHint?.id === groupId ? 'inside' : undefined,
            onDragOver: (event) => {
              event.stopPropagation();
              if (canDropIn(byId.get(dragRef.current), type, true)) showDrop(event, groupId, 'inside');
            },
            onDragLeave: (event) => leaveDrop(event, groupId),
            onDrop: (event) => {
              event.stopPropagation();
              const dragged = byId.get(dragRef.current);
              if (!canDropIn(dragged, type, true)) return;
              event.preventDefault();
              resetDrag();
              if (!open) toggle(groupId);
              props.onMove(dragged.id, null, null, type);
            },
          },
          h(
            'header',
            { className: 'lp-group-head' },
            h('button', {
              className: 'lp-tree-group-toggle',
              type: 'button',
              'aria-expanded': open,
              onClick: () => toggle(groupId),
            },
              h('span', { className: 'lp-caret', 'data-open': String(open), 'aria-hidden': true }, '▾'),
              h('span', {
                className: 'lp-group-dot',
                style: { background: colorOfName(label, props.colorOverrides) },
              }),
              h('span', { className: 'lp-tree-group-label' }, label),
              h('span', { className: 'lp-tree-group-count' }, list.length),
            ),
            // Creating here pre-fills the category; the editor still lets you change it.
            h(
              'button',
              {
                className: 'lp-iconbtn lp-group-add',
                type: 'button',
                title: t('newItem'),
                'aria-label': `${t('newTask')} · ${label}`,
                onClick: (event) => {
                  event.stopPropagation();
                  if (typeof props.onNew === 'function') props.onNew({ taskType: type });
                },
              },
              '+',
            ),
          ),
          open && list.length > 0
            ? h('div', { className: 'lp-tree-group-body' }, list.map((item) => renderNode(item, type)))
            : null,
        );
      });
    const createRow = creating && creating.parentId === null ? renderCreateRow(null) : null;
    if (blocks.length === 0 && !createRow) return null;
    return h('div', null, blocks, createRow);
  };

  const renderLevel = (parentId, type) => {
    const list = (map.get(parentId) || []).filter((item) => visible.has(item.id));
    const rows = list.map((item) => renderNode(item, type));
    if (creating && creating.parentId === parentId) rows.push(renderCreateRow(parentId));
    if (rows.length === 0) return null;
    return h('div', { className: parentId ? 'lp-children' : undefined }, rows);
  };

  const renderNode = (item, type) => {
    const kids = (map.get(item.id) || []).filter((child) => visible.has(child.id));
    const expanded = filtering || !collapsed.has(item.id);
    const progress = item.kind === 'task' ? null : progressOf(item);
    const blockers = item.derived.studyTask ? [] : blockersOf(item);
    const selected = selectedId === item.id;
    const hint = dropHint && dropHint.id === item.id ? dropHint.zone : '';
    return h(
      'div',
      { key: item.id, className: 'lp-node' },
      h(
        'div',
        {
          className: 'lp-row lp-tree-entry',
          tabIndex: 0,
          role: 'button',
          'data-done': String(item.derived.done),
          'data-selected': String(selected),
          'data-drop': hint,
          'data-item-id': item.id,
          draggable: true,
          onClick: () => setSelectedId(item.id),
          onDoubleClick: (event) => openRowEditor(event, item),
          onKeyDown: (event) => {
            if (event.target === event.currentTarget) keyActivate(() => setSelectedId(item.id))(event);
          },
          'data-dragging': String(draggingId === item.id),
          onDragStart: (event) => {
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', item.id);
            dragRef.current = item.id;
            setDraggingId(item.id);
            // Dragging folds its own subtree so the target rows stay visible.
            if (!collapsed.has(item.id)) {
              const next = new Set(collapsed);
              next.add(item.id);
              setCollapsed(next);
            }
          },
          onDragEnd: resetDrag,
          onDragOver: (event) => {
            event.stopPropagation();
            const zone = zoneOf(event, event.currentTarget);
            if (canDropOn(byId.get(dragRef.current), item, type, zone)) showDrop(event, item.id, zone);
          },
          onDragLeave: (event) => leaveDrop(event, item.id),
          onDrop: (event) => dropOn(event, item, type),
        },
        h('div', { className: 'lp-tree-row-leading' },
          kids.length > 0
            ? h('button', {
                className: 'lp-caret',
                type: 'button',
                'aria-expanded': expanded,
                'aria-label': item.title,
                onClick: (event) => {
                  event.stopPropagation();
                  toggle(item.id);
                },
              }, expanded ? '▾' : '▸')
            : h('span', { className: 'lp-caret', 'data-empty': 'true', 'aria-hidden': true }),
          item.kind === 'task' ? h('span', {
            className: 'lp-prio',
            style: { background: toneOf(item.priority).color },
            title: `P${item.priority ?? 5}`,
          }) : h('span', { 'aria-hidden': true }),
          item.kind === 'task' ? h('input', {
            type: 'checkbox',
            checked: Boolean(item.derived.done),
            disabled: Boolean(item.derived.studyManaged),
            title: item.derived.studyManaged ? t('studyStatusManaged') : undefined,
            onClick: (event) => event.stopPropagation(),
            onChange: (event) => props.onToggle(item, event.target.checked, event),
            'aria-label': item.title,
          }) : h('span', { 'aria-hidden': true }),
          h('span', {
            className: 'lp-ico',
            'data-kind': item.kind,
            style: item.taskType ? { color: colorOfName(item.taskType, props.colorOverrides) } : undefined,
          }, KIND_GLYPH[item.kind] || '○'),
        ),
        h('div', { className: 'lp-tree-row-content' },
          h('div', { className: 'lp-tree-row-name' },
            renderName(item),
            h('div', { className: 'lp-tree-row-tags' },
              item.recurrence?.freq ? h('span', { className: 'lp-meta', title: t('freqLabel') }, '⟳') : null,
              item.taskType ? h(TypeChip, {
                type: item.taskType,
                fallback: t('typeNone'),
                colorOverrides: props.colorOverrides,
              }) : null,
              h(TagChips, { item, colorOverrides: props.colorOverrides }),
            ),
          ),
          h('div', { className: 'lp-tree-row-details' },
            progress && progress.total > 0
              ? h('span', { className: 'lp-progress' }, `${progress.done}/${progress.total}`)
              : null,
            blockers.length > 0
              ? h('span', { className: 'lp-badge', title: blockers.map((dep) => dep.title).join('、') },
                  t('blockedBy').replace('{n}', String(blockers.length)),
                )
              : item.derived.blocked ? h('span', { className: 'lp-badge' }, t('blocked')) : null,
            item.dueAt ? h('time', {
              className: 'lp-meta',
              dateTime: item.dueAt,
              'data-overdue': String(isOverdue(item)),
            }, toLocalInput(item.dueAt).replace('T', ' ')) : null,
          ),
        ),
        h(
          'span',
          { className: 'lp-actions' },
          h(
            'button',
            {
              className: 'lp-mini',
              type: 'button',
              title: t('newChild'),
              'aria-label': t('newChild'),
              onClick: (event) => {
                event.stopPropagation();
                if (collapsed.has(item.id)) {
                  const next = new Set(collapsed);
                  next.delete(item.id);
                  setCollapsed(next);
                }
                setSelectedId(item.id);
                setCreating({ parentId: item.id, value: '' });
              },
            },
            '+',
          ),
          h(
            'button',
            {
              className: 'lp-mini',
              type: 'button',
              title: t('edit'),
              'aria-haspopup': 'menu',
              'aria-expanded': rowMenu.open && menuFor === item.id,
              'aria-controls': rowMenu.open && menuFor === item.id ? rowMenu.menuId : undefined,
              onClick: (event) => openRowMenu(item, event),
              onKeyDown: (event) => {
                if (rowMenu.open && menuFor === item.id) rowMenu.onKeyDown(event);
                else if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  openRowMenu(item, event);
                } else if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
              },
            },
            '⋯',
          ),
        ),
      ),
      rowMenu.open && rowMenu.pos && menuFor === item.id
        ? h(
            'div',
            { className: 'lp-menu', id: rowMenu.menuId, role: 'menu', ref: rowMenu.menuRef,
              style: rowMenu.pos, onKeyDown: rowMenu.onKeyDown },
            actions.map((action, index) => h('button', {
              ...rowMenu.getItemProps(index, false), className: 'lp-menu-item',
              role: 'menuitem', 'aria-selected': undefined,
            }, action.label)),
          )
        : null,
      kids.length > 0 && expanded ? renderLevel(item.id, type) : null,
      kids.length === 0 && creating && creating.parentId === item.id ? renderLevel(item.id, type) : null,
    );
  };

  const filters = ['all', 'open', 'blocked', 'done'];

  return h(
    'div',
    { className: 'lp-tree-workspace' },
    h(
      'div',
      { className: 'lp-tree-toolbar' },
      h('input', {
        className: 'lp-search',
        type: 'search',
        placeholder: t('search'),
        'aria-label': t('search'),
        value: query,
        onChange: (event) => setQuery(event.target.value),
      }),
      h(
        'div',
        { className: 'lp-tree-status-filters', role: 'group', 'aria-label': t('treeStatusFilters') },
        filters.map((value) =>
          h('button', {
            key: value,
            className: 'lp-chip',
            type: 'button',
            'data-active': String(filter === value),
            'aria-pressed': filter === value,
            onClick: () => setFilter(value),
          }, t(`filter_${value}`)),
        ),
      ),
      h('div', { className: 'lp-tree-toolbar-actions' },
        h(Dropdown, {
          value: groupBy,
          onChange: setGroupBy,
          options: [
            { value: 'hierarchy', label: t('groupHierarchy') },
            { value: 'tag', label: t('groupTag') },
            { value: 'type', label: t('groupType') },
          ],
        }),
        h('div', { className: 'lp-tree-fold-actions' },
          h('button', {
            className: 'lp-btn-ghost',
            type: 'button',
            onClick: () => setCollapsed(new Set()),
          }, t('expandAll')),
          h('button', {
            className: 'lp-btn-ghost',
            type: 'button',
            onClick: () =>
              setCollapsed(new Set(items.filter((item) => (map.get(item.id) || []).length > 0).map((item) => item.id))),
          }, t('collapseAll')),
        ),
      ),
    ),
    h(
      'div',
      {
        className: 'lp-tree-content',
        onDragOver: (event) => {
          if (!dragRef.current) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
        },
        onDrop: (event) => {
          if (!dragRef.current) return;
          event.preventDefault();
          const dragged = dragRef.current;
          resetDrag();
          props.onMove(dragged, null, null);
        },
      },
      groupBy === 'hierarchy' ? renderHierarchy() : renderGroups(),
      visible.size === 0 ? h('div', { className: 'lp-workspace-card lp-workspace-empty lp-tree-no-match' }, t('noMatch')) : null,
    ),
  );
}

// ---- dialogs/item-editor.js ----
function ItemEditor(props) {
  const t = props.t;
  const item = props.item;
  const items = props.items;
  const isNew = !item.id;
  const studyManaged = Boolean(item.derived?.studyManaged);
  const studyTask = Boolean(item.derived?.studyTask);

  const [title, setTitle] = React.useState(item.title || '');
  const kind = item.kind || 'task';
  const [taskType, setTaskType] = React.useState(item.taskType || '');
  const [parentId, setParentId] = React.useState(item.parentId || '');
  const [due, setDue] = React.useState(toLocalInput(item.dueAt));
  const [start, setStart] = React.useState(toLocalInput(item.startAt));
  const [location, setLocation] = React.useState(item.location || '');
  const [priority, setPriority] = React.useState(item.priority ?? 5);
  const [note, setNote] = React.useState(item.note || '');
  const [tags, setTags] = React.useState(item.tags || []);
  const [tagDraft, setTagDraft] = React.useState('');
  const existingTags = Array.from(
    new Set((props.items || []).flatMap((entry) => entry.tags || [])),
  ).sort();
  // The library comes from settings; already-used tags stay available so old
  // items are not cut off from their own data.
  const tagChoices = Array.from(
    new Set([...(props.tagLibrary || []), ...existingTags, ...tags]),
  ).sort();
  const toggleTag = (tag) =>
    setTags((current) => (current.includes(tag) ? current.filter((one) => one !== tag) : [...current, tag]));
  const commitTag = () => {
    const tag = tagDraft.trim().slice(0, 24);
    setTagDraft('');
    if (tag && !tags.includes(tag)) setTags((current) => [...current, tag]);
  };
  const [freq, setFreq] = React.useState((item.recurrence && item.recurrence.freq) || '');
  const [done, setDone] = React.useState(Boolean(item.derived && item.derived.done));
  const [deps, setDeps] = React.useState(new Set(item.dependsOn || []));
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const blockedParents = React.useMemo(() => {
    const set = item.id ? descendantIds(items, item.id) : new Set();
    if (item.id) set.add(item.id);
    return set;
  }, [items, item.id]);

  const parentOptions = items.filter((entry) => !entry.derived.archived && !blockedParents.has(entry.id));
  // A descendant is already an implicit prerequisite through the tree, so it
  // is not offered as an explicit one.
  const dependencyOptions = items.filter(
    (entry) =>
      entry.kind === 'task' && !entry.derived.archived && entry.id !== item.id && !blockedParents.has(entry.id),
  );

  const toggleDep = (id) => {
    const next = new Set(deps);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setDeps(next);
  };

  const save = () => {
    if (!title.trim()) {
      setError(t('titleLabel'));
      return;
    }
    setBusy(true);
    const existingDeps = item.dependsOn || [];
    const depsChanged = existingDeps.length !== deps.size || existingDeps.some((id) => !deps.has(id));
    const payload = {
      title: title.trim(),
      kind,
      parentId: parentId || null,
      ...(!studyTask ? { dueAt: fromLocalInput(due), startAt: fromLocalInput(start),
        recurrence: freq ? (freq === item.recurrence?.freq ? item.recurrence : { freq }) : null } : {}),
      location: location.trim() || null,
      priority: kind === 'task' ? priority : null,
      note,
      tags,
      taskType: taskType || null,
      ...(isNew || depsChanged ? { dependsOn: kind === 'task' ? Array.from(deps) : [] } : {}),
    };
    const request = isNew
      ? api('item.add', payload)
      : api('item.update', { id: item.id, patch: payload });
    request
      .then(() => props.onSaved())
      .catch((err) => setError(err.message))
      .finally(() => setBusy(false));
  };

  const input = (key, attributes, tag) => dialogField(t(key), attributes, tag);
  const select = (key, attributes) => dialogSelect(t(key), attributes);

  return h(
    Modal,
    { className: 'lp-item-editor', title: t(isNew ? 'newTask' : 'editTaskDialog'), onClose: props.onClose },
    error ? h('div', { className: 'lp-err', role: 'alert' }, error) : null,
    input('titleLabel', {
      value: title,
      'aria-required': true,
      onChange: (event) => setTitle(event.target.value),
    }),
    h('div', { className: 'lp-dialog-grid' },
      input('dueLabel', {
        type: 'datetime-local', value: due, disabled: studyTask,
        onChange: (event) => setDue(event.target.value),
      }),
      kind === 'task' ? select('priorityLabel', {
        value: priority,
        onChange: setPriority,
        options: Array.from({ length: 10 }, (_, value) => ({ value, label: String(value) })),
      }) : null,
    ),
    h('div', { className: 'lp-dialog-grid' },
      select('typeLabel', {
        value: taskType,
        onChange: setTaskType,
        options: [
          { value: '', label: t('typeNone') },
          ...Array.from(new Set([...(props.taskTypes || []), item.taskType].filter(Boolean)))
            .map((name) => ({ value: name, label: name })),
        ],
      }),
      parentOptions.length || parentId ? select('parentLabel', {
        value: parentId,
        onChange: setParentId,
        placeholder: t('rootParent'),
        options: [
          { value: '', label: t('rootParent') },
          ...parentOptions.map((entry) => ({ value: entry.id, label: entry.title })),
        ],
      }) : null,
    ),
    !isNew && kind === 'task' && !studyManaged
      ? h('label', { className: 'lp-dialog-check' },
          h('input', {
            type: 'checkbox',
            checked: done,
            onChange: (event) => {
              const next = event.target.checked;
              setDone(next);
              props.onToggle(item, next, event);
            },
          }),
          t('doneLabel'),
        )
      : studyManaged ? h('p', { className: 'lp-meta' }, t('studyStatusManaged')) : null,
    h('div', { className: 'lp-dialog-options' },
      h(DialogDisclosure, {
        title: t('sectionTime'),
        hint: start || location || freq ? t('dialogHasDetails') : undefined,
      },
        h('div', { className: 'lp-dialog-grid' },
          input('startLabel', {
            type: 'datetime-local', value: start, disabled: studyTask,
            onChange: (event) => setStart(event.target.value),
          }),
          input('locationLabel', {
            value: location, placeholder: t('locationHint'),
            onChange: (event) => setLocation(event.target.value),
          }),
        ),
        kind === 'task' && !studyTask ? select('freqLabel', {
          value: freq,
          onChange: setFreq,
          options: [
            { value: '', label: t('freqNone') },
            { value: 'daily', label: t('freqDaily') },
            { value: 'weekly', label: t('freqWeekly') },
            { value: 'monthly', label: t('freqMonthly') },
          ],
        }) : null,
      ),
      h(DialogDisclosure, {
        title: t('taskNotesAndTags'),
        hint: note.trim() || tags.length ? t('dialogHasDetails') : undefined,
      },
        input('noteLabel', {
          rows: 3, value: note,
          onChange: (event) => setNote(event.target.value),
        }, 'textarea'),
        h('div', { className: 'lp-field' },
          h('span', null, t('tagsLabel')),
          tagChoices.length ? h('div', { className: 'lp-taglist' }, tagChoices.map((tag) =>
            h('button', {
              key: tag,
              type: 'button',
              className: 'lp-chip',
              'data-active': String(tags.includes(tag)),
              'aria-pressed': tags.includes(tag),
              style: { color: colorOfName(tag, props.colorOverrides, 'tag') },
              onClick: () => toggleTag(tag),
            }, tag))) : null,
          h('div', { className: 'lp-dialog-inline' },
            h('input', {
              className: 'lp-input',
              value: tagDraft,
              placeholder: t('tagsNewHint'),
              'aria-label': t('tagsNewHint'),
              onChange: (event) => setTagDraft(event.target.value),
              onKeyDown: (event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  commitTag();
                }
              },
            }),
            h('button', { className: 'lp-btn-ghost', type: 'button', onClick: commitTag }, t('tagsAdd')),
          ),
        ),
      ),
      kind === 'task' && (dependencyOptions.length || deps.size) ? h(DialogDisclosure, {
        title: t('depsLabel'),
        hint: deps.size ? t('itemsCount').replace('{n}', String(deps.size)) : undefined,
      },
        h('p', { className: 'lp-meta' }, t('depsHint')),
        dependencyOptions.length ? h('div', { className: 'lp-deps' }, dependencyOptions.map((entry) =>
          h('label', { key: entry.id },
            h('input', { type: 'checkbox', checked: deps.has(entry.id), onChange: () => toggleDep(entry.id) }),
            entry.title,
          ))) : h('p', { className: 'lp-meta' }, t('noDeps')),
      ) : null,
    ),
    h(DialogActions, null,
      !isNew ? h('button', {
        className: 'lp-btn-ghost lp-dialog-side-action',
        type: 'button',
        disabled: busy,
        onClick: () => {
          setBusy(true);
          api('item.archive', { id: item.id })
            .then(() => props.onSaved())
            .catch((err) => setError(err.message))
            .finally(() => setBusy(false));
        },
      }, t('archive')) : null,
      h('button', { className: 'lp-btn-ghost', type: 'button', onClick: props.onClose, disabled: busy }, t('cancel')),
      h('button', { className: 'lp-btn', type: 'button', onClick: save, disabled: busy || !title.trim() }, t('save')),
    ),
  );
}

// ---- dialogs/settings.js ----
function AppearanceNumber({ label, value, min, max, positiveMin = min, onChange }) {
  const [draft, setDraft] = React.useState(String(value));
  React.useEffect(() => setDraft(String(value)), [value]);
  return h('label', { className: 'lp-field' },
    h('span', null, label),
    h('input', {
      className: 'lp-input', type: 'number', min, max, step: 1, value: draft,
      onChange: (event) => {
        const text = event.target.value;
        setDraft(text);
        const number = Number(text);
        if (text && Number.isInteger(number) && number >= min && number <= max && (number === 0 || number >= positiveMin)) {
          onChange(number);
        }
      },
      onBlur: () => setDraft(String(value)),
    }),
  );
}

const SETTINGS_NUMBERS = {
  leadTaskDays: [0, 60], leadProjectDays: [0, 120], notifyGapMinutes: [1, 720],
  nonUrgentQuotaPerWindow: [0, 50], maxRemindersPerWindow: [1, 50], maxDeferHours: [0, 720],
  longTermReminderHours: [0, 720], archiveAfterDays: [1, 3650], deleteAfterDays: [7, 3650],
};

function LocalPlannerSettings({ t }) {
  const [status, setStatus] = React.useState(null);
  const [background, setBackground] = React.useState(null);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState('');
  useVisibleRefresh((current) => {
    api('local.status').then((data) => {
      if (!current()) return;
      setStatus(data);
      if (data.host === 'chatgpt') api('local.background').then((value) => { if (current()) setBackground(value); }).catch(() => {});
    }).catch(() => {});
  }, 4000, true, true);
  const change = (patch) => {
    setPending(true);
    setError('');
    api('local.background', patch).then(setBackground).catch((failure) => setError(failure.message)).finally(() => setPending(false));
  };
  if (!status) return null;
  return h('section', { className: 'lp-settings-group' },
    h('h3', { className: 'lp-form-section' }, t('localPlannerSync')),
    h('p', { className: 'lp-meta', role: 'status' }, t(status.conflict ? 'localPlannerConflict' : status.shared ? 'localPlannerShared' : 'localPlannerSolo')),
    background && h('div', { className: 'lp-setting-grid' },
      h('label', { className: 'lp-field' },
        h('span', null, t('localPlannerBackground')),
        h('input', { type: 'checkbox', checked: background.enabled, disabled: pending,
          onChange: (event) => change({ enabled: event.target.checked }) })),
      background.canStartOnLogin && h('label', { className: 'lp-field' },
        h('span', null, t('localPlannerLogin')),
        h('input', { type: 'checkbox', checked: background.startOnLogin, disabled: pending || !background.enabled,
          onChange: (event) => change({ startOnLogin: event.target.checked }) }))),
    background?.enabled && h('span', { className: 'lp-meta' }, t(background.running ? 'localPlannerWorkerRunning' : 'localPlannerWorkerWaiting')),
    error && h('div', { className: 'lp-err', role: 'alert' }, error));
}

function SettingsModal(props) {
  const t = props.t;
  const [form, setForm] = React.useState(props.settings || {});
  React.useEffect(() => {
    if (!props.settings) return;
    setForm(props.settings);
    setTypes(props.settings.taskTypes || []);
    setTags(props.settings.tags || []);
  }, [props.settings]);
  const [appearance, setAppearance] = React.useState(() => currentAppearance());
  const [page, setPage] = React.useState(props.initialPage || 'tags');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [preview, setPreview] = React.useState(false);
  const [calendarInfo, setCalendarInfo] = React.useState(null);
  const [refreshingRegion, setRefreshingRegion] = React.useState(false);
  React.useEffect(() => {
    if (page !== 'general') return undefined;
    let active = true;
    let timer;
    const read = () => api('calendar.context').then((data) => {
      if (!active) return;
      setCalendarInfo(data);
      if (data.updating) timer = setTimeout(read, 2000);
    }).catch(() => {});
    read();
    return () => { active = false; clearTimeout(timer); };
  }, [page, refreshingRegion]);
  const [permission, setPermission] = React.useState(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );
  const [feedback, setFeedback] = React.useState('');
  const [testingNotification, setTestingNotification] = React.useState(false);
  const [types, setTypes] = React.useState(props.settings?.taskTypes || []);
  const [tags, setTags] = React.useState(props.settings?.tags || []);
  const [tagDraft, setTagDraft] = React.useState('');
  const [selectedTag, setSelectedTag] = React.useState('');
  const [tagLibDraft, setTagLibDraft] = React.useState('');
  const [selectedTagLib, setSelectedTagLib] = React.useState('');
  const [studyMode, setStudyMode] = React.useState(true);
  const [skinChoice, setSkinChoice] = React.useState(() => currentSkinChoice());
  const [skinName, setSkinName] = React.useState('');
  React.useEffect(() => {
    const sync = () => setSkinChoice(currentSkinChoice());
    window.addEventListener('lp-skin-change', sync);
    return () => window.removeEventListener('lp-skin-change', sync);
  }, []);
  React.useEffect(() => onAppearanceChange(setAppearance), []);
  React.useEffect(() => {
    // Plugin-level switches live in the plugin manager; read them for gating only.
    api('config')
      .then((next) => {
        setStudyMode(next.studyPanel !== false);
      })
      .catch(() => {});
  }, []);
  const fileRef = React.useRef(null);
  const skinRef = React.useRef(null);
  const bgPlanningRef = React.useRef(null);
  const bgStudyRef = React.useRef(null);

  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const textField = (key, label) =>
    h(
      'label',
      { className: 'lp-field' },
      h('span', null, label),
      h('input', {
        className: 'lp-input',
        value: form[key] ?? '',
        onChange: (event) => set(key, event.target.value),
      }),
    );

  const numberField = (key, label) =>
    h(
      'label',
      { className: 'lp-field' },
      h('span', null, label),
      h('input', {
        className: 'lp-input',
        type: 'number',
        min: SETTINGS_NUMBERS[key][0],
        max: SETTINGS_NUMBERS[key][1],
        step: 1,
        value: form[key] ?? 0,
        onChange: (event) => set(key, event.target.value),
      }),
    );

  const colorOverrides = form.colorOverrides || {};
  const setColor = (kind, name, color) => setForm((current) =>
    ({ ...current, colorOverrides: { ...current.colorOverrides, [kind + ':' + name]: color } }));

  const colorSwatches = (kind, name) =>
    h(
      'div',
      { className: 'lp-field' },
      h('label', null, `${t(kind === 'tag' ? 'tagLibraryColor' : 'tagColor')} · ${name}`),
      h(
        'div',
        { className: 'lp-swatch-panel' },
        PALETTE.map((color) =>
          h('button', {
            key: color,
            type: 'button',
            className: 'lp-swatch',
            'data-active': String(colorOfName(name, colorOverrides, kind) === color),
            'aria-label': color,
            style: { background: color },
            onClick: () => setColor(kind, name, color),
          }),
        ),
        h('button', { className: 'lp-btn-ghost', type: 'button', onClick: () => setColor(kind, name, null) }, t('colorReset')),
      ),
    );

  const addTag = () => {
    const name = tagDraft.trim();
    if (!name) return;
    if (!types.includes(name)) {
      setTypes([...types, name]);
      setColor('type', name, PALETTE[types.length % PALETTE.length]);
    }
    setSelectedTag(name);
    setTagDraft('');
  };

  const addTagLib = () => {
    const name = tagLibDraft.trim();
    if (!name) return;
    if (!tags.includes(name)) {
      setTags([...tags, name]);
      setColor('tag', name, PALETTE[tags.length % PALETTE.length]);
    }
    setSelectedTagLib(name);
    setTagLibDraft('');
  };

  const removeType = (name) => {
    setTypes(types.filter((entry) => entry !== name));
    setSelectedTag('');
  };

  const removeTagLib = (name) => {
    setTags(tags.filter((entry) => entry !== name));
    setSelectedTagLib('');
  };

  const save = () => {
    const weekday = parseWindowsText(form.weekdayWindows);
    const weekend = parseWindowsText(form.weekendWindows);
    if (weekday === null || weekend === null) {
      setError(t('invalidWindows'));
      setPage('notify');
      return;
    }
    const previous = props.settings || {};
    for (const [key, [min, max]] of Object.entries(SETTINGS_NUMBERS)) {
      if (String(form[key]) === String(previous[key])) continue;
      const number = Number(form[key]);
      if (form[key] === '' || !Number.isInteger(number) || number < min || number > max) {
        setError(t('settingsNumberRange').replace('{min}', min).replace('{max}', max));
        setPage(['archiveAfterDays', 'deleteAfterDays'].includes(key) ? 'general' : 'notify');
        return;
      }
    }
    const changed = (keys) => keys.some((key) => String(form[key]) !== String(previous[key]));
    if (changed(['archiveAfterDays', 'deleteAfterDays']) && Number(form.deleteAfterDays) < Number(form.archiveAfterDays)) {
      setError(t('settingsRetentionOrder'));
      setPage('general');
      return;
    }
    if (changed(['nonUrgentQuotaPerWindow', 'maxRemindersPerWindow']) &&
      Number(form.nonUrgentQuotaPerWindow) > Number(form.maxRemindersPerWindow)) {
      setError(t('settingsQuotaOrder'));
      setPage('notify');
      return;
    }
    setBusy(true);
    setError('');
    const patch = {
      weekdayWindows: String(form.weekdayWindows ?? ''),
      weekendWindows: String(form.weekendWindows ?? ''),
      leadTaskDays: Number(form.leadTaskDays ?? 3),
      leadProjectDays: Number(form.leadProjectDays ?? 8),
      notifyGapMinutes: clampNumber(form.notifyGapMinutes, 1, 720, 3),
      nonUrgentQuotaPerWindow: Number(form.nonUrgentQuotaPerWindow ?? 2),
      maxDeferHours: Number(form.maxDeferHours ?? 48),
      archiveAfterDays: clampNumber(form.archiveAfterDays, 1, 3650, 30),
      deleteAfterDays: clampNumber(form.deleteAfterDays, 7, 3650, 90),
      longTermReminderHours: Number(form.longTermReminderHours ?? 12),
      maxRemindersPerWindow: Number(form.maxRemindersPerWindow ?? 6),
      systemNotify: form.systemNotify !== false,
      panelNotify: form.panelNotify !== false,
      notificationHost: form.notificationHost || 'auto',
      taskTypes: types,
      tags,
      colorOverrides,
      adviceRegion: (form.adviceRegion || '').trim(),
      calendarAutoRefresh: form.calendarAutoRefresh !== false,
      adviceRegionLocked: form.adviceRegionLocked === true,
      gradingDefault: form.gradingDefault || 'neutral', gradingPrompt: form.gradingPrompt || 'first',
      dailyAdvice: form.dailyAdvice !== false,
    };
    for (const key of Object.keys(patch)) {
      if (JSON.stringify(previous[key]) === JSON.stringify(patch[key])) delete patch[key];
    }
    flushAppearanceSave()
      .then(() => Object.keys(patch).length ? api('settings.save', { patch }) : previous)
      .then((data) => {
        props.onSaved(data);
      })
      .catch((err) => setError(err.message))
      .finally(() => setBusy(false));
  };

  const close = () => {
    if (busy) return;
    flushAppearanceSave().then(props.onClose).catch((err) => setError(err.message));
  };

  const report = (value) => {
    setPermission(value);
    setFeedback(
      value === 'granted'
        ? t('notifyGranted')
        : value === 'denied'
          ? t('notifyDenied')
          : value === 'unsupported'
            ? t('notifyUnsupported')
            : t('notifyDefault'),
    );
  };

  const askPermission = () => {
    if (typeof Notification === 'undefined') {
      report('unsupported');
      return;
    }
    try {
      const result = Notification.requestPermission();
      if (result && typeof result.then === 'function') {
        result
          .then((value) => report(value))
          .catch((error) =>
            setFeedback(t('notifyFailed').replace('{e}', (error && error.message) || 'request failed')),
          );
      } else {
        report(Notification.permission);
      }
    } catch (error) {
      setFeedback(t('notifyFailed').replace('{e}', (error && error.message) || 'request failed'));
    }
  };

  const testNotify = async () => {
    if (testingNotification) return;
    const title = t('noticeTitle');
    const message = t('notifyTestBody');
    setTestingNotification(true);
    setFeedback(t('notifySending'));
    try {
      const result = await api('notifications.test', { title, message }, { retries: 0 });
      if (result.channel === 'windows-toast') {
        const status = result.sent ? 'notifyWindowsSent' :
          result.reason === 'disabled' ? 'notifyWindowsDisabled' :
            result.reason === 'unregistered' ? 'notifyWindowsUnregistered' : 'notifyWindowsUnavailable';
        setFeedback(t(status));
        return;
      }
      if (!result.sent) {
        if (!browserNotificationsAllowed) { setFeedback(t('notifyNativeUnavailable')); return; }
        if (typeof Notification === 'undefined') { report('unsupported'); return; }
        if (Notification.permission !== 'granted') { report(Notification.permission); return; }
        new Notification(title, { body: message });
      }
      setFeedback(t('notifySent'));
    } catch (error) {
      setFeedback(t('notifyFailed').replace('{e}', (error && error.message) || 'send failed'));
    } finally {
      setTestingNotification(false);
    }
  };

  const doExport = () => {
    if (busy) return;
    setBusy(true);
    setError('');
    flushAppearanceSave().then(() => api('export', undefined, { timeout: 60000 }))
      .then((data) => {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `life-planner-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        setFeedback(t('exported'));
      })
      .catch((err) => setError(err.message))
      .finally(() => setBusy(false));
  };

  const doImport = (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file || busy) return;
    setBusy(true);
    setError('');
    file
      .text()
      .then((text) => {
        let payload;
        try {
          payload = JSON.parse(text);
        } catch {
          throw new Error('JSON parse failed');
        }
        return flushAppearanceSave().then(() => api('import', { payload }, { timeout: 60000 }));
      })
      .then(async (result) => {
        setFeedback(t('imported').replace('{a}', String(result.added)).replace('{u}', String(result.updated)).replace('{r}', String(result.restored || 0)));
        const appearanceSync = Promise.all([api('ui', undefined, { fresh: true }), api('background.info', undefined, { fresh: true })])
          .then(([ui, backgrounds]) => {
            setHostUi(ui);
            setLegacyBackgroundAssets(backgrounds.assets || {});
            restoreHostSkin(ui.activeSkin, ui.skinChoice);
            const restoredAppearance = loadAppearance();
            applyAppearance(restoredAppearance, { persist: false });
            return hydrateBackgrounds(restoredAppearance);
          });
        await Promise.all([appearanceSync, props.onImported?.(result)]);
      })
      .catch((err) => setError(err.message))
      .finally(() => setBusy(false));
  };

  const pickBackground = (area) => (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const owner = currentSkinChoice();
    readImageData(file).then((dataUrl) => api('background.set', { area, dataUrl, forPreset: true }))
        .then(async (saved) => {
          const layer = { mode: 'image', imageUrl: saved.url };
          const layers = { [area]: layer };
          if (area === 'planning' && currentSkinChoice() === owner && await confirmPlanner(t('bgSyncAsk'), t)) layers.study = layer;
          const next = updateSkinBackground(owner, layers);
          if (!next) return;
          return hydrateBackgrounds(next, Object.keys(layers)).then((result) => {
            if (currentSkinChoice() !== owner) return;
            if (result.failed.length > 0) setError(t('bgLoadFailed'));
            else setError('');
          });
        })
        .catch((err) => setError(err.message));
  };

  const clearBackground = (area) => {
    updateSkinBackground(currentSkinChoice(), { [area]: { mode: 'none', imageUrl: '' } });
  };

  const setBackgroundLayer = (area, patch) => {
    const layer = appearance.background[area];
    const next = updateSkinBackground(currentSkinChoice(), {
      [area]: { ...patch, mask: { ...layer.mask, ...patch.mask } },
    });
    if (next) hydrateBackgrounds(next, [area]).catch(() => {});
  };

  const chooseSkin = (value) => {
    migrateSkinProfiles();
    const next = applySkinChoice(value);
    setSkinChoice(currentSkinChoice());
    setAppearance(next);
    setError('');
    saveActiveSkin().catch((err) => setError(err.message));
    hydrateBackgrounds(next).catch(() => {});
  };

  const saveCurrentSkin = async () => {
    const name = String(skinName || '').trim();
    if (!name) {
      setFeedback(t('skinNameRequired'));
      return;
    }
    try {
      const clean = Array.from(name).slice(0, 24).join('');
      if (Object.hasOwn(userSkins(), clean) && !await confirmPlanner(t('skinOverwrite'), t)) return;
      const saved = saveUserSkin(name);
      chooseSkin(`user:${saved}`);
      setSkinName('');
      setFeedback(t('skinSaved'));
    } catch (err) {
      setError(err.message);
    }
  };


  const removeCurrentSkin = async () => {
    const name = skinChoice.slice(5);
    if (!await confirmPlanner(t('skinDeleteConfirm').replace('{name}', name), t)) return;
    if (!deleteUserSkin(name)) return;
    chooseSkin(`builtin:${currentSkin()}`);
    setFeedback(t('skinDeleted'));
  };

  const setFont = (key, value) => {
    const current = currentAppearance();
    applyAppearance({ ...current, font: { ...current.font, [key]: value } });
  };

  const setSize = (key, value) => {
    const current = currentAppearance();
    applyAppearance({ ...current, size: { ...current.size, [key]: value } });
  };

  const setAccent = (area, value) => {
    const current = currentAppearance();
    applyAppearance({ ...current, accent: { ...current.accent, [area]: value } });
  };

  const setLayout = (key, value) => {
    const current = currentAppearance();
    applyAppearance({ ...current, layout: { ...current.layout, [key]: value } });
  };

  const layoutInput = (key, label) => h('label', { className: 'lp-field' },
    h('span', null, t(label)),
    h('select', { className: 'lp-select', value: appearance.layout[key], onChange: (event) => setLayout(key, event.target.value) },
      APPEARANCE_LAYOUTS[key].map((option) => h('option', { key: option, value: option }, t('layout_' + option))),
    ),
  );

  const skinNameLabel = () => listSkinOptions(t).find((option) => option.value === skinChoice)?.label || t('skinDefault');

  const exportSkin = async () => {
    try {
      const blob = new Blob([await exportAppearance(skinNameLabel())], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'life-planner-skin-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { setError(err.message); }
  };

  const numberInput = (key, label, value, onChange) => {
    const [min, max] = APPEARANCE_LIMITS[key] || [8, 64];
    return h(AppearanceNumber, { key: skinChoice + ':' + key, label, value, min, max,
      positiveMin: key === 'calendarHeight' ? 320 : min,
      onChange: (next) => onChange(key, next) });
  };

  const backgroundFields = (area) => {
    const layer = appearance.background[area];
    const mask = layer.mask || {};
    const inputRef = area === 'study' ? bgStudyRef : bgPlanningRef;
    const setLayer = (patch) => setBackgroundLayer(area, patch);
    return h(
      'div',
      { className: 'lp-field lp-settings-background' },
      h('label', null, area === 'study' ? t('fBgStudy') : t('fBgPlanning')),
      h(Dropdown, {
        value: layer.mode || 'none',
        onChange: (value) => setLayer({ mode: value }),
        options: [
          { value: 'none', label: t('bgModeNone') },
          { value: 'color', label: t('bgModeColor') },
          { value: 'image', label: t('bgModeImage') },
        ],
      }),
      layer.mode === 'color'
        ? h(
            'div',
            { className: 'lp-row2', style: { marginTop: 6 } },
            h(
              'div',
              { className: 'lp-field' },
              h('label', null, t('bgColor')),
              h('input', {
                className: 'lp-input',
                type: 'color',
                value: layer.color || '#1b1e24',
                onChange: (event) => setLayer({ color: event.target.value }),
              }),
            ),
            h(
              'div',
              { className: 'lp-field' },
              h('label', null, t('bgColorHint')),
              h('div', { className: 'lp-meta' }, t('bgColorHintText')),
            ),
          )
        : null,
      layer.mode === 'image'
        ? h(
            'div',
            null,
            h(
              'div',
              { className: 'lp-toolbar', style: { marginTop: 6 } },
              h('button', { className: 'lp-btn-ghost', type: 'button', onClick: () => inputRef.current && inputRef.current.click() }, t('fBgImport')),
              h('button', { className: 'lp-btn-ghost', type: 'button', onClick: () => api('background.open', {}).catch((err) => setError(err.message)) }, t('fBgOpen')),
              layer.imageUrl ? h('button', { className: 'lp-btn-ghost', type: 'button', onClick: () => clearBackground(area) }, t('fBgClear')) : null,
              h('input', {
                ref: inputRef,
                type: 'file',
                accept: 'image/*',
                style: { display: 'none' },
                onChange: pickBackground(area),
              }),
            ),
            h(
              'div',
              { className: 'lp-setting-grid' },
              h(
                'div',
                { className: 'lp-field' },
                h('label', null, t('fBgOpacity')),
                h('input', {
                  className: 'lp-input',
                  type: 'range',
                  min: 0,
                  max: 0.9,
                  step: 0.05,
                  value: layer.opacity,
                  onChange: (event) => setLayer({ opacity: Number(event.target.value) }),
                }),
              ),
              h(
                'div',
                { className: 'lp-field' },
                h('label', null, t('fMaskOn')),
                h(Switch, { value: mask.on !== false, onChange: (next) => setLayer({ mask: { ...mask, on: next } }) }),
              ),
            ),
            mask.on !== false
              ? h(
                  'div',
                  { className: 'lp-setting-grid' },
                  h(
                    'div',
                    { className: 'lp-field' },
                    h('label', null, t('fMaskSide')),
                    h(Dropdown, {
                      value: mask.side || 'left',
                      onChange: (value) => setLayer({ mask: { ...mask, side: value } }),
                      options: [
                        { value: 'left', label: t('sideLeft') },
                        { value: 'right', label: t('sideRight') },
                        { value: 'top', label: t('sideTop') },
                        { value: 'bottom', label: t('sideBottom') },
                      ],
                    }),
                  ),
                  h(
                    'div',
                    { className: 'lp-field' },
                    h('label', null, t('fMaskWidth')),
                    h('input', {
                      className: 'lp-input',
                      type: 'range',
                      min: 5,
                      max: 90,
                      step: 5,
                      value: mask.width || 25,
                      onChange: (event) => setLayer({ mask: { ...mask, width: Number(event.target.value) } }),
                    }),
                    h('div', { className: 'lp-meta' }, `${mask.width || 25}%`),
                  ),
                  h(
                    'div',
                    { className: 'lp-field' },
                    h('label', null, t('fMaskStrength')),
                    h('input', {
                      className: 'lp-input',
                      type: 'range',
                      min: 0.1,
                      max: 1,
                      step: 0.05,
                      value: mask.strength || 0.6,
                      onChange: (event) => setLayer({ mask: { ...mask, strength: Number(event.target.value) } }),
                    }),
                  ),
                )
              : null,
          )
        : null,
    );
  };


  const group = (title, ...children) => h('section', { className: 'lp-settings-group' },
    h('h3', { className: 'lp-form-section' }, t(title)), ...children);
  const advanced = (title, ...children) => h(DialogDisclosure, {
    title: t(title),
    open: page === 'notify' && error ? true : undefined,
  }, ...children);
  const switchRow = (label, hint, value, onChange) => h('div', { className: 'lp-settings-switch' },
    h('div', null, h('strong', null, t(label)), hint ? h('div', { className: 'lp-meta' }, t(hint)) : null),
    h(Switch, { label: t(label), value, onChange }));

  const classification = ({ kind, title, hint, list, draft, onDraft, onAdd, placeholder, addLabel, selected, onSelect, empty, onRemove }) => {
    const active = list.includes(selected) ? selected : list[0];
    return group(title,
      h('form', { className: 'lp-toolbar', onSubmit: (event) => { event.preventDefault(); onAdd(); } },
        h('input', {
          className: 'lp-input', 'aria-label': t(placeholder), placeholder: t(placeholder),
          value: draft, onChange: (event) => onDraft(event.target.value),
        }),
        h('button', { className: 'lp-btn', type: 'submit', disabled: !draft.trim() }, t(addLabel))),
      active ? h('div', { className: 'lp-settings-classification' },
        h(Dropdown, { value: active, onChange: onSelect, options: list.map((name) => ({ value: name, label: name })) }),
        h('button', { className: 'lp-btn-ghost', type: 'button', onClick: () => onRemove(active) }, t('delete')),
        h(DialogDisclosure, { title: t(kind === 'tag' ? 'tagLibraryColor' : 'tagColor') },
          colorSwatches(kind, active)))
      : h('div', { className: 'lp-meta' }, t(empty)),
      hint ? h('div', { className: 'lp-meta' }, t(hint)) : null,
    );
  };

  const tagsPage = () => h('div', { className: 'lp-settings-sections lp-settings-collections' },
    classification({
      kind: 'type', title: 'sectionTags', hint: 'taskTypeAutoHint', list: types, draft: tagDraft, onDraft: setTagDraft,
      onAdd: addTag, placeholder: 'tagNamePlaceholder', addLabel: 'addTag', selected: selectedTag, onSelect: setSelectedTag,
      empty: 'noTags', onRemove: removeType,
    }),
    classification({
      kind: 'tag', title: 'sectionTagLibrary', list: tags, draft: tagLibDraft, onDraft: setTagLibDraft,
      onAdd: addTagLib, placeholder: 'tagLibName', addLabel: 'tagLibAdd', selected: selectedTagLib, onSelect: setSelectedTagLib,
      empty: 'tagLibEmpty', onRemove: removeTagLib,
    }));

  const regionDraftChanged = (form.adviceRegion || '').trim() !== (props.settings?.adviceRegion || '') ||
    (form.calendarAutoRefresh !== false) !== (props.settings?.calendarAutoRefresh !== false) ||
    Boolean(form.adviceRegionLocked) !== Boolean(props.settings?.adviceRegionLocked);
  const refreshNow = () => {
    setRefreshingRegion(true);
    setError('');
    api('calendar.refresh', {}).then((data) => {
      setCalendarInfo(data);
      window.dispatchEvent(new Event('lp-calendar-context-change'));
    }).catch((err) => setError(err.message)).finally(() => setRefreshingRegion(false));
  };

  const generalPage = () =>
    h(
      'div',
      { className: 'lp-settings-sections' },
      group('gradeSection',
        h('div', { className: 'lp-dialog-grid' },
          gradingFields(t, form.gradingDefault || 'neutral', value => set('gradingDefault', value), false),
          dialogSelect(t('gradePrompt'), { value: form.gradingPrompt || 'first',
            onChange: value => set('gradingPrompt', value),
            options: ['first','always','never'].map(value => ({ value, label: t('gradeAsk_' + value) })) })),
        gradingRules(t, form.gradingDefault || 'neutral', value => set('gradingDefault', value))),
      group('settingsLocation',
        h('div', { className: 'lp-setting-grid' },
          h('label', { className: 'lp-field' }, h('span', null, t('tipRegion')),
            h('input', { className: 'lp-input', value: form.adviceRegion || '', maxLength: 80,
              placeholder: t('tipRegionHint'), onChange: (event) => set('adviceRegion', event.target.value) })),
          h('label', { className: 'lp-field' }, h('span', null, t('calendarRefreshMode')),
            h('select', { className: 'lp-select', value: form.calendarAutoRefresh !== false ? 'auto' : 'manual',
              onChange: (event) => set('calendarAutoRefresh', event.target.value === 'auto') },
              h('option', { value: 'auto' }, t('calendarRefreshAuto')),
              h('option', { value: 'manual' }, t('calendarRefreshManual'))))),
        calendarInfo?.region ? h('div', { className: 'lp-meta' }, t('settingsCurrentRegion') + ' · ' + calendarInfo.region) : null,
        switchRow('calendarLockRegion', 'calendarLockHint', form.adviceRegionLocked === true, (next) => set('adviceRegionLocked', next)),
        h('div', { className: 'lp-settings-switch' },
          h('div', { className: 'lp-meta', role: 'status' },
            t(regionDraftChanged ? 'calendarRefreshOnSave' : calendarInfo?.updating ? 'calendarRefreshing' : 'calendarRefreshHint')),
          h('button', { type: 'button', className: 'lp-btn-ghost', onClick: refreshNow, disabled: refreshingRegion || regionDraftChanged }, t('calendarRefreshNow')))),
      group('studyTipTitle',
        switchRow('tipAutoGenerate', 'settingsStudyAdviceHint', form.dailyAdvice !== false, (next) => set('dailyAdvice', next))),
      h(LocalPlannerSettings, { t }),
      advanced('sectionData',
        h(
          'div',
          { className: 'lp-toolbar' },
          h('button', { className: 'lp-btn-ghost', type: 'button', disabled: busy, onClick: doExport }, t('exportData')),
          h(
            'button',
            { className: 'lp-btn-ghost', type: 'button', disabled: busy, onClick: () => fileRef.current && fileRef.current.click() },
            t('importData'),
          ),
          h('input', { ref: fileRef, type: 'file', accept: 'application/json', style: { display: 'none' }, onChange: doImport }),
        ), h('div', { className: 'lp-meta' }, t('backupScopeHint')), h('div', { className: 'lp-meta' }, t('generalHint')),
      ),
    );

  const notifyPage = () =>
    h(
      'div',
      { className: 'lp-settings-sections' },
      group('sectionNotify',
        switchRow('fSystemNotify', 'fSystemNotifyHint', form.systemNotify !== false, (next) => set('systemNotify', next)),
        h('label', { className: 'lp-field' },
          h('span', null, t('fNotificationHost')),
          h('select', { className: 'lp-select', value: form.notificationHost || 'auto',
            onChange: (event) => set('notificationHost', event.target.value) },
          ['auto', 'dsh', 'chatgpt'].map((host) => h('option', { key: host, value: host }, t('notifyHost_' + host)))),
          h('span', { className: 'lp-meta' }, t('fNotificationHostHint'))),
        switchRow('fPanelNotify', 'fPanelNotifyHint', form.panelNotify !== false, (next) => set('panelNotify', next)),
        h(
          'div',
          { className: 'lp-toolbar', style: { marginTop: 6 } },
          h('button', { className: 'lp-btn-ghost', type: 'button', onClick: testNotify,
            disabled: testingNotification, 'aria-busy': testingNotification }, t('notifyTest')),
          !browserNotificationsAllowed || permission === 'granted'
            ? null
            : h('button', { className: 'lp-btn-ghost', type: 'button', onClick: askPermission }, t('enableNotify')),
          browserNotificationsAllowed && h('span', { className: 'lp-settings-status' }, t('notifyState').replace('{s}', t('notifyPermission_' + permission))),
        ),
        feedback ? h('div', { className: 'lp-meta lp-feedback', role: 'status' }, feedback) : null,
      ),
      advanced('settingsNotifyWindows',
        h('div', { className: 'lp-setting-grid' },
          textField('weekdayWindows', t('fWeekdayWindows')),
          textField('weekendWindows', t('fWeekendWindows')),
          numberField('notifyGapMinutes', t('fGapMinutes')),
          numberField('nonUrgentQuotaPerWindow', t('fQuota')),
          numberField('maxRemindersPerWindow', t('fMaxPerWindow')),
          numberField('maxDeferHours', t('fMaxDefer')))),
      advanced('settingsNotifyLead',
        h('div', { className: 'lp-setting-grid' },
          numberField('leadTaskDays', t('fLeadTaskDays')),
          numberField('leadProjectDays', t('fLeadProjectDays')),
          numberField('longTermReminderHours', t('fLongTermHours'))),
        h('div', { className: 'lp-meta' }, t('settingsLeadHint'))),
      advanced('sectionTask', h('div', { className: 'lp-setting-grid' },
        numberField('archiveAfterDays', t('fArchiveDays')),
        numberField('deleteAfterDays', t('fDeleteDays')))),
    );

  const appearancePage = () =>
    h(
      'div',
      { className: 'lp-settings-sections' },
      group('sectionSkin',
      h(
        'div',
        { className: 'lp-field' },
        h('label', null, t('fSkinPreset')),
        h(Dropdown, {
          value: skinChoice,
          onChange: chooseSkin,
          options: listSkinOptions(t),
        }),
        h('div', { className: 'lp-meta' }, t('skinAppearanceOwner').replace('{name}', skinNameLabel())),
      )),
      advanced('skinManage',
        h(
          'div',
          { className: 'lp-toolbar', style: { marginTop: 6 } },
          h('input', {
            className: 'lp-input',
            value: skinName,
            maxLength: 24,
            'aria-label': t('skinNamePlaceholder'),
            placeholder: t('skinNamePlaceholder'),
            onChange: (event) => setSkinName(event.target.value),
          }),
          h('button', { className: 'lp-btn', type: 'button', onClick: saveCurrentSkin, disabled: !skinName.trim() }, t('skinSaveAs')),
          skinChoice.indexOf('user:') === 0
            ? h('button', { className: 'lp-btn-ghost', type: 'button', onClick: removeCurrentSkin }, t('skinDelete'))
            : null,
        ),
        h(
          'div',
          { className: 'lp-toolbar' },
          h(
            'button',
            {
              className: 'lp-btn-ghost',
              type: 'button',
              onClick: exportSkin,
            },
            t('skinExport'),
          ),
          h('button', { className: 'lp-btn-ghost', type: 'button', onClick: () => skinRef.current && skinRef.current.click() }, t('skinImport')),
          h('input', {
            ref: skinRef,
            type: 'file',
            accept: 'application/json',
            style: { display: 'none' },
            onChange: (event) => {
              const file = event.target.files && event.target.files[0];
              event.target.value = '';
              if (!file) return;
              const legacySkin = currentSkin();
              file
                .text()
                .then((text) => importAppearance(text, file.name.replace(/\.json$/i, '') || t('skinImport'), legacySkin))
                .then((name) => {
                  chooseSkin('user:' + name);
                  setFeedback(t('skinImported'));
                })
                .catch((err) => setError(err.message));
            },
          }),
        ),
      ),

      advanced('sectionFont',
      h(
        'div',
        { className: 'lp-setting-grid' },
        numberInput('tab', t('fFontTab'), appearance.font.tab, setFont),
        numberInput('title', t('fFontTitle'), appearance.font.title, setFont),
        numberInput('calendar', t('fFontCalendar'), appearance.font.calendar, setFont),
        numberInput('task', t('fFontTask'), appearance.font.task, setFont),
        numberInput('type', t('fFontType'), appearance.font.type, setFont),
        numberInput('tag', t('fFontTag'), appearance.font.tag, setFont),
        numberInput('meta', t('fFontMeta'), appearance.font.meta, setFont),
        numberInput('base', t('fFontBase'), appearance.font.base, setFont),
      ),
      h('div', { className: 'lp-meta' }, t('fFontHint'))),
      advanced('sectionSize',
      h(
        'div',
        { className: 'lp-setting-grid' },
        layoutInput('calendar', 'layoutCalendar'),
        numberInput('calendarHeight', t('fCalHeight'), appearance.size.calendarHeight, setSize),
        studyMode ? layoutInput('studyToday', 'layoutStudyToday') : null,
        studyMode ? layoutInput('studyPlan', 'layoutStudyPlan') : null,
        layoutInput('spacing', 'layoutSpacing'),
        layoutInput('fontFamily', 'layoutFontFamily'),
      ),
      h('div', { className: 'lp-meta' }, t('fCalHeightHint'))),
      studyMode ? advanced('sectionMistake',
      h(
        'div',
        { className: 'lp-setting-grid' },
        numberInput('mistakeColumns', t('fMistakeCols'), appearance.size.mistakeColumns, setSize),
        numberInput('mistakeHeight', t('fMistakeHeight'), appearance.size.mistakeHeight, setSize),
      ),
      h(
        'div',
        { className: 'lp-setting-grid' },
        numberInput('mistakeTitle', t('fMistakeTitleFs'), appearance.font.mistakeTitle, setFont),
        numberInput('mistakeAnswer', t('fMistakeAnswerFs'), appearance.font.mistakeAnswer, setFont),
        numberInput('mistakeReason', t('fMistakeReasonFs'), appearance.font.mistakeReason, setFont),
      ),
      h('div', { className: 'lp-meta' }, t('fMistakeHint'))) : null,
      advanced('sectionAccent',
      h(
        'div',
        { className: 'lp-row2' },
        APPEARANCE_AREAS.filter((area) => studyMode || area === 'planning').map((area) => {
          const title = t(area === 'study' ? 'fAccentStudy' : 'fAccentPlanning');
          const value = appearance.accent[area];
          return h('div', { className: 'lp-field', key: area },
            h('label', null, title),
            h('div', { className: 'lp-settings-color' },
              h('input', { className: 'lp-input', type: 'color', 'aria-label': title,
                value: value || (currentSkin() === 'clawd' ? '#a35039' : '#4f7cff'), onChange: (event) => setAccent(area, event.target.value) }),
              h('button', { className: 'lp-btn-ghost', type: 'button', onClick: () => setAccent(area, ''), disabled: !value }, t('colorReset'))));
        }),
      )),
      advanced('sectionBackground',
      h(
        'div',
        { className: 'lp-field' },
        h('label', null, t('fSurface')),
        h(
          'div',
          { className: 'lp-toolbar' },
          h('input', {
            className: 'lp-input',
            type: 'range',
            min: 0,
            max: 0.9,
            step: 0.05,
            value: appearance.surface ?? 0.15,
            'aria-label': t('fSurface'),
            disabled: !APPEARANCE_AREAS.some((area) => (area === 'planning' || studyMode) &&
              (appearance.background[area].mode === 'color' || (appearance.background[area].mode === 'image' && appearance.background[area].imageUrl))),
            onChange: (event) => {
              applyAppearance({ ...currentAppearance(), surface: Number(event.target.value) });
            },
          }),
          h('span', { className: 'lp-meta' }, `${Math.round((appearance.surface ?? 0.15) * 100)}%`),
        ),
        h('div', { className: 'lp-meta' }, t('fSurfaceHint')),
      ),
      backgroundFields('planning'),
      studyMode ? backgroundFields('study') : null),
    );

  const tabs = [
    { key: 'tags', label: t('tabTags') },
    { key: 'general', label: t('tabGeneral') },
    { key: 'notify', label: t('tabNotify') },
    { key: 'appearance', label: t('tabAppearance') },
  ];
  const hasPendingSettings = JSON.stringify(form) !== JSON.stringify(props.settings || {}) ||
    JSON.stringify(types) !== JSON.stringify(props.settings?.taskTypes || []) ||
    JSON.stringify(tags) !== JSON.stringify(props.settings?.tags || []);

  if (preview) {
    return h('div', { className: 'lp-settings-preview' },
      h('button', { type: 'button', className: 'lp-btn', autoFocus: true, onClick: () => setPreview(false) }, t('settingsReturn')));
  }

  return h(
    Modal,
    {
      title: `${t('settings')} · v0.9.53`,
      className: 'lp-settings',
      onClose: close,
    },
    h('div', { className: 'lp-settings-layout' },
      h('nav', { className: 'lp-settings-nav', 'aria-label': t('settings') },
        tabs.map((tab) =>
          h(
            'button',
            {
              key: tab.key,
              className: 'lp-settings-nav-button',
              type: 'button',
              'aria-current': page === tab.key ? 'page' : undefined,
              onClick: () => { setPage(tab.key); setFeedback(''); },
            },
            tab.label,
          ),
        ),
      ),
      h('div', { className: 'lp-settings-body', key: page },
        error ? h('div', { className: 'lp-err', role: 'alert' }, error) : null,
        feedback && page !== 'notify' ? h('div', { className: 'lp-meta lp-feedback', role: 'status' }, feedback) : null,
        page === 'tags' ? tagsPage() : page === 'general' ? generalPage() : page === 'notify' ? notifyPage() : appearancePage()),
    ),
      h(
        DialogActions,
        null,
        page === 'appearance' ? h('button', { type: 'button', className: 'lp-btn-ghost', onClick: () => setPreview(true), disabled: busy }, t('settingsPreview')) : null,
        h('button', { className: 'lp-btn-ghost', onClick: close, disabled: busy }, t(page === 'appearance' ? 'close' : 'cancel')),
        page !== 'appearance' || hasPendingSettings
          ? h('button', { className: 'lp-btn', onClick: save, disabled: busy }, t('save'))
          : null,
      ),
  );
}

// ---- dialogs/shelf-picker.js ----
function ShelfPicker(props) {
  const t = props.t;
  const items = props.items || [];
  const selected = props.selected || [];
  const toggle = (id) =>
    props.onChange(selected.includes(id) ? selected.filter((one) => one !== id) : [...selected, id]);
  const menu = useAnchoredMenu({
    count: items.length,
    activeIndex: -1,
    minWidth: 260,
    itemHeight: 30,
    maxHeight: 260,
    // Picking here toggles one item; the menu stays open for the next one.
    closeOnChoose: false,
    onChoose: (index) => {
      const item = items[index];
      if (item) toggle(item.id);
    },
  });
  const chosen = items.filter((item) => selected.includes(item.id));
  return h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6 } },
    chosen.length === 0
      ? null
      : h(
          'div',
          { className: 'lp-taglist' },
          chosen.map((item) =>
            h(
              'button',
              {
                key: item.id,
                type: 'button',
                className: 'lp-chip',
                'data-active': 'true',
                onClick: () => toggle(item.id),
              },
              `${item.title} ×`,
            ),
          ),
        ),
    h(
      'div',
      { className: 'lp-dd' },
      h(
        'button',
        {
          className: 'lp-select lp-dd-btn',
          type: 'button',
          ref: menu.anchorRef,
          'aria-haspopup': 'listbox',
          'aria-expanded': String(menu.open),
          'aria-controls': menu.open ? menu.menuId : undefined,
          'aria-activedescendant':
            menu.open && menu.active >= 0 && menu.active < items.length
              ? `${menu.menuId}-opt-${menu.active}`
              : undefined,
          onClick: menu.toggle,
          onKeyDown: menu.onKeyDown,
        },
        h('span', { className: 'lp-dd-value' }, `${t('studyTaskShelf')} · ${selected.length}`),
        h('span', { className: 'lp-dd-caret', 'aria-hidden': true }, '▾'),
      ),
      menu.open && menu.pos
        ? h(
            'div',
            null,
            h(
              'div',
              {
                className: 'lp-dd-menu',
                role: 'listbox',
                ref: menu.menuRef,
                'aria-multiselectable': 'true',
                id: menu.menuId,
                tabIndex: -1,
                style: {
                  ...menu.pos,
                  overflow: 'auto',
                  display: 'block',
                },
                onKeyDown: menu.onKeyDown,
              },
              items.length === 0
                ? h('div', { className: 'lp-meta', style: { padding: '6px 10px' } }, t('studyTaskNoShelf'))
                : items.map((item, index) =>
                    h(
                      'button',
                      Object.assign({}, menu.getItemProps(index, selected.includes(item.id)), {
                        className: 'lp-dd-item',
                        style: {
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'stretch',
                          gap: 2,
                          width: '100%',
                        },
                      }),
                      h(
                        'span',
                        { style: { display: 'flex', alignItems: 'center', gap: 6 } },
                        h(
                          'span',
                          {
                            style: {
                              flex: 1,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              color: 'var(--dsw-alias-label-primary)',
                            },
                          },
                          item.title,
                        ),
                        (item.tags || []).map((tag) =>
                          h(
                            'span',
                            {
                              key: tag,
                              className: 'lp-badge',
                              style: {
                                fontSize: 'var(--lp-meta-fs, 11px)',
                                color: 'var(--dsw-alias-brand-primary)',
                                borderColor: 'color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent)',
                              },
                            },
                            tag,
                          ),
                        ),
                        selected.includes(item.id)
                          ? h(
                              'span',
                              { className: 'lp-meta', style: { color: 'var(--dsw-alias-state-success-primary)' } },
                              '✓',
                            )
                          : null,
                      ),
                      h(
                        'span',
                        {
                          className: 'lp-meta',
                          style: {
                            fontSize: 'var(--lp-meta-fs, 11px)',
                            textAlign: 'left',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            opacity: 0.75,
                          },
                        },
                        item.path,
                      ),
                    ),
                  ),
            ),
          )
        : null,
    ),
  );
}

// ---- panels/planning.js ----
function PlannerNotice({ t, note, onDismiss, onUndo, busy }) {
  const [hovered, setHovered] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const { id, undoId, createdAt } = note;
  const text = undoId ? { title: `${t('deletedHint')} ${note.body}` } : describeReminder(note, t);
  React.useEffect(() => {
    if (hovered || focused) return undefined;
    const timer = setTimeout(() => onDismiss(id), 8000);
    return () => clearTimeout(timer);
  }, [id, hovered, focused, onDismiss]);

  return h('div', { className: 'lp-notice', title: createdAt ? new Date(createdAt).toLocaleString() : undefined,
    onMouseEnter: () => setHovered(true), onMouseLeave: () => setHovered(false),
    onFocus: () => setFocused(true), onBlur: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
    },
    onClick: (event) => { if (event.target === event.currentTarget) onDismiss(id); },
  },
    h('button', { className: 'lp-notice-dismiss', type: 'button', onClick: () => onDismiss(id),
      'aria-label': `${t('close')} · ${text.title}${text.body ? ` · ${text.body}` : ''}` },
      h('span', { className: 'lp-notice-title' }, text.title),
      text.body ? h('span', { className: 'lp-notice-body' }, text.body) : null),
    undoId ? h('button', { className: 'lp-btn-ghost lp-notice-undo', type: 'button', disabled: busy,
      onClick: () => onUndo(undoId) }, t('trashUndo')) : null);
}

function Panel(props) {
  const t = props.t;
  // The last snapshot and settings are cached so the first paint has content
  // while the real request is still in flight.
  const [cached] = React.useState(() => readPlannerCache());
  // The host slot sometimes keeps the first commit invisible until something
  // re-renders the tree; a couple of forced ticks make the panel paint itself.
  const [, forceTick] = React.useState(0);
  React.useEffect(() => {
    const first = setTimeout(() => forceTick((n) => n + 1), 40);
    const second = setTimeout(() => forceTick((n) => n + 1), 500);
    return () => {
      clearTimeout(first);
      clearTimeout(second);
    };
  }, []);
  const [tab, setTab] = React.useState(props.initialTab || 'calendar');
  const [pageRef, scheme] = usePageScheme();

  const [snapshot, setSnapshot] = React.useState(cached ? cached.snapshot : null);
  const [error, setError] = React.useState('');
  const [draft, setDraft] = React.useState('');
  const [planText, setPlanText] = React.useState(cached && cached.snapshot ? cached.snapshot.plan.bodyMarkdown || '' : '');
  const savedPlan = React.useRef(cached?.snapshot?.plan?.bodyMarkdown || '');
  const [busy, setBusy] = React.useState(false);
  const [editor, setEditor] = React.useState(null);
  const [settings, setSettings] = React.useState(cached ? cached.settings : null);
  const [settingsOpen, setSettingsOpen] = React.useState(null);
  const [notices, setNotices] = React.useState([]);
  const [trash, setTrash] = React.useState(null);
  const [trashError, setTrashError] = React.useState('');
  const [focusItem, setFocusItem] = React.useState('');
  const [confirmCard, setConfirmCard] = React.useState(null);
  const snapshotGeneration = React.useRef(0);
  const trashGeneration = React.useRef(0);

  // An in-app floating confirmation anchored to the control that asked, so
  // the desktop shell never needs to render a native dialog.
  const askConfirm = (event, options) => {
    // The card is centered by CSS: anchoring to the click kept drifting inside
    // the host shell, and a centered dialog reads the same everywhere.
    setConfirmCard({
      title: options.title,
      lines: options.lines || [],
      confirmLabel: options.confirmLabel,
      onConfirm: options.onConfirm,
    });
  };
  const [selectedKey, setSelectedKey] = React.useState(dayKey(new Date()));
  const [anchor, setAnchor] = React.useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const reloadData = React.useCallback(
    (background = false) => {
      const generation = ++snapshotGeneration.current;
      return api('snapshot', undefined, { fresh: !background }).then((data) => {
        if (generation !== snapshotGeneration.current) return data;
        setSnapshot(data);
        const previousPlan = savedPlan.current;
        savedPlan.current = data.plan.bodyMarkdown || '';
        const incomingPlan = savedPlan.current;
        setPlanText((current) => current === previousPlan ? incomingPlan : current);
        if (!background) {
          setError('');
        }
        writePlannerCache({ snapshot: data });
        return data;
      });
    },
    [],
  );

  const reload = React.useCallback(() => {
    reloadData().catch((err) => setError(err.message));
  }, [reloadData]);

  const reloadTrash = (active = () => true) => {
    const generation = ++trashGeneration.current;
    const current = () => active() && generation === trashGeneration.current;
    api('trash', undefined, { fresh: true }).then((rows) => {
      if (current()) { setTrash(rows.filter((item) => item.expiresAt > Date.now())); setTrashError(''); }
    }).catch((err) => { if (current()) setTrashError(err.message); });
  };
  useVisibleRefresh(reloadTrash, 15000, tab === 'archive', true);
  React.useEffect(() => {
    if (tab !== 'archive' || !trash?.length) return undefined;
    const until = Math.min(...trash.map((item) => item.expiresAt));
    const timer = setTimeout(() => setTrash((items) => items?.filter((item) => item.expiresAt > Date.now())),
      Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [tab, trash]);

  React.useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const refresh = () => {
      if (document.visibilityState !== 'hidden') reloadData(true).catch(() => {});
    };
    const timer = setInterval(refresh, 15000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [tab, reloadData]);

  React.useEffect(() => {
    // The panel can mount before the Web carrier accepts requests, so the first
    // load is retried instead of leaving the page empty.
    let alive = true;
    let attempt = 0;
    const tryLoad = () => {
      if (!alive) return;
      reloadData().catch((err) => {
        if (!alive) return;
        setError(err.message);
        attempt += 1;
        if (attempt <= 6) setTimeout(tryLoad, Math.min(4000, 200 * 2 ** attempt));
      });
    };
    tryLoad();
    return () => {
      alive = false;
    };
  }, [reloadData]);

  React.useEffect(() => {
    let alive = true;
    let attempt = 0;
    const trySettings = () => {
      if (!alive) return;
      api('settings')
        .then((data) => {
          if (!alive) return;
          setSettings(data);
          writePlannerCache({ settings: data });
        })
        .catch(() => {
          attempt += 1;
          if (alive && attempt <= 5) setTimeout(trySettings, Math.min(3000, 200 * 2 ** attempt));
        });
    };
    trySettings();
    return () => {
      alive = false;
    };
  }, []);


  React.useEffect(() => {
    const onBatch = (list) => {
      setNotices((current) => {
        const seen = new Set(current.map((note) => note.id));
        const fresh = list.filter((note) => !seen.has(note.id));
        return fresh.length ? [...fresh, ...current].slice(0, 8) : current;
      });
    };
    background.listeners.add(onBatch);
    const whenVisible = () => { if (document.visibilityState !== 'hidden') pullReminders(t); };
    whenVisible();
    document.addEventListener('visibilitychange', whenVisible);
    return () => {
      background.listeners.delete(onBatch);
      document.removeEventListener('visibilitychange', whenVisible);
    };
  }, []);

  const run = React.useCallback(
    (promise) => {
      setBusy(true);
      promise
        .then(() => reload())
        .catch((err) => setError(err.message))
        .finally(() => setBusy(false));
    },
    [reload],
  );

  const items = (snapshot && snapshot.items) || [];
  const taskTypes =
    settings && Array.isArray(settings.taskTypes)
      ? settings.taskTypes
      : ['学习', '工作', '生活', '其他'];
  const colorOverrides = (settings && settings.colorOverrides) || {};

  const toggleComplete = (item, done, event) => {
    if (item.derived?.studyManaged) return;
    if (!done) {
      run(api('item.complete', { id: item.id, done: false }));
      return;
    }
    setBusy(true);
    api('item.complete', { id: item.id, done: true })
      .then((outcome) => {
        if (outcome && outcome.blocked) {
          askConfirm(event, {
            title: t('forceCompleteTitle'),
            lines: [
              ...(outcome.blockers.children.length > 0
                ? [t('blockedChildren'), ...outcome.blockers.children.map((one) => `· ${one.title}`)]
                : []),
              ...(outcome.blockers.depends.length > 0
                ? [t('blockedDeps'), ...outcome.blockers.depends.map((one) => `· ${one.title}`)]
                : []),
              t('forceComplete'),
            ],
            confirmLabel: t('markDone'),
            onConfirm: () => {
              setBusy(true);
              api('item.complete', { id: item.id, done: true, force: true })
                .then(() => reload())
                .catch((err) => setError(err.message))
                .finally(() => setBusy(false));
            },
          });
          return;
        }
        reload();
      })
      .catch((err) => setError(err.message))
      .finally(() => setBusy(false));
  };

  const moveBoardItem = (move) => {
    api('item.board', move)
      .then((result) => {
        if (!result.blocked) return reloadData();
        const tasks = [...result.blockers.children, ...result.blockers.depends];
        askConfirm(null, {
          title: t('forceCompleteTitle'),
          lines: [...tasks.map((item) => '· ' + item.title), t('forceComplete')],
          confirmLabel: t('markDone'),
          onConfirm: () => run(api('item.board', { ...move, force: true })),
        });
      })
      .catch((error) => setError(error.message));
  };

  const restoreItem = (item) => {
    setBusy(true);
    api('item.restore', { id: item.id })
      // Refresh first: the tree can only reveal a row it already lists.
      .then(() => reloadData())
      .then(() => {
        setFocusItem(item.id);
        setTab('tree');
      })
      .catch((err) => setError(err.message))
      .finally(() => setBusy(false));
  };

  const dismissNotice = React.useCallback((id) => {
    setNotices((current) => current.filter((entry) => entry.id !== id));
  }, []);
  const undoDelete = (id) => {
    setBusy(true);
    api('item.undelete', { id }).then(() => {
      trashGeneration.current += 1;
      setTrash((items) => items?.filter((item) => item.id !== id) ?? null);
      dismissNotice(`undo-${id}`);
      reload();
    }).catch((err) => setError(err.message)).finally(() => {
      if (tab === 'archive') reloadTrash();
      setBusy(false);
    });
  };

  const openNewTask = () => setEditor({ kind: 'task', title: '' });
  const quickAdd = (event) => {        event.preventDefault();
    const title = draft.trim();
    if (!title) return;
    setDraft('');
    // Adding to today after 09:00 should not create an already-past deadline.
    const now = new Date();
    const nine = new Date(`${selectedKey}T09:00:00`);
    const target =
      selectedKey === dayKey(now) && nine.getTime() <= now.getTime() ? new Date(now.getTime() + 3600000) : nine;
    run(api('item.add', { kind: 'task', title, dueAt: target.toISOString() }));
  };

  return h(
    'div',
    {
      className: 'lp-page',
      ref: pageRef,
      'data-scheme': scheme,
      style: {
        colorScheme: scheme,
        '--lp-tone-low': PRIORITY_TONES[0].color,
        '--lp-tone-medium': PRIORITY_TONES[1].color,
        '--lp-tone-high': PRIORITY_TONES[2].color,
        '--lp-tone-highest': PRIORITY_TONES[3].color,
      },
    },
    h(
      'div',
      { className: 'lp-head' },
      h(
        'div',
        {
          className: 'lp-tabs',
          // A wheel scrolls the strip sideways once it no longer fits.
          onWheel: (event) => {
            const strip = event.currentTarget;
            if (strip.scrollWidth <= strip.clientWidth) return;
            if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
            strip.scrollLeft += event.deltaY;
          },
        },
        h('button', { className: 'lp-tab', 'data-active': String(tab === 'calendar'), onClick: () => setTab('calendar') }, t('tabCalendar')),
        h('button', { className: 'lp-tab', 'data-active': String(tab === 'tree'), onClick: () => setTab('tree') }, t('tabTree')),
        h('button', { className: 'lp-tab', 'data-active': String(tab === 'board'), onClick: () => setTab('board') }, t('tabBoard')),
        h('button', { className: 'lp-tab', 'data-active': String(tab === 'plan'), onClick: () => setTab('plan') }, t('tabPlan')),
        h('button', { className: 'lp-tab', 'data-active': String(tab === 'archive'), onClick: () => setTab('archive') }, t('tabArchive')),
        props.conversationPermissions ? h('button', { className: 'lp-tab', 'data-active': String(tab === 'permissions'),
          onClick: () => setTab('permissions') }, t('tabConversationPermissions')) : null,
      ),
      h('button', { className: 'lp-btn-ghost', onClick: () => setSettingsOpen('tags') }, t('settings')),
      h('button', { className: 'lp-btn-ghost', onClick: () => setEditor({ kind: 'task', title: '' }) }, t('newItem')),
    ),
    error ? h('div', { className: 'lp-err', style: { padding: '0 16px' } }, error) : null,
    !snapshot && !error ? h('div', { className: 'lp-meta', style: { padding: '10px 16px' } }, t('loading')) : null,
    tab === 'permissions' && props.conversationPermissions ? h(ConversationPermissions, { t }) : null,
    tab === 'calendar'
      ? h(CalendarView, {
          t,
          items,
          onRename: (id, title) => run(api('item.update', { id, patch: { title } })),
          selectedKey,
          anchor,
          draft,
          onDraft: setDraft,
          onSelect: setSelectedKey,
          onAnchor: setAnchor,
          onQuickAdd: quickAdd,
          onToggle: toggleComplete,
          onEdit: (item) => setEditor(item),
          onRegionSettings: () => setSettingsOpen('general'),
        })
      : null,
    tab === 'tree'
      ? h(
          'div',
          { className: 'lp-body lp-tree-page' },
          h(TreeView, {
            t,
            items,
            taskTypes,
            colorOverrides,
            onToggle: toggleComplete,
            onEdit: (item) => setEditor(item),
            onArchive: (item) => run(api('item.archive', { id: item.id })),
            onReorder: (item, direction) => run(api('item.reorder', { id: item.id, direction })),
            onDelete: (id) => {
              const target = items.find((entry) => entry.id === id);
              api('item.delete', { id })
                .then(() => {
                  reload();
                  setNotices((current) =>
                    [
                      { id: `undo-${id}`, undoId: id, body: target?.title || '', createdAt: new Date().toISOString() },
                      ...current,
                    ].slice(0, 8),
                  );
                })
                .catch((err) => setError(err.message));
            },
            onConfirm: askConfirm,
            onMove: (id, parentId, beforeId, taskType) => run(api('item.move', { id, parentId, beforeId, taskType })),
            onOutdent: (item) => {
              const parent = item.parentId ? items.find((entry) => entry.id === item.parentId) : null;
              run(api('item.move', { id: item.id, parentId: parent ? parent.parentId : null }));
            },
            onNew: (preset) => setEditor({ kind: 'task', title: '', ...(preset || {}) }),
            onCreate: (parentId, title, kind) => run(api('item.add', { kind, title, parentId })),
            onRename: (id, title) => run(api('item.update', { id, patch: { title } })),
            focusId: focusItem,
            onFocusHandled: () => setFocusItem(''),
          }),
        )
      : null,
    tab === 'archive'
      ? h(
          'div',
          { className: 'lp-body', style: { padding: 0 } },
          h(ArchiveView, { t, items, colorOverrides, onRestore: restoreItem, trash, trashError, onUndo: undoDelete, busy }),
        )
      : null,
    tab === 'board'
      ? h(
          'div',
          { className: 'lp-body lp-board-page' },
          h(BoardView, {
            t, items, colorOverrides,
            onCreate: openNewTask,
            onEdit: (item) => setEditor(item),
            onMove: moveBoardItem,
          }),
        )
      : null,
    tab === 'plan'
      ? h(
          'div',
          { className: 'lp-body' },
          h('textarea', {
            className: 'lp-plan',
            rows: 18,
            value: planText,
            placeholder: t('planPlaceholder'),
            onChange: (event) => setPlanText(event.target.value),
          }),
          h(
            'div',
            { style: { display: 'flex', justifyContent: 'flex-end', marginTop: 12 } },
            h('button', { className: 'lp-btn', onClick: () => run(api('plan.save', { bodyMarkdown: planText })), disabled: busy }, t('saveButton')),
          ),
        )
      : null,
    editor
      ? h(ItemEditor, {
          t,
          item: editor,
          items,
          taskTypes,
          tagLibrary: (settings && settings.tags) || [],
          colorOverrides,
          onClose: () => setEditor(null),
          onToggle: toggleComplete,
          onSaved: () => {
            setEditor(null);
            reload();
          },
        })
      : null,
    notices.length > 0
      ? h(
          'div',
          { className: 'lp-notices' },
          notices.map((note) => h(PlannerNotice, { key: note.id, t, note, onDismiss: dismissNotice, onUndo: undoDelete, busy })),
        )
      : null,
    settingsOpen
      ? h(SettingsModal, {
          t,
          initialPage: settingsOpen,
          settings:
            settings || {
              weekdayWindows: '10:00-13:00,19:00-02:00',
              weekendWindows: '10:00-02:00',
              leadTaskDays: 3,
              leadProjectDays: 8,
              notifyGapMinutes: 3,
              nonUrgentQuotaPerWindow: 2,
              maxRemindersPerWindow: 6,
              longTermReminderHours: 12,
              maxDeferHours: 48,
              archiveAfterDays: 30,
              deleteAfterDays: 90,
            },
          onClose: () => setSettingsOpen(false),
          onSaved: (data) => {
            setSettings(data);
            writePlannerCache({ settings: data });
            window.dispatchEvent(new Event('lp-calendar-context-change'));
            setSettingsOpen(false);
          },
          onImported: async ({ planApplied }) => {
            const [data, updated] = await Promise.all([reloadData(), api('settings', undefined, { fresh: true })]);
            if (planApplied) setPlanText(data.plan.bodyMarkdown || '');
            setSettings(updated);
            writePlannerCache({ settings: updated });
            window.dispatchEvent(new Event('lp-calendar-context-change'));
          },
        })
      : null,
    confirmCard
      ? h(
          Modal,
          { title: confirmCard.title, className: 'lp-confirm-modal', confirm: true, onClose: () => setConfirmCard(null) },
          h(
            'div',
            { className: 'lp-pop-list' },
            confirmCard.lines.map((line, index) => h('div', { key: index }, line)),
          ),
          h(
            DialogActions,
            null,
            h('button', { className: 'lp-btn-ghost', onClick: () => setConfirmCard(null) }, t('cancel')),
            h(
              'button',
              {
                className: 'lp-btn',
                onClick: () => {
                  const action = confirmCard.onConfirm;
                  setConfirmCard(null);
                  if (action) action();
                },
              },
              confirmCard.confirmLabel || t('save'),
            ),
          ),
        )
      : null,
  );
}

// ---- panels/session-switch.js ----
function SessionSwitch(props) {
  const t = props.t;
  const sessionId = props.sessionId;
  const [enabled, setEnabled] = React.useState(false);
  const [loadedSession, setLoadedSession] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [saveFailed, setSaveFailed] = React.useState(false);
  const [trackedSession, setTrackedSession] = React.useState('');
  const button = React.useRef(null);
  const revision = React.useRef(0);
  const changing = React.useRef(false);

  React.useEffect(() => {
    setLoadedSession('');
    setSaving(false);
    setSaveFailed(false);
    changing.current = false;
    revision.current++;
    if (!sessionId) return undefined;
    let alive = true;
    let timer;
    let remaining = 12;
    const recheck = () => { if (alive && remaining-- > 0) timer = setTimeout(read, 3000); };
    const read = () => {
      const version = revision.current;
      const updateSwitch = !changing.current;
      return api('session?sessionId=' + encodeURIComponent(sessionId), undefined, { timeout: 5000, retries: 0 })
        .then((data) => {
          if (alive) {
            if (updateSwitch && version === revision.current) {
              setEnabled(Boolean(data.enabled));
              setLoadedSession(sessionId);
            }
            setTrackedSession(data.studyTracking ? sessionId : '');
            if (data.studyTrackingPending) recheck();
          }
        })
        .catch(recheck);
    };
    read();
    return () => {
      alive = false;
      revision.current++;
      clearTimeout(timer);
    };
  }, [sessionId]);

  React.useEffect(() => {
    if (!sessionId || trackedSession !== sessionId) return undefined;
    return watchStudyActivity(sessionId, () => button.current);
  }, [sessionId, trackedSession]);

  const flip = () => {
    if (loadedSession !== sessionId || changing.current) return;
    const next = !enabled;
    const version = ++revision.current;
    const current = () => version === revision.current;
    changing.current = true;
    setSaving(true);
    setSaveFailed(false);
    api('session.toggle', { sessionId, enabled: next })
      .then((data) => { if (current()) setEnabled(Boolean(data.enabled)); })
      .catch(async () => {
        if (!current()) return;
        setSaveFailed(true);
        const data = await api('session?sessionId=' + encodeURIComponent(sessionId), undefined, { fresh: true, retries: 0 }).catch(() => null);
        if (data && current()) setEnabled(Boolean(data.enabled));
      })
      .finally(() => {
        if (!current()) return;
        changing.current = false;
        setSaving(false);
      });
  };
  const on = loadedSession === sessionId && enabled;

  return h(
    'button',
    {
      className: 'lp-switch',
      ref: button,
      type: 'button',
      role: 'switch',
      'aria-checked': String(on),
      'aria-busy': String(saving),
      'data-on': String(on),
      disabled: !sessionId || loadedSession !== sessionId || saving,
      title: saveFailed ? t('switchSaveError') : t(on ? 'switchTipOn' : 'switchTipOff'),
      onClick: flip,
    },
    h('span', { className: 'lp-switch-label' }, t('switchLabel')),
    h('span', { className: 'lp-switch-track' }, h('span', { className: 'lp-switch-knob' })),
    h('span', { className: 'lp-switch-state' }, on ? t('stateOn') : t('stateOff')),
  );
}

// ---- panels/study-external.js ----
function ExternalPresetSamples({ t, samples, onClose }) {
  const [kind, setKind] = React.useState('course');
  const [notice, setNotice] = React.useState('');
  const field = React.useRef(null);
  const commandField = React.useRef(null);
  const source = samples[kind];
  const command = 'node .dsh-study/' + (kind === 'group' ? 'group' : 'study') + '.mjs call study_agents_md';
  const copy = async (ref, text, copied, manual) => {
    const current = ref.current;
    try {
      await navigator.clipboard.writeText(text);
      if (ref.current === current) setNotice(copied);
    } catch {
      // If the host denies clipboard access, select only the requested text.
      if (!current || ref.current !== current) return;
      current.focus();
      current.select();
      setNotice(manual);
    }
  };
  const download = () => {
    try {
      const link = document.createElement('a');
      const url = URL.createObjectURL(new Blob([source, '\n'], { type: 'text/markdown;charset=utf-8' }));
      try {
        link.href = url;
        link.download = 'AGENTS.' + kind + '.example.md';
        link.click();
        setNotice('');
      } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    } catch { setNotice('studySampleDownloadFailed'); }
  };
  return h(Modal, { title: t('studyExternalSamples'), titleMeta: 'v0.9.53', wide: true, onClose },
    h('div', { className: 'lp-tabs', role: 'group', 'aria-label': t('studyExternalSamples') },
      ...['course', 'group'].map(key => h('button', {
        key, type: 'button', className: 'lp-tab', 'data-active': String(kind === key), 'aria-pressed': kind === key,
        onClick: () => { setKind(key); setNotice(''); },
      }, t(key === 'course' ? 'studySampleCourse' : 'studySampleGroup')))),
    h('div', { className: 'lp-meta' }, t(kind === 'course' ? 'studySampleCourseHint' : 'studySampleGroupHint')),
    h('textarea', { key: kind, ref: field, className: 'lp-input lp-external-sample', readOnly: true, spellCheck: false,
      'aria-label': t(kind === 'course' ? 'studySampleCourse' : 'studySampleGroup') + ' AGENTS.md', value: source }),
    h('div', { className: 'lp-meta' }, t('studySampleUpdateHint')),
    h('div', { className: 'lp-meta' }, t('studySampleCommandHint')),
    h('div', { className: 'lp-external-sample-command' },
      h('input', { key: 'cmd-' + kind, ref: commandField, className: 'lp-input', readOnly: true,
        'aria-label': t('studySampleCommandHint'), spellCheck: false, value: command, onFocus: (e) => e.target.select() }),
      h('button', { className: 'lp-btn-ghost', type: 'button',
        onClick: () => copy(commandField, command, 'studySampleCommandCopied', 'studySampleManualCommand') },
        t('studySampleCopyCommand'))),
    h('div', { role: 'status', className: 'lp-meta lp-external-sample-status' }, notice ? t(notice) : ''),
    h(DialogActions, null,
      h('button', { className: 'lp-btn-ghost', type: 'button', onClick: onClose }, t('close')),
      h('button', { className: 'lp-btn-ghost', type: 'button', onClick: download }, t('studySampleDownload')),
      h('button', { className: 'lp-btn', type: 'button',
        onClick: () => copy(field, source, 'studySampleCopied', 'studySampleManualCopy') }, t('studySampleCopy'))),
  );
}

function ExternalStudyTab({ t, onReload }) {
  const [folders, setFolders] = React.useState(null);
  const [tasks, setTasks] = React.useState([]);
  const [groups, setGroups] = React.useState([]);
  const [form, setForm] = React.useState(null);
  const [preview, setPreview] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [samples, setSamples] = React.useState(null);
  const longRequest = { timeout: 130000, retries: 0 };
  const fail = (reason) => setError(reason.message);
  const load = () => api('external-studies', undefined, { fresh: true }).then(setFolders).catch(fail);
  const loadTargets = () => Promise.all([
    api('study-tasks', undefined, { fresh: true }).then(setTasks),
    api('study-groups', undefined, { fresh: true }).then(setGroups),
  ]).catch(fail);
  React.useEffect(() => {
    load();
    loadTargets();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, []);
  const perform = (work) => {
    if (busy) return;
    setBusy(true);
    setError('');
    return work().catch(fail).finally(() => setBusy(false));
  };
  const update = (patch) => {
    setPreview(null);
    setForm((current) => current && { ...current, ...patch });
  };
  const close = () => {
    if (busy) return;
    setForm(null);
    setPreview(null);
    setError('');
  };
  const afterChange = () => {
    setForm(null);
    setPreview(null);
    onReload();
    return Promise.all([load(), loadTargets()]);
  };
  const attach = (details) =>
    api('external-study.attach', { ...form, revision: details.revision, append: details.needsApproval }, longRequest).then(afterChange);
  const submit = () => perform(async () => {
    if (form.folder) {
      await api('external-study.relocate', { id: form.folder.id, path: form.path });
      return afterChange();
    }
    if (preview) {
      try {
        return await attach(preview);
      } catch (error) {
        if (form.refreshId) setPreview(await api('external-study.preview', form));
        throw error;
      }
    }
    const details = await api('external-study.preview', form);
    if (!details.needsApproval && !details.transfer) return attach(details);
    setPreview(details);
  });
  const choose = () => perform(() => api('external-study.choose', {}, longRequest).then(({ path }) => {
    if (path) update({ path });
  }));
  const open = (folder) => perform(async () => {
    const opened = await api('external-study.open', { id: folder.id });
    if (!opened) throw new Error(t('studyExternalOpenFailed'));
  });
  const showSamples = () => perform(async () => {
    const next = await api('external-study.samples', undefined, { fresh: true, retries: 0 }).catch((error) => {
      if (error.message === 'unknown method: external-study.samples' || error.message.startsWith('HTTP 404:')) return null;
      throw error;
    });
    if (!next?.course || !next?.group) throw new Error(t('studySampleUnavailable'));
    setSamples(next);
  });
  const refreshPreset = (folder) => perform(async () => {
    const request = { path: folder.path, refreshId: folder.id, groupId: folder.groupId };
    const details = await api('external-study.preview', request);
    setForm(request);
    setPreview(details);
  });
  const togglePermission = async (folder, capability, enabled, confirmKey) => {
    if (enabled || await confirmPlanner(t(confirmKey), t)) {
      perform(() => api('external-study.permissions', { id: folder.id, capability, enabled: !enabled }).then(setFolders));
    }
  };
  const displayUpdatedAt = (value) => value ? new Date(value).toLocaleString() : t('studyExternalWaiting');
  const folderStatus = (folder) => {
    if (folder.groupId) return [t('studyGroupSection'), t(folder.missing ? 'studyExternalMissing' : 'studyExternalShared')];
    if (folder.parentGroupId) {
      const parent = groups.find((item) => item.id === folder.parentGroupId);
      const groupStatus = t(parent?.shared ? 'studyGroupSharedCourse' : 'studyGroupManagedCourse');
      const sync = folder.missing ? t('studyExternalMissing') : folder.lastSync
        ? displayUpdatedAt(folder.lastSync) : t('studyGroupCourseNoSync');
      return [parent?.title ? `${groupStatus} · ${parent.title}` : groupStatus, t('studyGroupIndependentCourse'), sync];
    }
    return [folder.shared ? t('studyExternalShared') : folder.agent || t('studyExternalAgentPending'),
      folder.missing ? t('studyExternalMissing') : displayUpdatedAt(folder.lastSync)];
  };
  const shareTarget = (value) => {
    const group = groups.find((item) => item.id === value);
    const task = tasks.find((item) => item.id === value);
    update({ groupId: group?.id || '', taskId: task?.id || '', path: group?.root || task?.workspacePath || '', independent: false });
  };
  const sharingChild = form?.share && !form.groupId && tasks.some((task) => task.id === form.taskId && task.parentGroupId);
  const errorMessage = error ? h('p', { className: 'lp-err', role: 'alert' }, error) : null;
  return h('div', { className: 'lp-body lp-external-workspaces' },
    h('div', { className: 'lp-group' },
      h('div', { className: 'lp-group-head lp-external-head' },
        h('strong', null, t('studyTabExternal')),
        h('div', { className: 'lp-external-actions' },
          h('button', { className: 'lp-btn-ghost', type: 'button', disabled: busy, onClick: showSamples },
            t('studyExternalSamples')),
          h('button', { className: 'lp-btn-ghost', type: 'button', disabled: busy,
            onClick: () => perform(() => api('external-study.sync', {}).then((next) => { setFolders(next); return onReload(); })),
          }, t('studyExternalSync')),
          h('button', { className: 'lp-btn-ghost', type: 'button', disabled: busy,
            onClick: () => { setError(''); setForm({ path: '', taskId: '', groupId: '', share: true }); loadTargets(); },
          }, t('studyExternalShare')),
          h('button', { className: 'lp-btn', type: 'button', disabled: busy,
            onClick: () => { setError(''); setForm({ path: '', title: '', taskId: '', template: 'list' }); },
          }, t('studyExternalImport')),
        )),
      !form ? errorMessage : null,
      folders === null ? h('div', { className: 'lp-empty' }, t('loading')) :
        folders.length === 0 ? h('div', { className: 'lp-empty' }, t('studyExternalEmpty')) :
          folders.map((folder) => h('div', { className: 'lp-row lp-external-folder', key: folder.id },
            h('div', { className: 'lp-external-info' },
              h('strong', null, folder.title),
              h('div', { className: 'lp-meta lp-external-path', title: folder.path }, folder.path),
              h('div', { className: 'lp-meta' }, folderStatus(folder).join(' · ')),
              folder.error && !folder.missing ? h('div', { className: 'lp-err' }, folder.error) : null,
              folder.habitsShared ? h('div', { className: 'lp-meta' }, t('studyExternalHabitsShared')) : null,
              folder.toolsShared ? h('div', { className: 'lp-meta' }, t('studyExternalToolsShared')) : null,
              folder.planningShared ? h('div', { className: 'lp-meta' }, t('studyExternalPlanningShared')) : null,
            ),
            h('div', { className: 'lp-external-actions' },
              (!folder.missing || folder.habitsShared) && h('button', {
                className: 'lp-btn-ghost', type: 'button', disabled: busy,
                onClick: () => togglePermission(folder, 'habits', folder.habitsShared, 'studyExternalHabitsConfirm'),
              }, t(folder.habitsShared ? 'studyExternalHabitsRevoke' : 'studyExternalHabitsShare')),
              (!folder.missing || folder.toolsShared) && h('button', {
                className: 'lp-btn-ghost', type: 'button', disabled: busy,
                onClick: () => togglePermission(folder, 'tools', folder.toolsShared,
                  folder.groupId ? 'studyExternalGroupToolsConfirm' : 'studyExternalToolsConfirm'),
              }, t(folder.toolsShared ? 'studyExternalToolsRevoke' : 'studyExternalToolsShare')),
              (!folder.missing || folder.planningShared) && h('button', {
                className: 'lp-btn-ghost', type: 'button', disabled: busy,
                onClick: () => togglePermission(folder, 'planning', folder.planningShared, 'studyExternalPlanningConfirm'),
              }, t(folder.planningShared ? 'studyExternalPlanningRevoke' : 'studyExternalPlanningShare')),
              folder.missing && (folder.parentGroupId || folder.groupId) ? null : folder.missing
                ? h('button', { className: 'lp-btn-ghost', type: 'button', disabled: busy,
                  onClick: () => { setError(''); setForm({ folder, path: '' }); },
                }, t('studyExternalRelocate'))
                : h('button', { className: 'lp-btn-ghost', type: 'button', disabled: busy, onClick: () => open(folder) }, t('studyExternalOpen')),
              !folder.missing && h('button', { className: 'lp-btn-ghost', type: 'button', disabled: busy,
                onClick: () => refreshPreset(folder) }, t('studyExternalRefreshPreset')),
              h('button', { className: 'lp-btn-ghost', type: 'button', disabled: busy,
                onClick: async () => {
                  if (await confirmPlanner(t(folder.parentGroupId ? 'studyGroupReturnConfirm' : 'studyExternalDetachConfirm'), t)) {
                    perform(() => (folder.parentGroupId
                      ? api('study-group.management', { id: folder.parentGroupId, taskId: folder.taskId, externalManagement: false })
                      : api('external-study.detach', { id: folder.id, groupId: folder.groupId })).then(afterChange));
                  }
                },
              }, t(folder.parentGroupId ? 'studyGroupReturnToParent' : 'studyExternalDetach')),
            ),
          )),
    ),
    samples ? h(ExternalPresetSamples, { t, samples, onClose: () => setSamples(null) }) : null,
    form ? h(Modal, { title: t(form.refreshId ? 'studyExternalRefreshPreset' : form.folder ? 'studyExternalRelocate' : form.share ? 'studyExternalShare' : 'studyExternalImport'), onClose: close },
      preview ? h('div', { className: 'lp-field' },
        h('strong', null, preview.taskTitle || preview.root),
        preview.transfer ? h('p', { className: 'lp-meta' }, t('studyExternalCopyNotice')) : null,
        preview.needsApproval || form.refreshId ? h('div', null,
          h('p', { className: 'lp-meta' }, t(!form.refreshId ? 'studyExternalAppendNotice'
            : form.groupId ? 'studyGroupRefreshNotice' : 'studyExternalRefreshNotice')),
          h('pre', { className: 'lp-external-preview', tabIndex: 0 }, preview.preview),
        ) : null,
      ) : h('div', { className: 'lp-field' },
        form.share ? dialogSelect(t('studyExternalTask'), {
          value: form.groupId || form.taskId,
          onChange: shareTarget,
          disabled: busy,
          options: [
            { value: '', label: t('studyExternalPickExisting') },
            ...groups.map((group) => ({ value: group.id, label: group.title + ' · ' + t('studyGroupSection') })),
            ...tasks.map((task) => {
              const parent = groups.find((group) => group.id === task.parentGroupId);
              return { value: task.id, label: parent ? parent.title + ' / ' + task.title : task.title };
            }),
          ],
        }) : null,
        sharingChild ? h('label', { className: 'lp-tree-row' },
          h('input', { type: 'checkbox', checked: Boolean(form.independent), disabled: busy,
            onChange: (event) => update({ independent: event.target.checked }) }), t('studyGroupExternalManagement')) : null,
        form.share ? h('p', { className: 'lp-meta' }, t(form.groupId ? 'studyExternalShareGroupNote'
          : sharingChild ? 'studyGroupExternalManagementHint' : 'studyExternalShareTaskNote')) : null,
        h('div', { className: 'lp-external-path-field' },
          dialogField(t('studyExternalPath'), { value: form.path, onChange: (event) => update({ path: event.target.value }), disabled: busy, readOnly: Boolean(form.share) }),
          !form.share && h('button', { className: 'lp-btn-ghost', type: 'button', onClick: choose, disabled: busy }, t('studyExternalChoose')),
        ),
        !form.folder && !form.share ? dialogSelect(t('studyExternalImportTask'), {
          value: form.taskId,
          onChange: (taskId) => update({ taskId }),
          disabled: busy,
          options: [{ value: '', label: t('studyTaskNew') }, ...tasks.filter((task) => !task.externalWorkspaceId)
            .map((task) => ({ value: task.id, label: task.title }))],
        }) : null,
        form.folder || form.share || form.taskId ? null : h('div', { className: 'lp-dialog-grid' },
          dialogField(t('studyTaskTitle'), { value: form.title, onChange: (event) => update({ title: event.target.value }),
            placeholder: t('studyExternalDefaultTitle'), disabled: busy }),
          dialogSelect(t('studyTaskTemplate'), {
            value: form.template, onChange: (template) => update({ template }), disabled: busy,
            options: ['list', 'tree', 'bank'].map((value) => ({ value, label: t('studyExternalTemplate_' + value) })),
          }),
        ),
      ),
      errorMessage,
      h(DialogActions, null,
        h('button', { className: 'lp-btn-ghost', type: 'button', onClick: close, disabled: busy }, t('cancel')),
      preview && !form.refreshId ? h('button', { className: 'lp-btn-ghost', type: 'button', onClick: () => { setPreview(null); setError(''); }, disabled: busy }, t('studyExternalBack')) : null,
        h('button', { className: 'lp-btn', type: 'button', onClick: submit, disabled: busy || !form.path.trim() || (sharingChild && !form.independent) },
          t(busy ? 'loading' : form.refreshId ? 'studyExternalRefreshPreset' : form.folder ? 'save'
            : form.share ? 'studyExternalShare' : preview ? 'studyExternalConfirm' : 'studyExternalImport')),
      ),
    ) : null,
  );
}

// ---- panels/study-habits.js ----
function StudyHabitTab({ t, data: habits, advice }) {
  const data = habits || {};
  const [week, setWeek] = React.useState(null);
  const [error, setError] = React.useState('');

  useVisibleRefresh((active) => {
    api('study-time').then((next) => {
      if (active()) { setWeek(next); setError(''); }
    }).catch((err) => { if (active()) setError(err.message); });
  }, 30000);

  const days = Array.isArray(data.days) ? data.days : [];
  const sessions = data.sessions || [];
  const weekDays = week?.days || [];
  const weekdays = weekdayLabels(t);
  const today = studyLocalDayKey();
  const daySeconds = (day) => Number(day.seconds ?? day.minutes * 60) || 0;
  const actualSeconds = (day) => Number(day.actualSeconds ?? day.actual * 60) || 0;
  const historyMax = Math.max(1, ...days.map(daySeconds));
  const plannedTotal = weekDays.reduce((sum, day) => sum + (Number(day.planned) || 0), 0);
  const actualTotal = weekDays.reduce((sum, day) => sum + actualSeconds(day), 0);
  const popularHours = (data.hours || []).filter((hour) => hour.seconds > 0)
    .sort((a, b) => b.seconds - a.seconds).slice(0, 3);
  const duration = (seconds) => {
    const whole = Math.max(0, Math.round(seconds) || 0);
    const minutes = Math.floor(whole / 60);
    const rest = whole % 60;
    return minutes ? minutes + t('studyMinuteUnit') + (rest ? ' ' + rest + t('studySecondUnit') : '') : whole + t('studySecondUnit');
  };
  const practiceLine = row => {
    const pct = (n, total) => total ? Math.round(100 * n / total) + '%' : '—';
    return [
      t('gradePractice') + ' ' + row.attempts,
      t('gradeIndependent') + ' ' + pct(row.independentCorrect, row.attempts - row.hinted),
      t('gradeHinted') + ' ' + pct(row.hintedCorrect, row.hinted),
      t('gradeDepend') + ' ' + pct(row.hinted, row.attempts),
      t('gradeRecovered') + ' ' + row.recoveredIndependent,
    ].join(' · ');
  };
  const metrics = [
    [t('habitStreak'), `${data.streak || 0} ${t('habitDays')}`],
    [t('habitAvg'), duration(data.averageSeconds ?? data.averageMinutes * 60)],
    [t('habitRate'), `${data.completionRate || 0}%`],
  ];

  return h('div', { className: 'lp-body lp-study-habits' },
    data.practice?.attempts > 0 ? h('section', { className: 'lp-card lp-study-section' },
      h('h2', { className: 'lp-card-title' }, t('gradeQuality')),
      h('p', null, practiceLine(data.practice)),
      h('div', { className: 'lp-meta' }, t('gradeGoal')),
      h(DialogDisclosure, { title: t('gradeCourses') }, ...(data.practiceByTask || []).map((row, index) =>
        h('div', { key: index }, h('strong', null, row.title), h('div', { className: 'lp-meta' }, practiceLine(row)))))) : null,
    h('section', { className: 'lp-card lp-study-section' },
      h('h2', { className: 'lp-card-title' }, t('habitCompletion')),
      h('dl', { className: 'lp-habit-metrics' }, metrics.map(([label, value]) =>
        h('div', { key: label }, h('dt', { className: 'lp-meta' }, label), h('dd', null, value)))),
      h('div', { className: 'lp-habit-summary lp-meta' },
        h('span', null, `${t('habitStudyDone')} ${data.studyDoneDays || 0}/${data.studyGoalDays || 0}`),
        h('span', null, `${t('habitTaskDone')} ${data.planningCompleted || 0}`),
        h('span', null, `${t('habitOnTime')} ${data.planningOnTime || 0}/${data.planningWithDeadline || 0}`)),
      popularHours.length > 0 && h('div', { className: 'lp-meta lp-habit-note' }, `${t('habitHourly')} · ` + popularHours.map((slot) =>
        `${String(slot.hour).padStart(2, '0')}:00 (${duration(slot.seconds)})`).join(' · '))),
    h('section', { className: 'lp-card lp-study-section lp-habit-timetable', 'aria-busy': !week && !error },
      h('header', { className: 'lp-habit-heading' },
        h('h2', { className: 'lp-card-title' }, t('timePlanTitle')),
        week && h('div', { className: 'lp-habit-summary lp-meta' },
          h('span', null, `${t('timePlanTotal')} ${plannedTotal}${t('studyMinuteUnit')}`),
          h('span', null, `${t('timePlanActual')} ${duration(actualTotal)}`))),
      error && h('div', { className: 'lp-err', role: 'alert' }, error),
      week ? h('div', { className: 'lp-week lp-habit-week' }, weekDays.map((day, index) =>
        h('div', { key: day.day, className: 'lp-week-day', 'aria-current': day.day === today ? 'date' : undefined,
          'data-planned': String(day.planned !== null) },
          h('div', { className: 'lp-timetable-day' }, h('span', null, weekdays[index]),
            h('time', { className: 'lp-meta', dateTime: day.day }, day.day.slice(5))),
          h('div', { className: 'lp-week-value' }, day.planned === null ? '—' : `${day.planned}${t('studyMinuteUnit')}`),
          h('div', { className: 'lp-meta' }, `${t('timePlanActual')} ${duration(actualSeconds(day))}`)))) :
        !error && h('div', { className: 'lp-meta', role: 'status' }, t('timePlanLoading')),
      h('p', { className: 'lp-meta lp-habit-note' }, t('timePlanAgentHint'))),
    h(StudyProfilePanel, { t, advice }),
    h('div', { className: 'lp-habit-history' },
      h('section', { className: 'lp-card lp-study-section' },
        h('h2', { className: 'lp-card-title' }, t('habitSessions')),
        h('p', { className: 'lp-meta lp-habit-note' }, t('habitTimingScope')),
        sessions.length ? h('ul', { className: 'lp-habit-list' }, sessions.map((session, index) =>
          h('li', { key: session.id, className: 'lp-habit-row' },
            h('span', { className: 'lp-habit-session' }, session.title || `${t('studyNav')} ${index + 1}`),
            h('span', { className: 'lp-habit-duration' }, duration(session.seconds))))) :
          h('p', { className: 'lp-empty' }, t('habitNoTime'))),
      h('section', { className: 'lp-card lp-study-section' },
        h('h2', { className: 'lp-card-title' }, t('habitRecent')),
        days.length ? h('ul', { className: 'lp-habit-list' }, days.map((day) =>
          h('li', { key: day.day, className: 'lp-habit-row' },
            h('time', { className: 'lp-meta', dateTime: day.day }, day.day.slice(5)),
            h('span', { className: 'lp-habit-track', 'aria-hidden': 'true' },
              daySeconds(day) > 0 && h('span', { className: 'lp-bar', style: { width: `${Math.round(daySeconds(day) / historyMax * 100)}%` } })),
            h('span', { className: 'lp-habit-duration' }, duration(daySeconds(day))),
            day.segments > 1 && h('span', { className: 'lp-meta' }, t('habitSegments').replace('{n}', String(day.segments)))))) :
          h('p', { className: 'lp-empty' }, t('habitNoRecords')))),
  );
}

// ---- panels/study-mistakes.js ----
function MistakeTab(props) {
  const t = props.t;
  const [filterTask, setFilterTask] = React.useState('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [editing, setEditing] = React.useState(null);
  const [preview, setPreview] = React.useState(null);
  const [form, setForm] = React.useState({ question: '', answer: '', reason: '' });
  const [hint, setHint] = React.useState('');
  const items = props.items || [];
  const taskOptions = [{ value: 'all', label: t('mistakeAllTasks') }];
  const seen = new Set();
  for (const item of items) {
    if (!item.taskId || seen.has(item.taskId)) continue;
    seen.add(item.taskId);
    taskOptions.push({ value: item.taskId, label: item.taskTitle || item.taskId });
  }
  const filtered = items.filter((item) => {
    if (filterTask !== 'all' && item.taskId !== filterTask) return false;
    const day = item.createdAt ? dayKey(new Date(item.createdAt)) : '';
    if (dateFrom && day < dateFrom) return false;
    if (dateTo && day > dateTo) return false;
    return true;
  });
  const filtering = filterTask !== 'all' || Boolean(dateFrom) || Boolean(dateTo);
  const ordered = React.useMemo(() => (filtering
    ? [...filtered].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    : (() => {
        const pool = [...filtered];
        for (let index = pool.length - 1; index > 0; index -= 1) {
          const swap = Math.floor(Math.random() * (index + 1));
          [pool[index], pool[swap]] = [pool[swap], pool[index]];
        }
        return pool;
      })()), [items, filterTask, dateFrom, dateTo]);
  const groups = new Map();
  for (const item of ordered) {
    const key = item.taskId || '';
    if (!groups.has(key)) groups.set(key, { title: item.taskTitle || t('mistakeNoTask'), items: [] });
    groups.get(key).items.push(item);
  }
  const [, forceAppearance] = React.useReducer((value) => value + 1, 0);
  React.useEffect(() => onAppearanceChange(forceAppearance), []);

  React.useEffect(() => {
    if (filterTask !== 'all' && !taskOptions.some((option) => option.value === filterTask)) {
      setFilterTask('all');
    }
  }, [filterTask, items.length]);

  const openEdit = (item) => {
    setEditing(item);
    setForm({ question: item.question, answer: item.answer || '', reason: item.reason || '' });
  };
  const saveEdit = () => {
    if (!editing) return;
    api('mistake.update', { id: editing.id, patch: form })
      .then(() => {
        setEditing(null);
        return props.onReload();
      })
      .catch((err) => props.onError(err.message));
  };
  const removeMistake = async (item) => {
    if (!await confirmPlanner(t('mistakeDeleteAsk'), t)) return false;
    return api('mistake.delete', { id: item.id })
      .then(() => props.onReload())
      .then(() => true)
      .catch((err) => {
        props.onError(err.message);
        return false;
      });
  };

  const explain = (item) => {
    api('mistake.brief', { id: item.id })
      .then((brief) => {
        const text = brief.prompt || '';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).catch(() => {});
        }
        setHint(t('mistakeCopied').replace('{name}', brief.taskTitle || t('mistakeNoTask')));
      })
      .catch((err) => props.onError(err.message));
  };
  const sourcesFor = (item) => {
    const citations = Array.isArray(item.sources) ? item.sources.map((source) =>
      [...new Set([source.title, source.url || source.path, source.file,
        source.pdfPage ? t('mistakePdfPage').replace('{n}', source.pdfPage) : '',
        source.bookPage ? t('mistakeBookPage').replace('{n}', source.bookPage) : '',
        source.section].filter(Boolean))].join(' · ')).filter(Boolean) : [];
    if (citations.length === 0 && item.source) citations.push(item.source);
    return citations;
  };
  const sourceList = (item, className, label) => {
    const citations = sourcesFor(item);
    if (citations.length === 0) return null;
    const list = h('ul', { className }, citations.map((citation, index) => h('li', { key: index }, citation)));
    return label ? h('div', { className: 'lp-pre-block' }, h('div', { className: 'lp-meta' }, label), list) : list;
  };
  return h(
    'div',
    { className: 'lp-body' },
    h(
      'div',
      { className: 'lp-toolbar' },
      h(Dropdown, { value: filterTask, onChange: setFilterTask, options: taskOptions }),
      h(
        'div',
        { className: 'lp-field', style: { margin: 0 } },
        h('label', null, t('mistakeFrom')),
        h('input', {
          className: 'lp-input',
          style: { background: controlSurface(0.45), backdropFilter: 'blur(6px)' },
          type: 'date',
          value: dateFrom,
          onChange: (event) => setDateFrom(event.target.value),
        }),
      ),
      h(
        'div',
        { className: 'lp-field', style: { margin: 0 } },
        h('label', null, t('mistakeTo')),
        h('input', {
          className: 'lp-input',
          style: { background: controlSurface(0.45), backdropFilter: 'blur(6px)' },
          type: 'date',
          value: dateTo,
          onChange: (event) => setDateTo(event.target.value),
        }),
      ),
      dateFrom || dateTo || filterTask !== 'all'
        ? h(
            'button',
            {
              className: 'lp-btn-ghost',
              type: 'button',
              onClick: () => {
                setFilterTask('all');
                setDateFrom('');
                setDateTo('');
              },
            },
            t('clear'),
          )
        : null,
      h('span', { className: 'lp-meta' }, `${filtered.length}/${items.length}`),
    ),
    hint ? h('div', { className: 'lp-meta' }, hint) : null,
    filtered.length === 0
      ? h('div', { className: 'lp-empty' }, t('mistakeEmpty'))
      : Array.from(groups.entries()).map(([taskId, group]) =>
          h(
            'div',
            { key: taskId || 'none', className: 'lp-group' },
            h(
              'div',
              { className: 'lp-group-head' },
              h('span', null, group.title),
              h('span', { className: 'lp-meta' }, String(group.items.length)),
            ),
            h(
              'div',
              {
                className: 'lp-study-grid lp-mistake-grid',
              },
              group.items.map((item) =>
                h(
                  'div',
                  {
                    key: item.id,
                    className: 'lp-card',
                    title: t('mistakeDblClick'),
                    onDoubleClick: () => setPreview(item),
                  },
                  h('div', { className: 'lp-card-title lp-mistake-title' }, item.question),
                  item.answer
                    ? h('div', { className: 'lp-card-meta lp-mistake-answer' }, `${t('mistakeAnswer')}: ${item.answer}`)
                    : null,
                  item.reason
                    ? h('div', { className: 'lp-card-meta lp-mistake-reason' }, `${t('mistakeReason')}: ${item.reason}`)
                    : null,
                  item.hintLevel != null ? h('div', { className: 'lp-meta' }, t('gradeHintLevel') + ' L' + item.hintLevel) : null,
                  item.memoryTip ? h('div', { className: 'lp-card-meta lp-mistake-reason' }, item.memoryTip) : null,
                  sourceList(item, 'lp-card-meta'),
                  h('div', { className: 'lp-card-meta' }, item.createdAt ? dayKey(new Date(item.createdAt)) : ''),
                  h(TagChips, { tags: item.tags }),
                  h(
                    'div',
                    { style: { display: 'flex', gap: 6, justifyContent: 'flex-end' } },
                    h(
                      'button',
                      {
                        className: 'lp-btn-ghost',
                        onClick: (event) => {
                          event.stopPropagation();
                          explain(item);
                        },
                      },
                      t('mistakeExplain'),
                    ),
                    h(
                      'button',
                      {
                        className: 'lp-btn-ghost',
                        onClick: (event) => {
                          event.stopPropagation();
                          openEdit(item);
                        },
                      },
                      t('edit'),
                    ),
                    h(
                      'button',
                      {
                        className: 'lp-btn-ghost',
                        onClick: (event) => {
                          event.stopPropagation();
                          removeMistake(item);
                        },
                      },
                      t('delete'),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
    editing
      ? h(
          Modal,
          { title: t('mistakeEdit'), onClose: () => setEditing(null) },
            dialogField(t('mistakeQuestion'), {
              rows: 4,
              value: form.question,
              onChange: (event) => setForm({ ...form, question: event.target.value }),
            }, 'textarea'),
            dialogField(t('mistakeAnswer'), {
              rows: 3,
              value: form.answer,
              onChange: (event) => setForm({ ...form, answer: event.target.value }),
            }, 'textarea'),
            h(DialogDisclosure, {
              title: t('mistakeReason'),
              hint: form.reason ? t('dialogHasDetails') : undefined,
            },
              h('textarea', {
                className: 'lp-input',
                'aria-label': t('mistakeReason'),
                rows: 3,
                value: form.reason,
                onChange: (event) => setForm({ ...form, reason: event.target.value }),
              }),
            ),
            editing.taskTitle
              ? h('div', { className: 'lp-meta' }, `${t('mistakeSource')}: ${editing.taskTitle}`)
              : null,
            h(
              DialogActions,
              null,
              h('button', { className: 'lp-btn-ghost', onClick: () => setEditing(null) }, t('cancel')),
              h('button', { className: 'lp-btn', onClick: saveEdit }, t('save')),
            ),
        )
      : null,
    preview
      ? h(
          Modal,
          { title: t('mistakePreview'), className: 'lp-mistake-preview', onClose: () => setPreview(null) },
            preview.taskTitle ? h('div', { className: 'lp-meta' }, `${t('mistakeSource')}: ${preview.taskTitle}`) : null,
            h(
              'div',
              { className: 'lp-pre-block' },
              h('div', { className: 'lp-meta' }, t('mistakeQuestion')),
              h('div', { className: 'lp-pre-body' }, preview.question),
            ),
            preview.answer
              ? h(
                  'div',
                  { className: 'lp-pre-block' },
                  h('div', { className: 'lp-meta' }, t('mistakeAnswer')),
                  h('div', { className: 'lp-pre-body' }, preview.answer),
                )
              : null,
            preview.reason
              ? h(
                  'div',
                  { className: 'lp-pre-block' },
                  h('div', { className: 'lp-meta' }, t('mistakeReason')),
                  h('div', { className: 'lp-pre-body' }, preview.reason),
                )
              : null,
            preview.memoryTip ? h('div', { className: 'lp-pre-block' },
              h('div', { className: 'lp-meta' }, t('mistakeMemoryTip')),
              h('div', { className: 'lp-pre-body' }, preview.memoryTip)) : null,
            sourceList(preview, 'lp-pre-body lp-mistake-sources', t('mistakeMaterialSource')),
            h('div', { className: 'lp-meta' }, preview.createdAt ? dayKey(new Date(preview.createdAt)) : ''),
            h(
              DialogActions,
              null,
              h('button', { className: 'lp-btn-ghost', onClick: () => explain(preview) }, t('mistakeExplain')),
              h(
                'button',
                {
                  className: 'lp-btn-ghost',
                  onClick: () => {
                    openEdit(preview);
                    setPreview(null);
                  },
                },
                t('edit'),
              ),
              h(
                'button',
                {
                  className: 'lp-btn-ghost',
                  onClick: () => {
                    removeMistake(preview).then((removed) => {
                      if (removed) setPreview(null);
                    });
                  },
                },
                t('delete'),
              ),
              h('button', { className: 'lp-btn', onClick: () => setPreview(null) }, t('close')),
            ),
        )
      : null,
  );
}

// ---- panels/study-overview.js ----
function TodayStudyProgress({ t, tasks }) {
  if (!tasks.length) return null;
  const done = (task) => task.state === 'done' || task.doneToday === true;
  const completed = tasks.filter(done).length;
  const label = t('studyTodayCompleted').replace('{n}', completed).replace('{total}', tasks.length);
  return h('div', { className: 'lp-group lp-today-study-progress' },
    h('div', { className: 'lp-group-head lp-today-study-head' },
      h('strong', null, t('studyTodayTasks')),
      h('span', { className: 'lp-meta', role: 'status' }, label),
    ),
    tasks.map((task) =>
      h('div', { key: task.id, className: 'lp-tree-row lp-today-study-task', 'data-done': String(done(task)) },
        h('span', { className: 'lp-title', title: task.title }, task.title,
          task.externalWorkspaceId ? h('span', { className: 'lp-badge lp-external-badge' },
            t(task.shared ? 'studyExternalShared' : 'studyExternalLabel')) : null),
        h('div', { className: 'lp-today-study-targets lp-meta' },
          h('span', null, `${t('studyNewLabel')} ${task.answeredNew ?? 0}/${task.targetNew ?? task.dailyNew ?? 0}`),
          h('span', null, `${t('studyReviewLabel')} ${task.answeredReview ?? 0}/${task.targetReview ?? task.dailyReview ?? 0}`),
          done(task) ? h('span', { className: 'lp-today-study-done' }, t('studyDone')) : null,
        ),
      ),
    ),
  );
}

function StudyOverview(props) {
  const t = props.t;
  // The learning data comes from the parent page, which every tab shares.
  const data = props.data || null;
  const tip = props.advice?.tip;
  const [error, setError] = React.useState('');
  const [studyTasks, setStudyTasks] = React.useState(null);
  const [progressError, setProgressError] = React.useState('');
  const reload = () => props.onReload?.();
  React.useEffect(() => {
    let active = true;
    const loadProgress = (initial = false) => {
      if (initial !== true && document.visibilityState === 'hidden') return;
      api('study-tasks').then((rows) => {
        if (!active) return;
        setStudyTasks(Array.isArray(rows) ? rows : []);
        setProgressError('');
      }).catch((err) => {
        if (active) setProgressError(err.message);
      });
    };
    loadProgress(true);
    const timer = setInterval(loadProgress, 10000);
    document.addEventListener('visibilitychange', loadProgress);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', loadProgress);
    };
  }, []);
  const finishPlan = (entry) =>
    api('plan.done', { id: entry.id })
      .then(reload)
      .catch((err) => setError(err.message));
  const finishMistake = (mistake) =>
    api('mistake.review', { id: mistake.id, days: 3 })
      .then(reload)
      .catch((err) => setError(err.message));
  const subjects = (data && data.subjects) || [];
  const topics = (data && data.topics) || [];
  const due = topics.filter((topic) => topic.due);
  // Study days roll over at 04:00, like the host-side scheduler.
  const todayKey = studyLocalDayKey();
  const todayPlan = ((data && data.plan) || []).filter((entry) => entry.date === todayKey);
  const todayTasks = (studyTasks || []).filter((task) => task.state !== 'todo' && !task.scheduled);
  const dueMistakes = ((data && data.mistakes) || []).filter((entry) => entry.due);
  const date = new Date(todayKey + 'T12:00:00');
  const adviceLines = (tip?.text?.trim() || t('tipPending')).split(/\r?\n/);
  // Mastery is owned by the tutor: the page only displays it.
  const masteryLabel = (value) => `${Math.min(10, Math.max(0, Number(value) || 0))}/10`;
  return h(
    'div',
    { className: 'lp-body lp-study-today' },
    error ? h('div', { className: 'lp-err' }, error) : null,
    progressError ? h('div', { className: 'lp-err', role: 'alert' }, progressError) : null,
    h('header', { className: 'lp-study-today-head' },
      h('h2', null, t('dayLabel').replace('{m}', String(date.getMonth() + 1)).replace('{d}', String(date.getDate())),
        h('small', null, weekdayLabels(t)[(date.getDay() + 6) % 7])),
      h('button', { className: 'lp-btn-ghost', type: 'button', onClick: props.onOpenPlan }, t('studyTabPlan') + ' ›')),
    h('div', { className: 'lp-study-today-grid' },
    h('section', { className: 'lp-card lp-study-today-primary' },
    h('div', { className: 'lp-card-title' }, t('studyTodayPlan')),
    h(TodayStudyProgress, { t, tasks: todayTasks.filter((task) => !task.parentGroupId) }),
    h(StudyGroups, { t, tasks: studyTasks || [], onReload: reload, onError: setProgressError, overview: true }),
    todayPlan.length ? h(
      'div',
      { className: 'lp-toolbar' },
          h('span', { className: 'lp-meta' }, t('studyTodayCompleted').replace('{n}', todayPlan.filter((entry) => entry.doneAt).length).replace('{total}', todayPlan.length)),
    ) : null,
    todayPlan.length === 0
      ? studyTasks && !todayTasks.length ? h('div', { className: 'lp-empty' }, t('studyNoTodayPlan')) : null
      : todayPlan.map((entry) =>
          h(
            'div',
            { key: entry.id, className: 'lp-tree-row', 'data-done': String(Boolean(entry.doneAt)) },
            h(
              'span',
              { className: 'lp-title' },
              (topics.find((topic) => topic.id === entry.topicId) || {}).title || entry.kind,
            ),
            h('span', { className: 'lp-badge' }, entry.kind === 'review' ? t('masteryReview') : t('masteryLearning')),
            h('span', { className: 'lp-meta' }, `${entry.minutes}${t('studyMinuteUnit')}`),
            entry.materials && entry.materials.length > 0
              ? h(
                  'span',
                  { className: 'lp-meta', title: entry.materials.map((one) => one.title).join('、') },
                  `📎${entry.materials.length}`,
                )
              : null,
            entry.doneAt
              ? h('span', { className: 'lp-meta' }, t('studyDone'))
              : h('button', { className: 'lp-btn-ghost', onClick: () => finishPlan(entry) }, t('studyFinish')),
          ),
        ),
    ),
    h('aside', { className: 'lp-study-today-review' },
    h('section', { className: 'lp-card' },
    h('div', { className: 'lp-study-today-card-title' }, h('strong', null, t('studyDue')), h('span', { className: 'lp-meta' }, due.length)),
    due.length === 0
      ? h('div', { className: 'lp-meta' }, t('studyNoDue'))
      : due.map((topic) =>
          h(
            'div',
            { key: topic.id, className: 'lp-tree-row' },
            h('span', { className: 'lp-title' }, topic.title),
          ),
        ),
    ),
    h('section', { className: 'lp-card' },
    h('div', { className: 'lp-study-today-card-title' }, h('strong', null, t('studyMistakeReview')), h('span', { className: 'lp-meta' }, dueMistakes.length)),
    dueMistakes.length === 0
      ? h('div', { className: 'lp-meta' }, t('studyNoMistake'))
      : dueMistakes.map((mistake) =>
          h(
            'div',
            { key: mistake.id, className: 'lp-tree-row' },
            h('span', { className: 'lp-title', title: mistake.reason || '' }, mistake.question),
            h('span', { className: 'lp-meta' }, mistake.answer),
            h('button', { className: 'lp-btn-ghost', onClick: () => finishMistake(mistake) }, t('studyFinish')),
          ),
        ),
    )),
    ),
    h('section', { className: 'lp-card lp-study-advice' },
      h('details', null,
        h('summary', null,
          h('strong', null, t('studyTipTitle')),
          tip ? h('span', { className: 'lp-meta' }, t({ deepseek: 'tipDeepSeek', chatgpt: 'tipChatGPT' }[tip.source] || 'tipLocal')) : null,
          h('span', { className: 'lp-advice-excerpt' }, adviceExcerpt(adviceLines) || t('tipPending'))),
        h('div', { className: 'lp-advice-copy' }, ...adviceBlocks(adviceLines))),
      props.advice && h(StudyAdviceRefresh, { t, advice: props.advice })),
    subjects.map((subject) =>
      h(
        'div',
        { key: subject.id, className: 'lp-group' },
        h('div', { className: 'lp-group-head' }, h('span', null, subject.title)),
        topics
          .filter((topic) => topic.subjectId === subject.id)
          .map((topic) =>
            h(
              'div',
              { key: topic.id, className: 'lp-tree-row' },
              h('span', { className: 'lp-title' }, topic.title),
              h(
                'span',
                { className: 'lp-badge', 'data-mastery': topic.mastery, title: t('masteryReadOnly') },
                masteryLabel(topic.mastery),
              ),
            ),
          ),
      ),
    ),
  );
}

// ---- panels/study-plan.js ----
// The knowledge-base types the host ships; shared by the create and edit dialogs.
const TEMPLATE_OPTIONS = [
  { value: 'list', label: 'list · 列表库' },
  { value: 'tree', label: 'tree · 知识树' },
  { value: 'bank', label: 'bank · 题库' },
  { value: 'custom', label: 'custom · 自定义' },
];
// Tasks created before the rename keep their old id; show the canonical one.
const TEMPLATE_ALIASES = { 'word-bank': 'list', outline: 'tree', 'outline-bank': 'bank' };
const normalizeTemplate = (value) => TEMPLATE_ALIASES[value] || value;

function studyLaneNodes(tasks, groups, showEmptyGroups = false) {
  const byMember = new Map(groups.flatMap((group) => group.tasks.map((task) => [task.id, group])));
  const parents = new Map();
  const nodes = [];
  for (const task of tasks) {
    const group = byMember.get(task.id);
    if (!group) {
      nodes.push({ task });
      continue;
    }
    if (!parents.has(group.id)) {
      const branch = { group, children: [] };
      parents.set(group.id, branch);
      nodes.push(branch);
    }
    parents.get(group.id).children.push(task);
  }
  if (showEmptyGroups) {
    for (const group of groups) {
      if (!parents.has(group.id) && group.tasks.every((task) => task.state === 'done' || task.doneToday)) {
        nodes.push({ group, children: [] });
      }
    }
  }
  return nodes;
}

function StudyGroups({ t, tasks, onReload, onError, overview = false, renderPlan }) {
  const [groups, setGroups] = React.useState([]);
  const [form, setForm] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const load = (active = () => true) => api('study-groups', undefined, { fresh: true })
    .then((rows) => { if (active()) setGroups(rows); })
    .catch((error) => { if (active()) onError(error.message); });
  useVisibleRefresh(load, 30000, true, true);
  const save = (event) => {
    event.preventDefault();
    if (busy) return;
    const route = form.id ? form.taskId !== undefined ? 'attach' : 'today' : 'create';
    setBusy(true);
    api('study-group.' + route, form, { timeout: 300000 })
      .then((next) => {
        setForm(null);
        setGroups((current) => current.some((row) => row.id === next.id)
          ? current.map((row) => row.id === next.id ? next : row) : [...current, next]);
        onReload();
      })
      .catch((error) => onError(error.message))
      .finally(() => setBusy(false));
  };
  const assigned = new Set(groups.flatMap((group) => group.tasks.map((task) => task.id)));
  const group = form?.id && groups.find((row) => row.id === form.id);
  const options = tasks.filter((task) => !assigned.has(task.id) && !task.missing);
  const attaching = form?.taskId !== undefined;
  if (overview && !groups.length) return null;
  const controls = {
    create: () => setForm({ title: '', root: '' }),
    add: (row) => setForm({ id: row.id, taskId: '', externalManagement: false }),
    choose: (row) => setForm({ id: row.id, taskIds: row.selectedTaskIds }),
    hasOptions: options.length > 0,
    reload: load,
  };
  return h(React.Fragment, null, renderPlan ? renderPlan(groups, controls) : h('section', { className: 'lp-card lp-study-section' },
    h('div', { className: 'lp-group-head' }, h('strong', null, t('studyGroups'))),
    groups.map((row) => h('details', { key: row.id, className: 'lp-field' },
      h('summary', null, row.title, ' · ', row.selectedTaskIds.length
        ? row.completed + '/' + row.selectedTaskIds.length + ' ' + t('studyDone')
        : t('studyGroupUnplanned')),
      row.tasks.filter((task) => !overview || row.selectedTaskIds.includes(task.id)).map((task) => h('div', { className: 'lp-tree-row', key: task.id },
        h('span', { className: 'lp-title' }, task.title),
        task.externalWorkspaceId && h('span', { className: 'lp-badge' }, t(task.dshOnly
          ? (row.shared ? 'studyGroupSharedCourse' : 'studyGroupDshOnly') : 'studyGroupIndependentCourse')),
        h('span', { className: 'lp-meta' }, task.doneToday ? t('studyDone') :
          t('studyNewLabel') + ' ' + task.answeredNew + '/' + task.targetNew + ' · ' +
          t('studyReviewLabel') + ' ' + task.answeredReview + '/' + task.targetReview)))))),
    form ? h(Modal, { title: t(!form.id ? 'studyGroupCreate' : attaching ? 'studyGroupAdd' : 'studyGroupChooseToday'),
      onClose: () => { if (!busy) setForm(null); } },
      h('form', { onSubmit: save },
        !form.id ? h('div', { className: 'lp-field' },
          dialogField(t('studyGroupName'), { value: form.title, required: true, disabled: busy,
            onChange: (event) => setForm({ ...form, title: event.target.value }) }),
          dialogField(t('studyGroupWorkspace'), { value: form.root, required: true, disabled: busy,
            onChange: (event) => setForm({ ...form, root: event.target.value }) }))
          : attaching ? h('div', { className: 'lp-field' },
            h('p', { className: 'lp-meta' }, t('studyGroupMigration')),
            dialogSelect(t('studyExternalTask'), { value: form.taskId, disabled: busy,
              options: [{ value: '', label: '—' }, ...options.map((task) => ({ value: task.id, label: task.title }))],
              onChange: (taskId) => setForm({ ...form, taskId, externalManagement: false }) }),
            h('label', { className: 'lp-tree-row' },
              h('input', { type: 'checkbox', checked: form.externalManagement, disabled: busy,
                onChange: (event) => setForm({ ...form, externalManagement: event.target.checked }) }),
              t('studyGroupExternalManagement')),
            h('small', { className: 'lp-meta' }, t('studyGroupExternalManagementHint')))
          : group?.tasks.map((task) => h('label', { key: task.id, className: 'lp-tree-row' },
            h('input', { type: 'checkbox', checked: form.taskIds.includes(task.id),
              disabled: busy || ((task.scheduled || task.missing) && !form.taskIds.includes(task.id)),
              onChange: (event) => setForm({ ...form, taskIds: event.target.checked ? [...form.taskIds, task.id] : form.taskIds.filter((id) => id !== task.id) }) }),
            task.title)),
        h(DialogActions, null,
          h('button', { type: 'submit', className: 'lp-btn', disabled: busy || (attaching && !form.taskId) },
            t(busy ? 'loading' : 'save'))))) : null,
  );
}

function StudyPlanTab(props) {
  const t = props.t;
  const data = props.data || { subjects: [], topics: [], plan: [] };
  const [draft, setDraft] = React.useState('');
  const [collapsedSubjects, setCollapsedSubjects] = React.useState(new Set());
  const [collapsedBranches, setCollapsedBranches] = React.useState(new Set());
  const [showSubjectAdd, setShowSubjectAdd] = React.useState(false);
  const drag = React.useRef(null);
  const [dropTarget, setDropTarget] = React.useState('');
  const [scheduling, setScheduling] = React.useState(null);
  const [startAt, setStartAt] = React.useState('');
  const [savingSchedule, setSavingSchedule] = React.useState(false);
  const [scheduleError, setScheduleError] = React.useState('');
  const [tasks, setTasks] = React.useState([]);
  const [weekMinutes, setWeekMinutes] = React.useState(null);
  const [editingTask, setEditingTask] = React.useState(null);
  const [newTask, setNewTask] = React.useState(null);
  const [creatingTask, setCreatingTask] = React.useState(false);
  const [choosingFolder, setChoosingFolder] = React.useState(false);
  const [createError, setCreateError] = React.useState('');
  const [subjectEditing, setSubjectEditing] = React.useState(null);
  const [subjectForm, setSubjectForm] = React.useState({ title: '', examDate: '', note: '' });
  const [taskForm, setTaskForm] = React.useState({ title: '', workspacePath: '', template: 'list' });
  const [taskShelf, setTaskShelf] = React.useState([]);
  const reloadTasks = (fresh = false) =>
    api('study-tasks', undefined, { fresh })
      .then((list) => setTasks(Array.isArray(list) ? list : []))
      .catch((error) => props.onError(error.message));
  React.useEffect(() => {
    reloadTasks();
    const timer = setInterval(reloadTasks, 5000);
    return () => clearInterval(timer);
  }, []);
  // The week plan is written by the study conversation; this panel only shows it,
  // refreshed on the same beat as the task list.
  React.useEffect(() => {
    const loadWeek = () =>
      api('study-time')
        .then((week) => {
          const total = (week.days || []).reduce((sum, day) => sum + (Number(day.planned) || 0), 0);
          setWeekMinutes(total);
        })
        .catch(() => {});
    loadWeek();
    const timer = setInterval(loadWeek, 30000);
    return () => clearInterval(timer);
  }, []);
  const openNewTask = (group = null, reloadGroups) => {
    setCreateError('');
    setNewTask({
      requestId: globalThis.crypto?.randomUUID?.(), group, reloadGroups, title: '', workspacePath: '', template: 'list',
      grading: 'inherit', dailyNew: 5, dailyReview: 10, subjectId: '', shelfIds: [], future: false, startAt: '',
    });
  };
  const closeNewTask = () => { if (!creatingTask && !choosingFolder) setNewTask(null); };
  const updateNewTask = (patch) => {
    setCreateError('');
    setNewTask((current) => current && { ...current, ...patch });
  };
  const chooseTaskFolder = () => {
    setChoosingFolder(true);
    api('external-study.choose', {}, { timeout: 130000, retries: 0 })
      .then(({ path }) => { if (path) updateNewTask({ workspacePath: path }); })
      .catch((error) => setCreateError(error.message))
      .finally(() => setChoosingFolder(false));
  };
  const createTask = (event) => {
    event.preventDefault();
    if (!newTask || creatingTask || choosingFolder || !newTask.title.trim()) return;
    const { group, reloadGroups, ...fields } = newTask;
    const method = group ? 'study-group.course.create' : 'studytask.create';
    setCreatingTask(true);
    setCreateError('');
    return api(method, {
      ...fields,
      ...(group && { groupId: group.id }),
      title: newTask.title.trim(),
      workspacePath: newTask.workspacePath.trim(),
      dailyNew: Number(newTask.dailyNew),
      dailyReview: Number(newTask.dailyReview),
      startAt: newTask.future && newTask.startAt ? new Date(newTask.startAt).toISOString() : '',
    })
      .then(() => {
        setNewTask(null);
        return Promise.all([reloadTasks(true), reloadGroups?.(), props.onReload()]);
      })
      .catch((error) => {
        setCreateError(error.message === `unknown method: ${method}` ? t('studyCreateNeedsRestart') : error.message);
      })
      .finally(() => setCreatingTask(false));
  };
  const openTask = (task) => {
    setEditingTask(task);
    setTaskForm({ title: task.title, workspacePath: task.workspacePath, template: normalizeTemplate(task.template),
      grading: task.grading || 'neutral', subjectId: task.subjectId || '', dailyNew: task.dailyNew ?? 5, dailyReview: task.dailyReview ?? 10,
      externalManagement: Boolean(task.parentGroupId && !task.dshOnly) });
    setTaskShelf((task.materials || []).map((one) => one.id));
  };
  const saveTask = () => {
    if (!editingTask) return;
    api('studytask.update', {
      id: editingTask.id,
      patch: {
        title: taskForm.title.trim(),
        workspacePath: taskForm.workspacePath.trim(),
        template: taskForm.template,
        grading: taskForm.grading,
        ...(Number(taskForm.dailyNew) !== (editingTask.dailyNew ?? 5) ||
          Number(taskForm.dailyReview) !== (editingTask.dailyReview ?? 10)
          ? { dailyNew: Number(taskForm.dailyNew), dailyReview: Number(taskForm.dailyReview) } : {}),
        ...(taskForm.subjectId !== (editingTask.subjectId || '') ? { subjectId: taskForm.subjectId || null } : {}),
      },
    })
      .then(() => api('studytask.materials', { id: editingTask.id, shelfIds: taskShelf }))
      .then(() => {
        if (editingTask.parentGroupId && taskForm.externalManagement !== !editingTask.dshOnly) {
          return api('study-group.management', { id: editingTask.parentGroupId, taskId: editingTask.id,
            externalManagement: taskForm.externalManagement });
        }
      })
      .then(() => {
        setEditingTask(null);
        return reloadTasks(true);
      })
      .catch((err) => props.onError(err.message));
  };
  const addSubject = (event) => {
    event.preventDefault();
    const title = draft.trim();
    if (!title) return;
    setDraft('');
    api('subject.add', { title })
      .then(() => { setShowSubjectAdd(false); return props.onReload(); })
      .catch((err) => props.onError(err.message));
  };


  const taskState = (task) => task.state || (task.doneToday ? 'done' : task.scheduled ? 'todo' : 'doing');
  const active = tasks.filter((task) => taskState(task) === 'doing');
  const done = tasks.filter((task) => taskState(task) === 'done');
  const future = tasks.filter((task) => taskState(task) === 'todo').sort((a, b) =>
    String(a.scheduledAt || '~').localeCompare(String(b.scheduledAt || '~')));
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const todayKey = studyLocalDayKey();
  const upcoming = data.plan.filter((entry) => !entry.doneAt && entry.date >= todayKey);
  const fail = (error) => props.onError(error.message);
  const change = (method, body, reload) => {
    props.onError('');
    return api(method, body).then(reload).catch(fail);
  };
  const startDrag = (event, kind, id) => {
    drag.current = { kind, id };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', id);
  };
  const endDrag = () => {
    drag.current = null;
    setDropTarget('');
  };
  const showDrop = (event, key, kind) => {
    if (drag.current?.kind !== kind) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    setDropTarget(key);
  };
  const readDrop = (event, kind) => {
    if (drag.current?.kind !== kind) return '';
    event.preventDefault();
    event.stopPropagation();
    const id = drag.current.id;
    endDrag();
    return id;
  };
  const dropZone = (key) => ({
    'data-drop': dropTarget === key ? 'inside' : undefined,
    onDragOver: (event) => showDrop(event, key, 'task'),
    onDragLeave: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setDropTarget('');
    },
    onDrop: (event) => {
      const task = taskById.get(readDrop(event, 'task'));
      if (!task || taskState(task) === 'done' || (taskState(task) === 'todo') === (key === 'future')) return;
      if (key === 'future') showSchedule(task);
      else change('studytask.schedule', { id: task.id, future: false }, () => reloadTasks(true));
    },
  });
  const showSchedule = (task) => {
    setScheduling(task);
    setStartAt(task.scheduledAt ? toLocalInput(task.scheduledAt) : '');
    setScheduleError('');
  };
  const saveSchedule = (event) => {
    event.preventDefault();
    if (!scheduling) return;
    const task = scheduling;
    const timestamp = startAt ? new Date(startAt).toISOString() : '';
    props.onError('');
    setSavingSchedule(true);
    setScheduleError('');
    api('studytask.schedule', { id: task.id, future: true, startAt: timestamp })
      .then(() => {
        setScheduling(null);
        return reloadTasks(true);
      })
      .catch((error) => setScheduleError(error.message))
      .finally(() => setSavingSchedule(false));
  };

  const sectionTitle = (label, count, action) => h('div', { className: 'lp-study-section-head' },
    h('h3', null, label), h('span', { className: 'lp-study-section-count' }, count), action);
  const taskGoals = (form, update, disabled = false) => h('div', { className: 'lp-dialog-grid' },
    ...[['dailyNew', 'studyExternalNewTarget'], ['dailyReview', 'studyExternalReviewTarget']].map(([key, label]) =>
      dialogField(t(label), {
        type: 'number', min: 0, max: 200, required: true, disabled, value: form[key],
        onChange: (event) => update({ [key]: event.target.value }),
      })));
  const taskSubject = (value, onChange, disabled = false) => dialogSelect(t('studySubjects'), {
    value, onChange, disabled, options: [
      { value: '', label: t('studyNoSubjectLink') },
      ...data.subjects.map((subject) => ({ value: subject.id, label: subject.title })),
    ],
  });
  const editTitle = (value, action) => h('button', {
    type: 'button',
    className: 'lp-title lp-study-task-title',
    title: value + ' · ' + t('studyDoubleClick'),
    onDoubleClick: action,
    onClick: (event) => { if (event.detail === 0) action(); },
  }, value);

  const renderTask = (task, group) => {
    const state = taskState(task);
    const schedule = state === 'todo' ? (task.scheduledAt ?
      toLocalInput(task.scheduledAt).replace('T', ' ') : t('studyUnscheduledStart')) : null;
    return h('div', {
      key: task.id, className: 'lp-row lp-study-task', 'data-status': state,
      draggable: state !== 'done',
      onDragStart: (event) => startDrag(event, 'task', task.id),
      onDragEnd: endDrag,
    },
      h('span', { className: 'lp-drag-handle', 'aria-hidden': true }, state === 'done' ? '✓' : '⠿'),
      h('div', { className: 'lp-study-task-main' },
        editTitle(task.title, () => openTask(task)),
        h('div', { className: 'lp-study-task-detail lp-meta' },
          schedule || (t('studyNewLabel') + ' ' + (task.answeredNew || 0) + '/' + (task.targetNew || 0) +
            ' · ' + t('studyReviewLabel') + ' ' + (task.answeredReview || 0) + '/' + (task.targetReview || 0)),
          task.missing ? h('span', { className: 'lp-badge' }, t('studyTaskMissing')) : null)),
      task.externalWorkspaceId ? h('span', { className: 'lp-badge lp-external-badge' },
        t(group ? (task.dshOnly ? (group.shared ? 'studyGroupSharedCourse' : 'studyGroupDshOnly') : 'studyGroupIndependentCourse')
          : (task.shared ? 'studyExternalShared' : 'studyExternalLabel'))) : null,
      h('span', { className: 'lp-actions lp-study-actions' },
        state === 'done' ? null : h('button', {
          className: 'lp-mini', type: 'button', title: t(state === 'todo' ? 'studySetStart' : 'studySchedule'),
          'aria-label': t(state === 'todo' ? 'studySetStart' : 'studySchedule'), onClick: () => showSchedule(task),
        }, '◷'),
        state === 'todo' ? h('button', {
          className: 'lp-mini', type: 'button', title: t('studyStartNow'), 'aria-label': t('studyStartNow'),
          onClick: () => change('studytask.schedule', { id: task.id, future: false }, () => reloadTasks(true)),
        }, '▶') : null,
        h('button', {
          className: 'lp-mini', type: 'button', title: t('studyTaskEdit'), 'aria-label': t('studyTaskEdit'), onClick: () => openTask(task),
        }, '⋯')));
  };
  const moveSubject = (id, anchorId, after) => change('subject.move', { id, anchorId, after }, props.onReload);
  const linkTask = (subjectId, taskId) => change('subject.task', { subjectId, taskId }, () => reloadTasks(true));
  const afterMiddle = (event) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return event.clientY >= bounds.top + bounds.height / 2;
  };
  const toggleSubject = (id) => setCollapsedSubjects((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const editSubject = (subject) => {
    setSubjectEditing(subject);
    setSubjectForm({ title: subject.title, examDate: subject.examDate || '', note: subject.note || '' });
  };
  const renderSubject = (subject, index) => {
    const linked = tasks.filter((task) => task.subjectId === subject.id);
    const open = !collapsedSubjects.has(subject.id);
    return h('div', { key: subject.id, className: 'lp-study-subject' },
      h('div', {
        className: 'lp-row lp-study-subject-head',
        draggable: true,
        'data-drop': dropTarget === subject.id + ':before' ? 'before' :
          dropTarget === subject.id + ':after' ? 'after' : dropTarget === subject.id ? 'inside' : undefined,
        onDragStart: (event) => startDrag(event, 'subject', subject.id),
        onDragEnd: endDrag,
        onDragOver: (event) => {
          if (drag.current?.kind === 'task') showDrop(event, subject.id, 'task');
          else if (drag.current?.id !== subject.id) {
            showDrop(event, subject.id + (afterMiddle(event) ? ':after' : ':before'), 'subject');
          }
        },
        onDragLeave: (event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setDropTarget('');
        },
        onDrop: (event) => {
          if (drag.current?.kind === 'task') {
            const id = readDrop(event, 'task');
            if (!id) return;
            setCollapsedSubjects((current) => {
              const next = new Set(current);
              next.delete(subject.id);
              return next;
            });
            linkTask(subject.id, id);
          } else {
            const id = readDrop(event, 'subject');
            if (id && id !== subject.id) moveSubject(id, subject.id, afterMiddle(event));
          }
        },
      },
        h('button', {
          className: 'lp-caret', type: 'button', disabled: !linked.length,
          'data-open': String(open), 'data-empty': String(!linked.length),
          'aria-expanded': open, 'aria-label': t(open ? 'collapseAll' : 'expandAll'),
          onClick: () => toggleSubject(subject.id),
        }, '▾'),
        editTitle(subject.title, () => editSubject(subject)),
        h('span', { className: 'lp-meta' }, linked.length),
        subject.examDate ? h('span', { className: 'lp-meta' }, t('studyExam') + ' ' + subject.examDate) : null,
        h('span', { className: 'lp-actions lp-study-actions' },
          h('button', {
            className: 'lp-mini', type: 'button', title: t('studyMoveUp'), 'aria-label': t('studyMoveUp'),
            disabled: index === 0, onClick: () => moveSubject(subject.id, data.subjects[index - 1].id, false),
          }, '↑'),
          h('button', {
            className: 'lp-mini', type: 'button', title: t('studyMoveDown'), 'aria-label': t('studyMoveDown'),
            disabled: index === data.subjects.length - 1, onClick: () => moveSubject(subject.id, data.subjects[index + 1].id, true),
          }, '↓'),
          h('button', {
            className: 'lp-mini', type: 'button', title: t('studySubjectEdit'), 'aria-label': t('studySubjectEdit'), onClick: () => editSubject(subject),
          }, '⋯'))),
      open && linked.length ? h('div', { className: 'lp-children lp-study-links' },
        linked.map((task) => h('div', { key: task.id, className: 'lp-row lp-study-link', 'data-status': taskState(task) },
          editTitle(task.title, () => openTask(task)),
          h('span', { className: 'lp-meta' }, t('col' + ({ todo: 'Todo', doing: 'Doing', done: 'Done' }[taskState(task)])))))) : null);
  };
  const renderLane = (rows, groups, controls, lane, empty) => {
    const nodes = studyLaneNodes(rows, groups, lane === 'active');
    if (!nodes.length) return h('div', { className: 'lp-empty' }, empty);
    return nodes.map(({ task, group, children }) => {
      if (task) return renderTask(task);
      const key = lane + ':' + group.id;
      const open = !collapsedBranches.has(key);
      return h('div', { key, className: 'lp-study-branch' },
        h('div', { className: 'lp-tree-row lp-study-branch-head' },
          h('button', { className: 'lp-btn-ghost lp-study-branch-toggle', type: 'button', 'aria-expanded': open,
            onClick: () => setCollapsedBranches((current) => {
              const next = new Set(current);
              if (next.has(key)) next.delete(key);
              else next.add(key);
              return next;
            }) },
            h('span', { 'aria-hidden': true }, open ? '▾' : '▸'),
            h('span', { className: 'lp-title' }, group.title),
            h('span', { className: 'lp-meta' }, children.length)),
          lane !== 'done' && h('div', { className: 'lp-study-branch-actions' },
            h('button', { type: 'button', className: 'lp-btn-ghost',
              onClick: () => openNewTask(group, controls.reload) }, t('studyGroupNewCourse')),
            h('button', { type: 'button', className: 'lp-btn-ghost', disabled: !controls.hasOptions,
              onClick: () => controls.add(group) }, t('studyGroupAdd')),
            h('button', { type: 'button', className: 'lp-btn-ghost',
              onClick: () => controls.choose(group) }, t('studyGroupChooseToday')))),
        open && children.length > 0 && h('div', { className: 'lp-children lp-study-branch-children' }, children.map((child) => renderTask(child, group))));
    });
  };
  return h(
    'div',
    { className: 'lp-body lp-study-planner' },
    h(StudyGroups, { t, tasks, onReload: () => { reloadTasks(true); props.onReload(); }, onError: props.onError,
      renderPlan: (groups, controls) => h(React.Fragment, null,
        h('div', { className: 'lp-study-create-actions' },
          h('button', { className: 'lp-btn-ghost', type: 'button', onClick: controls.create }, t('studyGroupCreate')),
          h('button', { className: 'lp-btn', type: 'button', onClick: () => openNewTask() }, t('studyTaskNew'))),
        h('div', { className: 'lp-study-planner-grid' },
      h('section', { className: 'lp-card lp-study-section', ...dropZone('active') },
        sectionTitle(t('studyTaskList'), active.length),
        weekMinutes !== null ? h('div', { className: 'lp-meta lp-study-lane-meta' }, t('studyWeekPlan').replace('{n}', weekMinutes)) : null,
        renderLane(active, groups, controls, 'active', t('studyNoActive'))),
      h('section', { className: 'lp-card lp-study-section', ...dropZone('future') },
        sectionTitle(t('studyUpcoming'), future.length),
        weekMinutes !== null ? h('div', { className: 'lp-meta lp-study-lane-meta lp-study-lane-spacer', 'aria-hidden': true }) : null,
        renderLane(future, groups, controls, 'future', t('studyDropFuture')))),
        done.length ? h('details', { className: 'lp-study-section lp-card' },
          h('summary', null, t('studyTaskDoneToday') + ' · ' + done.length), renderLane(done, groups, controls, 'done')) : null),
    }),
    h('section', { className: 'lp-card lp-study-section' },
      sectionTitle(t('studySubjects'), data.subjects.length, h('button', {
        className: 'lp-btn-ghost', type: 'button', 'aria-expanded': showSubjectAdd,
        onClick: () => setShowSubjectAdd(!showSubjectAdd),
      }, showSubjectAdd ? t('cancel') : '+ ' + t('studyAddSubject'))),
      showSubjectAdd ? h('form', { className: 'lp-toolbar', onSubmit: addSubject },
        h('input', {
          className: 'lp-input', autoFocus: true, value: draft, placeholder: t('studyAddSubject'), 'aria-label': t('studyAddSubject'),
          onChange: (event) => setDraft(event.target.value),
        }),
        h('button', { className: 'lp-btn', type: 'submit' }, t('addButton'))) : null,
      data.subjects.length ? data.subjects.map(renderSubject) : h('div', { className: 'lp-empty' }, t('studyNoSubject'))),
    upcoming.length ? h('details', { className: 'lp-study-section lp-card' },
      h('summary', null, t('studyExistingPlans')),
      upcoming.map((entry) => h('label', { key: entry.id, className: 'lp-study-link' },
        h('span', null, entry.title || data.topics.find((topic) => topic.id === entry.topicId)?.title || entry.kind),
        h('input', {
          type: 'date', className: 'lp-input', value: entry.date,
          onChange: (event) => {
            if (event.target.value) change('plan.move', { id: entry.id, date: event.target.value }, props.onReload);
          },
        })))) : null,
    scheduling ? h(Modal, { title: t('studySetStart') + ' · ' + scheduling.title, onClose: () => setScheduling(null) },
      h('form', { id: 'lp-study-schedule-form', className: 'lp-dialog-stack', onSubmit: saveSchedule },
        h('label', { className: 'lp-field' }, t('studyStartOptional'), h('input', {
          className: 'lp-input', type: 'datetime-local', value: startAt,
          onChange: (event) => setStartAt(event.target.value),
        })),
        h('p', { className: 'lp-meta' }, t('studyStartHint')),
        scheduleError ? h('p', { className: 'lp-err', role: 'alert' }, scheduleError) : null,
      ),
      h(DialogActions, null,
        h('button', { className: 'lp-btn-ghost', type: 'button', onClick: () => setScheduling(null) }, t('cancel')),
        h('button', { className: 'lp-btn', type: 'submit', form: 'lp-study-schedule-form', disabled: savingSchedule }, t('save')),
      ),
    ) : null,
    editingTask ? h(
      Modal,
      { title: `${t('studyTaskEdit')} · ${editingTask.title}`, onClose: () => setEditingTask(null) },
      dialogField(t('studyTaskTitle'), {
        value: taskForm.title,
        onChange: (event) => setTaskForm({ ...taskForm, title: event.target.value }),
      }),
      dialogField(t(editingTask.externalWorkspaceId && !editingTask.parentGroupId ? 'studyTabExternal' : 'studyTaskPath'), {
        value: taskForm.workspacePath,
        readOnly: Boolean(editingTask.externalWorkspaceId),
        onChange: (event) => setTaskForm({ ...taskForm, workspacePath: event.target.value }),
      }),
      h('div', { className: 'lp-dialog-grid' },
        dialogSelect(t('studyTaskTemplate'), {
          value: taskForm.template,
          disabled: Boolean(editingTask.externalWorkspaceId),
          onChange: (value) => setTaskForm({ ...taskForm, template: value }),
          options: TEMPLATE_OPTIONS,
        }),
        gradingFields(t, taskForm.grading, grading => setTaskForm({ ...taskForm, grading }), true, false, data.gradingDefault),
      ),
      gradingRules(t, taskForm.grading, grading => setTaskForm({ ...taskForm, grading }), false, data.gradingDefault),
      taskGoals(taskForm, (patch) => setTaskForm({ ...taskForm, ...patch })),
      h(DialogDisclosure, { title: t('studyTaskLinks') },
        editingTask.parentGroupId ? h('label', { className: 'lp-tree-row' },
          h('input', { type: 'checkbox', checked: taskForm.externalManagement,
            onChange: (event) => setTaskForm({ ...taskForm, externalManagement: event.target.checked }) }),
          t('studyGroupExternalManagement')) : null,
        taskSubject(taskForm.subjectId, (subjectId) => setTaskForm({ ...taskForm, subjectId })),
        h(ShelfPicker, { t, items: props.shelf, selected: taskShelf, onChange: setTaskShelf }),
      ),
      h(DialogActions, null,
        h('button', {
          className: 'lp-btn-ghost lp-dialog-side-action',
          type: 'button',
          onClick: async () => {
            const id = editingTask.id;
            if (!await confirmPlanner(t('studyTaskDeleteConfirm'), t)) return;
            api('studytask.delete', { id })
              .then(() => {
                setEditingTask(null);
                return reloadTasks(true);
              })
              .catch((err) => props.onError(err.message));
          },
        }, t('delete')),
        h('button', { className: 'lp-btn-ghost', type: 'button', onClick: () => setEditingTask(null) }, t('cancel')),
        h('button', { className: 'lp-btn', type: 'button', onClick: saveTask }, t('save')),
      ),
    ) : null,
    newTask ? h(
      Modal,
      { title: newTask.group ? `${t('studyGroupNewCourse')} · ${newTask.group.title}` : t('studyTaskNew'), onClose: closeNewTask },
      h('form', { id: 'lp-create-study-task', className: 'lp-dialog-stack', onSubmit: createTask },
        dialogField(t('studyTaskTitle'), {
          required: true, autoFocus: true, disabled: creatingTask, value: newTask.title,
          onChange: (event) => updateNewTask({ title: event.target.value }),
        }),
        h('div', { className: 'lp-external-path-field' },
          dialogField(t('studyNewTaskFolder'), {
            value: newTask.workspacePath, placeholder: t(newTask.group ? 'studyGroupNewFolderHint' : 'studyNewTaskFolderHint'), disabled: creatingTask || choosingFolder,
            onChange: (event) => updateNewTask({ workspacePath: event.target.value }),
          }),
          h('button', { className: 'lp-btn-ghost', type: 'button', onClick: chooseTaskFolder,
            disabled: creatingTask || choosingFolder }, t('studyExternalChoose'))),
        newTask.group ? h('p', { className: 'lp-meta' }, t('studyGroupNewCourseHint')) : null,
        h('div', { className: 'lp-dialog-grid' },
          dialogSelect(t('studyTaskTemplate'), {
            value: newTask.template, disabled: creatingTask, options: TEMPLATE_OPTIONS,
            onChange: (template) => updateNewTask({ template }),
          }),
          gradingFields(t, newTask.grading, grading => updateNewTask({ grading }), true, creatingTask, data.gradingDefault)),
        gradingRules(t, newTask.grading, grading => updateNewTask({ grading }), creatingTask, data.gradingDefault),
        taskGoals(newTask, updateNewTask, creatingTask),
        h(DialogDisclosure, { title: t('studyTaskLinks') },
          taskSubject(newTask.subjectId, (subjectId) => updateNewTask({ subjectId }), creatingTask),
          h(ShelfPicker, { t, items: props.shelf, selected: newTask.shelfIds, onChange: (shelfIds) => updateNewTask({ shelfIds }) })),
        h(DialogDisclosure, { title: t('studySchedule') },
          h('label', { className: 'lp-tree-row' },
            h('input', { type: 'checkbox', checked: newTask.future, disabled: creatingTask,
              onChange: (event) => updateNewTask({ future: event.target.checked }) }),
            t('studyUpcoming')),
          newTask.future ? dialogField(t('studyStartOptional'), {
            type: 'datetime-local', value: newTask.startAt, disabled: creatingTask,
            onChange: (event) => updateNewTask({ startAt: event.target.value }),
          }) : null),
        createError ? h('p', { className: 'lp-err', role: 'alert' }, createError) : null,
      ),
      h(DialogActions, null,
        h('button', { className: 'lp-btn-ghost', type: 'button', onClick: closeNewTask, disabled: creatingTask || choosingFolder }, t('cancel')),
        h('button', { className: 'lp-btn', type: 'submit', form: 'lp-create-study-task',
          disabled: creatingTask || choosingFolder || !newTask.title.trim() }, t(creatingTask ? 'loading' : 'studyTaskNew')),
      ),
    ) : null,
    subjectEditing ? h(
      Modal,
      { title: t('studySubjectEdit'), onClose: () => setSubjectEditing(null) },
      h('div', { className: 'lp-dialog-grid' },
        dialogField(t('studySubjectTitle'), {
          value: subjectForm.title,
          onChange: (event) => setSubjectForm({ ...subjectForm, title: event.target.value }),
        }),
        dialogField(t('studyExamDate'), {
          value: subjectForm.examDate,
          placeholder: t('studyExamDateHint'),
          onChange: (event) => setSubjectForm({ ...subjectForm, examDate: event.target.value }),
        }),
      ),
      dialogField(t('studyNote'), {
        rows: 2,
        value: subjectForm.note,
        onChange: (event) => setSubjectForm({ ...subjectForm, note: event.target.value }),
      }, 'textarea'),
      h(DialogActions, null,
        h('button', { className: 'lp-btn-ghost', type: 'button', onClick: () => setSubjectEditing(null) }, t('cancel')),
        h('button', {
          className: 'lp-btn',
          type: 'button',
          onClick: () => {
            api('subject.update', {
              id: subjectEditing.id,
              patch: {
                title: subjectForm.title.trim(),
                examDate: subjectForm.examDate.trim(),
                note: subjectForm.note,
              },
            })
              .then(() => {
                setSubjectEditing(null);
                return props.onReload();
              })
              .catch((err) => props.onError(err.message));
          },
        }, t('save')),
      ),
    ) : null,
  );
}

// ---- panels/study-profile.js ----
function StudyAdviceRefresh({ t, advice, disabled }) {
  const { status, refresh } = advice;
  const labels = { pending: 'profileAdviceRefreshing', deepseek: 'profileAdviceRefreshed', local: 'profileAdviceLocal',
    unchanged: 'profileAdviceUnchanged', failed: 'profileAdviceFailed', cancelled: 'profileAdviceCancelled', error: 'profileAdviceError' };
  return h('div', { className: 'lp-study-advice-action' },
    h('button', { className: 'lp-btn-ghost', type: 'button', disabled: disabled || status === 'pending', onClick: refresh },
      t(status === 'pending' ? labels.pending : 'profileAdviceRefresh')),
    status && status !== 'pending' && h('span', { className: 'lp-meta', role: 'status' }, t(labels[status])));
}

function StudyProfilePanel({ t, advice }) {
  const kinds = ['longTerm', 'recent'];
  const label = (kind) => t(kind === 'longTerm' ? 'profileLong' : 'profileRecent');
  const [data, setData] = React.useState(null);
  const [dialog, setDialog] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const changing = React.useRef(false);
  const generation = React.useRef(0);

  const reload = (active = () => true) => {
    if (changing.current) return;
    const version = ++generation.current;
    api('study-profile', undefined, { fresh: true }).then((next) => {
      if (active() && version === generation.current) setData(next);
    }).catch((failure) => { if (active() && version === generation.current) setError(failure.message); });
  };
  useVisibleRefresh(reload, 30000, true, true);

  const run = (method, body, { close = false } = {}) => {
    if (changing.current) return;
    generation.current += 1;
    changing.current = true;
    setBusy(true);
    setError('');
    api('study-profile.' + method, body)
      .then((next) => {
        setData(next);
        if (close) setDialog(null);
      })
      .catch((failure) => setError(failure.message))
      .finally(() => { changing.current = false; setBusy(false); });
  };

  const open = (value) => { setError(''); setDialog(value); };
  const edit = (kind, entry, proposal) => open({ kind, proposal, previousTopic: entry?.topic,
    expectedRevision: data.profiles[kind].revision,
    entry: entry || { topic: '', summary: '', evidence: '', observedOn: dayKey(new Date()), basis: 'self' },
  });
  const remove = (kind, topic) => open({ kind, topic, remove: true, expectedRevision: data.profiles[kind].revision });
  const update = (key) => (event) => setDialog((current) => ({ ...current, entry: { ...current.entry, [key]: event.target.value } }));
  const button = (caption, onClick, className = 'lp-btn-ghost', disabled = busy) =>
    h('button', { type: 'button', className, disabled, onClick }, t(caption));
  const field = (caption, key, attributes, tag) => dialogField(t(caption), {
    value: dialog.entry[key], onChange: update(key), disabled: busy, ...attributes,
  }, tag);
  const origin = (source) => [t({ user: 'profileSourceUser', dsh: 'profileSourceDsh', chatgpt: 'profileSourceChatGPT', external: 'profileSourceExternal' }[source.kind]), source.title]
    .filter(Boolean).join(' · ');
  const timestamp = (date) => toLocalInput(date).replace('T', ' ');
  const feedback = (message, isError) => message ? h('div', { className: isError ? 'lp-err' : 'lp-meta', role: isError ? 'alert' : 'status' }, message) : null;
  const toggle = (caption, permission, action, disabled = false) => h('label', { className: 'lp-profile-check' },
    h('input', { type: 'checkbox', checked: Boolean(permission), disabled: busy || disabled, onChange: (event) => action(event.target.checked) }), caption);

  if (!data) return feedback(error, true);
  const pending = data.pending || [];
  const comparison = dialog?.proposal && data.profiles[dialog.kind].entries.find(({ topic }) =>
    topic.normalize('NFKC').toLowerCase() === dialog.previousTopic.normalize('NFKC').toLowerCase());
  const stale = dialog && dialog.expectedRevision !== data.profiles[dialog.kind].revision;
  const closeDialog = () => { if (!busy) setDialog(null); };
  const saveDialog = () => {
    const { kind, expectedRevision, entry, topic, previousTopic, proposal } = dialog;
    if (dialog.remove) run('remove', { kind, expectedRevision, topic, confirm: true }, { close: true });
    else if (proposal) run('review', { id: proposal.id, action: 'accept', entry, expectedRevision }, { close: true });
    else run('edit', { kind, expectedRevision, previousTopic, ...entry }, { close: true });
  };

  return h('div', { className: 'lp-profile-panel' },
    h('h2', { className: 'lp-section' }, t('profileTitle')),
    !dialog && feedback(error, true),
    h('div', { className: 'lp-profile-grid' }, kinds.map((kind) => {
      const { entries } = data.profiles[kind];
      return h('section', { key: kind, className: 'lp-card lp-study-section' },
        h('div', { className: 'lp-profile-heading' },
          h('h3', { className: 'lp-card-title' }, label(kind)),
          button('profileAdd', () => edit(kind)),
          (entries.length > 0 || pending.some((item) => item.kind === kind)) && button('profileClear', () => remove(kind))),
        entries.length === 0 ? h('div', { className: 'lp-empty' }, t('profileEmpty')) : entries.map((entry) =>
          h('article', { key: entry.topic, className: 'lp-profile-entry' },
            h('div', { className: 'lp-profile-heading' }, h('strong', null, entry.topic),
              entry.needsConfirmation && h('span', { className: 'lp-badge' }, t('profileUnconfirmed')),
              button('edit', () => edit(kind, entry)), button('delete', () => remove(kind, entry.topic))),
            h('p', { className: 'lp-profile-text' }, entry.summary),
            h('div', { className: 'lp-meta' }, [origin(entry.source), t(entry.basis === 'self' ? 'profileSelf' : 'profileObserved'),
              `${t('profileObservationDate')} ${entry.observedOn}`, `${t('profileUpdated')} ${timestamp(entry.updatedAt)}`].join(' · ')),
            entry.evidence ? h('p', { className: 'lp-meta lp-profile-text' }, `${t('profileEvidence')} · ${entry.evidence}`) : null)));
    })),
    pending.length > 0 && h('section', { className: 'lp-card lp-study-section' },
      h('h3', { className: 'lp-card-title' }, `${t('profilePending')} · ${pending.length}`),
      pending.map((proposal) => h('article', { key: proposal.id, className: 'lp-profile-entry' },
        h('div', { className: 'lp-profile-heading' }, h('strong', null, proposal.entry.topic),
          h('span', { className: 'lp-meta' }, `${label(proposal.kind)} · ${origin(proposal.source)}`),
          button('profileReview', () => edit(proposal.kind, proposal.entry, proposal))),
        h('p', { className: 'lp-profile-text' }, proposal.entry.summary)))),
    h(DialogDisclosure, { title: t('profileAccess') },
      h('p', { className: 'lp-meta lp-profile-text' }, t('profileAccessHint')),
      h('div', { className: 'lp-profile-grid' }, kinds.map((kind) => h('fieldset', { key: kind, className: 'lp-profile-grants' },
        h('legend', null, label(kind)), Object.entries({ advice: 'profileAdvice', dsh: 'profileDsh', chatgpt: 'profileChatGPT' }).map(([consumer, caption]) => h('div', { key: consumer },
          toggle(t(caption), data.permissions[consumer]?.[kind],
            (enabled) => run('permission', { consumer, kind, enabled }))))))),
      data.workspaces.map((workspace) => h('fieldset', { key: workspace.id, className: 'lp-profile-grants' },
        h('legend', null, workspace.title || t('studyTabExternal')),
        kinds.map((kind) => h('div', { key: kind, className: 'lp-profile-heading' },
          h('span', null, label(kind)), ['read', 'submit'].map((access) => h('span', { key: access },
            toggle(t(access === 'read' ? 'profileRead' : 'profileSubmit'), workspace[access].includes(kind),
              (enabled) => run('external', { id: workspace.id, kind, access, enabled }), workspace.missing && !workspace[access].includes(kind)))))))),
      advice && h(StudyAdviceRefresh, { t, advice, disabled: busy })),
    dialog && h(Modal, { title: `${t(dialog.remove ? 'profileClear' : dialog.proposal ? 'profileReview' : 'edit')} · ${label(dialog.kind)}`,
      onClose: closeDialog },
      feedback(error, true),
      stale && h('p', { className: 'lp-err', role: 'alert' }, t('profileStale')),
      dialog.remove ? h('p', null, dialog.topic ? t('profileDeleteConfirm').replace('{name}', dialog.topic) : t('profileClearConfirm')) : [
        dialog.proposal && h('div', { key: 'comparison', className: 'lp-card lp-study-section' },
          h('strong', null, t('profileExisting')),
          h('p', { className: 'lp-profile-text' }, comparison?.summary || t('profileEmpty')),
          h('p', { className: 'lp-meta lp-profile-text' }, t('profileProposed') + ' · ' + dialog.proposal.entry.summary)),
        h('div', { key: 'fields', className: 'lp-profile-fields' },
          field('profileTopic', 'topic', { maxLength: 64 }),
          field('profileText', 'summary', { rows: 4, maxLength: 500 }, 'textarea'),
          field('profileEvidence', 'evidence', { rows: 2, maxLength: 500 }, 'textarea'),
          field('profileObservationDate', 'observedOn', { type: 'date', max: dayKey(new Date()) }),
          dialogSelect(t('profileBasis'), { value: dialog.entry.basis, onChange: (basis) => update('basis')({ target: { value: basis } }),
            disabled: busy, options: [{ value: 'self', label: t('profileSelf') }, { value: 'observed', label: t('profileObserved') }] }),
          toggle(t('profileUnconfirmed'), dialog.entry.needsConfirmation,
            (value) => update('needsConfirmation')({ target: { value } }))),
      ],
      h(DialogActions, null,
        dialog.proposal && button('profileReject', () => run('review', { id: dialog.proposal.id, action: 'reject' }, { close: true })),
        button('cancel', closeDialog),
        button(dialog.proposal ? 'profileAccept' : dialog.remove ? 'delete' : 'save', saveDialog, 'lp-btn',
          busy || stale || (!dialog.remove && (!dialog.entry.topic.trim() || !dialog.entry.summary.trim() || !dialog.entry.observedOn))))));
}

// ---- panels/study-shelf.js ----
function ShelfTab(props) {
  const t = props.t;
  const [kind, setKind] = React.useState('auto');
  const [path, setPath] = React.useState('');
  const [tags, setTags] = React.useState('');
  const [editing, setEditing] = React.useState(null);
  const [form, setForm] = React.useState({ title: '', path: '', tags: '', note: '' });
  const openEditor = (item) => {
    setEditing(item);
    setForm({
      title: item.title,
      path: item.path,
      tags: (item.tags || []).join(', '),
      note: item.note || '',
    });
  };
  const saveEditor = () => {
    if (!editing) return;
    api('shelf.update', {
      id: editing.id,
      patch: {
        title: form.title.trim(),
        path: form.path.trim(),
        tags: form.tags.split(',').map((entry) => entry.trim()).filter(Boolean),
        note: form.note,
      },
    })
      .then(() => {
        setEditing(null);
        return props.onReload();
      })
      .catch((err) => props.onError(err.message));
  };
  const unlockEditor = () => {
    if (!editing) return;
    api('shelf.update', { id: editing.id, patch: { manual: false } })
      .then(() => {
        setEditing(null);
        return props.onReload();
      })
      .catch((err) => props.onError(err.message));
  };
  const items = props.items || [];
  const add = (event) => {
    event.preventDefault();
    if (!path.trim()) return;
    api('shelf.add', {
      kind,
      path: path.trim(),
      tags: tags.split(',').map((entry) => entry.trim()).filter(Boolean),
    })
      .then(() => {
        setPath('');
        setTags('');
        return props.onReload();
      })
      .catch((err) => props.onError(err.message));
  };
  return h(
    'div',
    { className: 'lp-body' },
    h(
      'form',
      { className: 'lp-toolbar', onSubmit: add },
      h(Dropdown, {
        value: kind,
        onChange: setKind,
        options: [
          { value: 'auto', label: t('shelfAuto') },
          { value: 'dir', label: t('shelfDir') },
          { value: 'file', label: t('shelfFile') },
          { value: 'url', label: t('shelfUrl') },
        ],
      }),
      h('input', {
        className: 'lp-input',
        style: { background: controlSurface(0.45), backdropFilter: 'blur(6px)' },
        value: path,
        placeholder: t('shelfPathHint'),
        onChange: (event) => setPath(event.target.value),
      }),
      h('input', {
        className: 'lp-input',
        value: tags,
        placeholder: t('shelfTagsHint'),
        style: { maxWidth: 160 },
        onChange: (event) => setTags(event.target.value),
      }),
      h('button', { className: 'lp-btn', type: 'submit' }, t('addButton')),
    ),
    items.length === 0
      ? h('div', { className: 'lp-empty' }, t('shelfEmpty'))
      : h(
          'div',
          { className: 'lp-study-grid' },
          items.map((item) =>
            h(
              'div',
              {
                key: item.id,
                className: 'lp-card',
                style: { cursor: 'pointer' },
                title: t('shelfEditHint'),
                onDoubleClick: () => openEditor(item),
              },
              h(
                'div',
                { className: 'lp-card-meta' },
                h('span', { className: 'lp-badge' }, item.kind),
                item.kind === 'url' && !item.fetchedAt
                  ? h('span', { className: 'lp-badge' }, t('shelfNotFetched'))
                  : null,
                item.manual ? h('span', { className: 'lp-badge', title: t('shelfLocked') }, '🔒') : null,
                (item.listing || []).length > 0
                  ? h('span', { className: 'lp-meta' }, `${(item.listing || []).length} ${t('shelfFiles')}`)
                  : null,
                item.truncated
                  ? h('span', { className: 'lp-badge', title: t('shelfTruncatedHint') }, t('shelfTruncated'))
                  : null,
              ),
              h('div', { className: 'lp-card-title', title: item.path }, item.title),
              h(TagChips, { tags: item.tags }),
              h(
                'div',
                { style: { display: 'flex', justifyContent: 'flex-end', gap: 6, width: '100%' } },
                h(
                  'button',
                  {
                    className: 'lp-btn-ghost',
                    onClick: (event) => {
                      event.stopPropagation();
                      props.onOpen(item);
                    },
                  },
                  t('shelfOpen'),
                ),
                h(
                  'button',
                  {
                    className: 'lp-btn-ghost',
                    onClick: async (event) => {
                      event.stopPropagation();
                      if (!await confirmPlanner(t('shelfDeleteAsk'), t)) return;
                      api('shelf.delete', { id: item.id })
                        .then(props.onReload)
                        .catch((err) => props.onError(err.message));
                    },
                  },
                  t('delete'),
                ),
              ),
            ),
          ),
        ),
    editing
      ? h(
          Modal,
          { title: t('shelfEdit'), onClose: () => setEditing(null) },
            dialogField(t('shelfName'), {
              value: form.title,
              onChange: (event) => setForm({ ...form, title: event.target.value }),
            }),
            dialogField(t('shelfPath'), {
              value: form.path,
              onChange: (event) => setForm({ ...form, path: event.target.value }),
            }),
            h(DialogDisclosure, {
              title: t('shelfExtraDetails'),
              hint: form.tags || form.note ? t('dialogHasDetails') : undefined,
            },
              dialogField(t('shelfTags'), {
                value: form.tags,
                onChange: (event) => setForm({ ...form, tags: event.target.value }),
              }),
              dialogField(t('shelfNote'), {
                rows: 2,
                value: form.note,
                onChange: (event) => setForm({ ...form, note: event.target.value }),
              }, 'textarea'),
            ),
            h('div', { className: 'lp-meta' }, editing.manual ? t('shelfLocked') : t('shelfAutoHint')),
            h(
              DialogActions,
              null,
              editing.manual
                ? h('button', { className: 'lp-btn-ghost lp-dialog-side-action', onClick: unlockEditor }, t('shelfUnlock'))
                : null,
              h('button', { className: 'lp-btn-ghost', onClick: () => setEditing(null) }, t('cancel')),
              h('button', { className: 'lp-btn', onClick: saveEditor }, t('save')),
            ),
        )
      : null,
  );
}

// ---- panels/study.js ----
function StudyPanel(props) {
  const t = props.t;
  const [tab, setTab] = React.useState('today');
  const [pageRef, scheme] = usePageScheme();
  const [settings, setSettings] = React.useState(null);
  const [data, setData] = React.useState(null);
  const [shelf, setShelf] = React.useState([]);
  const [mistakes, setMistakes] = React.useState([]);
  const [habits, setHabits] = React.useState(null);
  const [tip, setTip] = React.useState(null);
  const [adviceStatus, setAdviceStatus] = React.useState('');
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState({ learning: true, shelf: true, mistakes: true, habits: true });
  const reads = React.useRef({});
  const adviceRequest = React.useRef(null);
  const markLoaded = (key) => setLoading((state) => (state[key] ? { ...state, [key]: false } : state));
  const load = (key, setValue) => (active = () => true, fresh = false) => {
    const generation = (reads.current[key] || 0) + 1;
    reads.current[key] = generation;
    const current = () => active() && generation === reads.current[key];
    return api(key, undefined, { fresh })
      .then((next) => { if (current()) setValue(next); })
      .catch((err) => { if (current()) setError(err.message); })
      .finally(() => { if (current()) markLoaded(key); });
  };
  const loadLearning = load('learning', setData);
  const loadShelf = load('shelf', setShelf);
  const loadMistakes = load('mistakes', setMistakes);
  const loadHabits = load('habits', setHabits);
  const reloadLearning = () => loadLearning(undefined, true);
  const readAdvice = (active = () => true) => {
    if (adviceRequest.current) return adviceRequest.current;
    const generation = (reads.current.tip || 0) + 1;
    reads.current.tip = generation;
    return api('tip', undefined, { fresh: true }).then((next) => {
      if (active() && reads.current.tip === generation) setTip(next);
    }).catch((err) => {
      if (active() && reads.current.tip === generation) setError(err.message);
    });
  };
  const refreshAdvice = () => {
    if (adviceRequest.current) return adviceRequest.current;
    reads.current.tip = (reads.current.tip || 0) + 1;
    setAdviceStatus('pending');
    adviceRequest.current = api('study-profile.refresh-advice', {}, { timeout: 65000 })
      .then((next) => {
        setTip(next);
        setAdviceStatus(next.refreshStatus || 'cancelled');
      })
      .catch(() => { setAdviceStatus('error'); })
      .finally(() => { adviceRequest.current = null; });
    return adviceRequest.current;
  };
  const advice = { tip, status: adviceStatus, refresh: refreshAdvice };
  useVisibleRefresh(loadLearning, 30000, tab === 'today' || tab === 'plan', true);
  useVisibleRefresh(loadShelf, 30000, tab === 'shelf' || tab === 'plan', true);
  useVisibleRefresh(loadMistakes, 30000, tab === 'mistakes', true);
  useVisibleRefresh(loadHabits, 60000, tab === 'habits', true);
  useVisibleRefresh(readAdvice, 30000, tab === 'today', true);
  const openShelf = (item) =>
    api('shelf.open', { id: item.id })
      .then((result) => {
        if (result && result.opened === false) {
          setError(
            result.reason === 'missing'
              ? `${t('shelfMissing')}：${result.path}`
              : `${t('shelfOpenFailed')}：${result.path}`,
          );
          return;
        }
        setError('');
      })
      .catch((err) => setError(err.message));
  const tabs = [
    { key: 'today', label: t('studyTabToday') },
    { key: 'plan', label: t('studyTabPlan') },
    { key: 'shelf', label: t('studyTabShelf') },
    { key: 'mistakes', label: t('studyTabMistakes') },
    { key: 'habits', label: t('studyTabHabit') },
    { key: 'external', label: t('studyTabExternal') },
  ];
  return h(
    'div',
    {
      className: 'lp-page lp-study',
      ref: pageRef,
      'data-scheme': scheme,
      style: {
        colorScheme: scheme || 'light dark',
        '--lp-tone-low': PRIORITY_TONES[0].color,
        '--lp-tone-medium': PRIORITY_TONES[1].color,
        '--lp-tone-high': PRIORITY_TONES[2].color,
        '--lp-tone-highest': PRIORITY_TONES[3].color,
      },
    },
    h(
      'div',
      { className: 'lp-head' },
      h(
        'div',
        { className: 'lp-tabs' },
        tabs.map((item) =>
          h(
            'button',
            {
              key: item.key,
              className: 'lp-tab',
              'data-active': String(tab === item.key),
              onClick: () => { setError(''); setTab(item.key); },
            },
            item.label,
          ),
        ),
      ),
      h('button', { className: 'lp-btn-ghost', type: 'button',
        onClick: () => api('settings').then(setSettings).catch((err) => setError(err.message)) }, t('settings')),
    ),
    error
      ? h('div', { className: 'lp-err', style: { padding: '8px 14px', margin: 0 } }, error)
      : null,
    tab === 'today' && loading.learning && !data
      ? h('div', { className: 'lp-empty' }, t('loading'))
      : tab === 'today'
        ? h(StudyOverview, { t, data, advice, onReload: () => { reloadLearning(); return readAdvice(); }, onOpenPlan: () => setTab('plan') })
        : null,
    tab === 'plan' ? h(StudyPlanTab, { t, data, shelf, onReload: reloadLearning, onError: setError }) : null,
    tab === 'shelf'
      ? loading.shelf && shelf.length === 0
        ? h('div', { className: 'lp-empty' }, t('loading'))
        : h(ShelfTab, { t, items: shelf, onReload: () => loadShelf(undefined, true), onOpen: openShelf, onError: setError })
      : null,
    tab === 'mistakes'
      ? loading.mistakes && mistakes.length === 0
        ? h('div', { className: 'lp-empty' }, t('loading'))
        : h(MistakeTab, { t, items: mistakes, onReload: () => loadMistakes(undefined, true), onError: setError })
      : null,
    tab === 'habits'
      ? loading.habits && !habits
        ? h('div', { className: 'lp-empty' }, t('loading'))
        : h(StudyHabitTab, { t, data: habits, advice })
      : null,
    tab === 'external' ? h(ExternalStudyTab, { t, onReload: reloadLearning }) : null,
    settings ? h(SettingsModal, { t, settings, initialPage: 'appearance',
      onClose: () => setSettings(null), onSaved: () => { setSettings(null); reloadLearning(); } }) : null,
  );
}

// ---- app.js ----
return {
  inject: ['slots', 'locale'],
  __internals: { dayKey, groupByDay, monthMatrix, weekMatrix, topTask, openEntries, lunarDateLabel },
  apply(ctx) {
    let t = (key) => DICTS.zh[key] || key;
    try {
      ctx.locale.register(NS, 'zh', DICTS.zh);
      ctx.locale.register(NS, 'en', DICTS.en);
      t = ctx.locale.bind(NS);
    } catch (error) {
      console.error('[life-planner] locale registration failed, falling back to Chinese labels', error);
    }

    const seat = (label, register) => {
      try {
        register();
      } catch (error) {
        console.error(`[life-planner] could not register ${label}`, error);
      }
    };

    // Apply the saved skin and the full appearance model before the first panel.
    seat('skin', () => applySkin(currentSkin()));
    seat('appearance', initializePlannerAppearance);
    if (typeof document !== 'undefined' && typeof ctx.effect === 'function') ctx.effect(watchSharedAppearance);

    const reminderTicker = typeof document !== 'undefined' ? startBackgroundReminders(t) : null;
    if (reminderTicker && typeof ctx.effect === 'function') {
      ctx.effect(() => () => clearInterval(reminderTicker));
    }

    seat('sidebar.panellist', () =>
      ctx.slots.inject('sidebar.panellist', () =>
        ctx.slots.register(
          { name: 'sidebar.panellist', id: 'life-planner', order: 20, label: () => t('navLabel') },
          (props) => h(SidebarIcon, { ...props, variant: 'planning' }),
        ),
      ),
    );

    seat('main', () =>
      ctx.slots.inject('main', () =>
        ctx.slots.register({ name: 'main', key: 'life-planner' }, () => h(Panel, { t })),
      ),
    );

    seat('main:study', () =>
      ctx.slots.inject('main', () =>
        ctx.slots.register({ name: 'main', key: 'life-planner-study' }, () =>
          h(StudyPanel, { t }),
        ),
      ),
    );

    seat('sidebar.panellist:study', () =>
      ctx.slots.inject('sidebar.panellist', () =>
        ctx.slots.register(
          { name: 'sidebar.panellist', id: 'life-planner-study', order: 21, label: () => t('studyNav') },
          (props) => h(SidebarIcon, { ...props, variant: 'study' }),
        ),
      ),
    );

    seat('conversation.session.header.utilities', () =>
      ctx.slots.inject('conversation.session.header.utilities', () =>
        ctx.slots.register(
          { name: 'conversation.session.header.utilities', id: 'life-planner-switch', order: -20 },
          (props) => h(SessionSwitch, { t, sessionId: props.sessionId }),
        ),
      ),
    );
  },
};

  },
});
