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
