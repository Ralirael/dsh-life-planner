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
