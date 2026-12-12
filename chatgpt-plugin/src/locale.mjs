const labels = {
  zh: {
    generalHint: '对话可使用的规划和学习工具在「规划 → 对话权限」中逐个开启。',
    settingsStudyAdviceHint: '每天凌晨 4 点更新本机建议。可在已授权的 ChatGPT 会话中生成 AI 建议。与 DSH 共用时，DSH 也能自动生成 DeepSeek 建议。',
    notifyDenied: '请在系统通知设置中允许 ChatGPT 发送通知。',
    habitNoTime: '在学习面板保持前台互动即可记录时长。也可以由获授权的会话核对并修正时段。',
    profileAdviceLocal: '本地建议已更新。需要 AI 建议时，可在已授权的 ChatGPT 会话中生成。',
    profileAdviceUnchanged: '已保留已有的 AI 建议。你可以在已授权的 ChatGPT 会话中生成新建议。',
    profileAdviceFailed: '未能生成新建议，仍可查看当前建议。',
    studyCreateNeedsRestart: '本机仍在运行旧版 Life Planner。请重新打开 ChatGPT 插件后再试。',
    notifyWindowsSent: '已通过 ChatGPT 向 Windows 提交通知。未看到横幅时，可查看通知中心。',
    notifyWindowsDisabled: 'Windows 已关闭 ChatGPT 或全局通知，请检查系统通知设置。',
    notifyWindowsUnregistered: 'Windows 未找到已登记的 ChatGPT 桌面应用，请检查开始菜单。',
    notifyWindowsUnavailable: 'Windows 未能接收 ChatGPT 的测试通知，请检查系统通知是否可用。',
  },
  en: {
    generalHint: 'Use Planning → Conversation permissions to enable planning and study tools for individual conversations.',
    settingsStudyAdviceHint: 'Local advice updates at 4 am. An authorized ChatGPT conversation can generate AI advice. When sharing with DSH, DSH can also generate automatic DeepSeek advice.',
    notifyDenied: 'Allow ChatGPT notifications in system settings.',
    habitNoTime: 'Interact with the study panel in the foreground to record time. Authorized conversations can review and correct intervals.',
    profileAdviceLocal: 'Local advice updated. Generate AI advice from an authorized ChatGPT conversation when needed.',
    profileAdviceUnchanged: 'The existing AI advice is still available. You can generate new advice from an authorized ChatGPT conversation.',
    profileAdviceFailed: 'New advice could not be generated. The current advice is still available.',
    studyCreateNeedsRestart: 'An earlier version of Life Planner is still running. Reopen the ChatGPT plugin and try again.',
    notifyWindowsSent: 'Sent to Windows as ChatGPT. If no banner appears, check Notification Center.',
    notifyWindowsDisabled: 'Windows has disabled notifications for ChatGPT or for all apps. Check Windows notification settings.',
    notifyWindowsUnregistered: 'Windows could not find the registered ChatGPT desktop app. Check the Start menu.',
    notifyWindowsUnavailable: 'Windows could not accept the ChatGPT test notification. Check whether system notifications are available.',
  },
}

export function desktopLabels(localize, language) {
  const locale = language.startsWith('en') ? 'en' : 'zh'
  const shared = localize(locale)
  return (key) => labels[locale][key] ?? shared(key)
}
