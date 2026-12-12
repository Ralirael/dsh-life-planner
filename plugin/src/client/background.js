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
