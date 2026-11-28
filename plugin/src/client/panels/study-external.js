function ExternalStudyTab({ t, onReload }) {
  const [folders, setFolders] = React.useState(null);
  const [tasks, setTasks] = React.useState([]);
  const [form, setForm] = React.useState(null);
  const [preview, setPreview] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const longRequest = { timeout: 130000, retries: 0 };
  const fail = (reason) => setError(reason.message);
  const load = () => api('external-studies').then(setFolders).catch(fail);
  React.useEffect(() => {
    load();
    api('study-tasks').then(setTasks).catch(fail);
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, []);
  const perform = (work) => {
    if (busy) return;
    setBusy(true);
    setError('');
    work().catch(fail).finally(() => setBusy(false));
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
    load();
    onReload();
    return api('study-tasks', undefined, { fresh: true }).then(setTasks);
  };
  const attach = (details) =>
    api('external-study.attach', { ...form, revision: details.revision, append: details.needsApproval }, longRequest).then(afterChange);
  const submit = () => perform(async () => {
    if (form.folder) {
      await api('external-study.relocate', { id: form.folder.id, path: form.path });
      return afterChange();
    }
    if (preview) return attach(preview);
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
  const displayUpdatedAt = (value) => value ? new Date(value).toLocaleString() : t('studyExternalWaiting');
  const errorMessage = error ? h('p', { className: 'lp-err', role: 'alert' }, error) : null;
  return h('div', { className: 'lp-body lp-external-workspaces' },
    h('div', { className: 'lp-group' },
      h('div', { className: 'lp-group-head lp-external-head' },
        h('strong', null, t('studyTabExternal')),
        h('div', { className: 'lp-external-actions' },
          h('button', { className: 'lp-btn-ghost', type: 'button', disabled: busy,
            onClick: () => perform(() => api('external-study.sync', {}).then((next) => { setFolders(next); return onReload(); })),
          }, t('studyExternalSync')),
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
              h('div', { className: 'lp-meta' }, [folder.agent || t('studyExternalAgentPending'),
                folder.missing ? t('studyExternalMissing') : displayUpdatedAt(folder.lastSync)].join(' · ')),
              folder.error && !folder.missing ? h('div', { className: 'lp-err' }, folder.error) : null,
            ),
            h('div', { className: 'lp-external-actions' },
              folder.missing
                ? h('button', { className: 'lp-btn-ghost', type: 'button', disabled: busy,
                  onClick: () => { setError(''); setForm({ folder, path: '' }); },
                }, t('studyExternalRelocate'))
                : h('button', { className: 'lp-btn-ghost', type: 'button', disabled: busy, onClick: () => open(folder) }, t('studyExternalOpen')),
              h('button', { className: 'lp-btn-ghost', type: 'button', disabled: busy,
                onClick: () => {
                  if (window.confirm(t('studyExternalDetachConfirm'))) {
                    perform(() => api('external-study.detach', { id: folder.id }).then(afterChange));
                  }
                },
              }, t('studyExternalDetach')),
            ),
          )),
    ),
    form ? h(Modal, { title: t(form.folder ? 'studyExternalRelocate' : 'studyExternalImport'), onClose: close },
      preview ? h('div', { className: 'lp-field' },
        h('strong', null, preview.taskTitle || preview.root),
        preview.transfer ? h('p', { className: 'lp-meta' }, t('studyExternalCopyNotice')) : null,
        preview.needsApproval ? h('div', null,
          h('p', { className: 'lp-meta' }, t('studyExternalAppendNotice')),
          h('pre', { className: 'lp-external-preview', tabIndex: 0 }, preview.preview),
        ) : null,
      ) : h('div', { className: 'lp-field' },
        h('div', { className: 'lp-external-path-field' },
          dialogField(t('studyExternalPath'), { value: form.path, onChange: (event) => update({ path: event.target.value }), disabled: busy }),
          h('button', { className: 'lp-btn-ghost', type: 'button', onClick: choose, disabled: busy }, t('studyExternalChoose')),
        ),
        form.folder ? null : dialogSelect(t('studyExternalTask'), {
          value: form.taskId,
          onChange: (taskId) => update({ taskId }),
          disabled: busy,
          options: [{ value: '', label: t('studyTaskNew') }, ...tasks.filter((task) => !task.externalWorkspaceId)
            .map((task) => ({ value: task.id, label: task.title }))],
        }),
        form.folder || form.taskId ? null : h('div', { className: 'lp-dialog-grid' },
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
        preview ? h('button', { className: 'lp-btn-ghost', type: 'button', onClick: () => { setPreview(null); setError(''); }, disabled: busy }, t('studyExternalBack')) : null,
        h('button', { className: 'lp-btn', type: 'button', onClick: submit, disabled: busy || !form.path.trim() },
          t(busy ? 'loading' : form.folder ? 'save' : preview ? 'studyExternalConfirm' : 'studyExternalImport')),
      ),
    ) : null,
  );
}
