function SessionSwitch(props) {
  const t = props.t;
  const sessionId = props.sessionId;
  const [enabled, setEnabled] = React.useState(false);
  const [trackedSession, setTrackedSession] = React.useState('');
  const button = React.useRef(null);

  React.useEffect(() => {
    if (!sessionId) return undefined;
    let alive = true;
    let timer;
    let remaining = 12;
    const recheck = () => { if (alive && remaining-- > 0) timer = setTimeout(read, 3000); };
    const read = () => api('session?sessionId=' + encodeURIComponent(sessionId), undefined, { timeout: 5000, retries: 0 })
      .then((data) => {
        if (alive) {
          setEnabled(Boolean(data.enabled));
          setTrackedSession(data.studyTracking ? sessionId : '');
          if (data.studyTrackingPending) recheck();
        }
      })
      .catch(recheck);
    read();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [sessionId]);

  React.useEffect(() => {
    if (!sessionId || trackedSession !== sessionId) return undefined;
    return watchStudyActivity(sessionId, () => button.current);
  }, [sessionId, trackedSession]);

  const flip = () => {
    const next = !enabled;
    setEnabled(next);
    api('session.toggle', { sessionId, enabled: next }).catch(() => setEnabled(!next));
  };

  return h(
    'button',
    {
      className: 'lp-switch',
      ref: button,
      type: 'button',
      role: 'switch',
      'aria-checked': String(enabled),
      'data-on': String(enabled),
      title: enabled ? t('switchTipOn') : t('switchTipOff'),
      onClick: flip,
    },
    h('span', { className: 'lp-switch-label' }, t('switchLabel')),
    h('span', { className: 'lp-switch-track' }, h('span', { className: 'lp-switch-knob' })),
    h('span', { className: 'lp-switch-state' }, enabled ? t('stateOn') : t('stateOff')),
  );
}
