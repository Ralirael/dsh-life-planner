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
  return h(Modal, { title: t('studyExternalSamples'), titleMeta: 'v__PLUGIN_VERSION__', wide: true, onClose },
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
