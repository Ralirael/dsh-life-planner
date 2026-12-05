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
