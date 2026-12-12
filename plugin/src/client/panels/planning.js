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
