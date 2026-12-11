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
      grading: 'neutral', dailyNew: 5, dailyReview: 10, subjectId: '', shelfIds: [], future: false, startAt: '',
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
        dialogSelect(t('studyGrading'), {
          value: taskForm.grading,
          onChange: (grading) => setTaskForm({ ...taskForm, grading }),
          options: ['strict', 'neutral', 'lenient'].map((value) => ({ value, label: t('studyGrading_' + value) })),
        }),
      ),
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
          dialogSelect(t('studyGrading'), {
            value: newTask.grading, disabled: creatingTask,
            options: ['strict', 'neutral', 'lenient'].map((value) => ({ value, label: t('studyGrading_' + value) })),
            onChange: (grading) => updateNewTask({ grading }),
          })),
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
