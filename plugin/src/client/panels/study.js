function StudyPanel(props) {
  const t = props.t;
  const [tab, setTab] = React.useState('today');
  const [pageRef, scheme] = usePageScheme();
  const [settings, setSettings] = React.useState(null);
  const [data, setData] = React.useState(null);
  const [shelf, setShelf] = React.useState([]);
  const [mistakes, setMistakes] = React.useState([]);
  const [habits, setHabits] = React.useState(null);
  const [tip, setTip] = React.useState(null);
  const [adviceStatus, setAdviceStatus] = React.useState('');
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState({ learning: true, shelf: true, mistakes: true, habits: true });
  const reads = React.useRef({});
  const adviceRequest = React.useRef(null);
  const markLoaded = (key) => setLoading((state) => (state[key] ? { ...state, [key]: false } : state));
  const load = (key, setValue) => (active = () => true, fresh = false) => {
    const generation = (reads.current[key] || 0) + 1;
    reads.current[key] = generation;
    const current = () => active() && generation === reads.current[key];
    return api(key, undefined, { fresh })
      .then((next) => { if (current()) setValue(next); })
      .catch((err) => { if (current()) setError(err.message); })
      .finally(() => { if (current()) markLoaded(key); });
  };
  const loadLearning = load('learning', setData);
  const loadShelf = load('shelf', setShelf);
  const loadMistakes = load('mistakes', setMistakes);
  const loadHabits = load('habits', setHabits);
  const reloadLearning = () => loadLearning(undefined, true);
  const readAdvice = (active = () => true) => {
    if (adviceRequest.current) return adviceRequest.current;
    const generation = (reads.current.tip || 0) + 1;
    reads.current.tip = generation;
    return api('tip', undefined, { fresh: true }).then((next) => {
      if (active() && reads.current.tip === generation) setTip(next);
    }).catch((err) => {
      if (active() && reads.current.tip === generation) setError(err.message);
    });
  };
  const refreshAdvice = () => {
    if (adviceRequest.current) return adviceRequest.current;
    reads.current.tip = (reads.current.tip || 0) + 1;
    setAdviceStatus('pending');
    adviceRequest.current = api('study-profile.refresh-advice', {}, { timeout: 65000 })
      .then((next) => {
        setTip(next);
        setAdviceStatus(next.refreshStatus || 'cancelled');
      })
      .catch(() => { setAdviceStatus('error'); })
      .finally(() => { adviceRequest.current = null; });
    return adviceRequest.current;
  };
  const advice = { tip, status: adviceStatus, refresh: refreshAdvice };
  useVisibleRefresh(loadLearning, 30000, tab === 'today' || tab === 'plan', true);
  useVisibleRefresh(loadShelf, 30000, tab === 'shelf' || tab === 'plan', true);
  useVisibleRefresh(loadMistakes, 30000, tab === 'mistakes', true);
  useVisibleRefresh(loadHabits, 60000, tab === 'habits', true);
  useVisibleRefresh(readAdvice, 30000, tab === 'today', true);
  const openShelf = (item) =>
    api('shelf.open', { id: item.id })
      .then((result) => {
        if (result && result.opened === false) {
          setError(
            result.reason === 'missing'
              ? `${t('shelfMissing')}：${result.path}`
              : `${t('shelfOpenFailed')}：${result.path}`,
          );
          return;
        }
        setError('');
      })
      .catch((err) => setError(err.message));
  const tabs = [
    { key: 'today', label: t('studyTabToday') },
    { key: 'plan', label: t('studyTabPlan') },
    { key: 'shelf', label: t('studyTabShelf') },
    { key: 'mistakes', label: t('studyTabMistakes') },
    { key: 'habits', label: t('studyTabHabit') },
    { key: 'external', label: t('studyTabExternal') },
  ];
  return h(
    'div',
    {
      className: 'lp-page lp-study',
      ref: pageRef,
      'data-scheme': scheme,
      style: {
        colorScheme: scheme || 'light dark',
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
        { className: 'lp-tabs' },
        tabs.map((item) =>
          h(
            'button',
            {
              key: item.key,
              className: 'lp-tab',
              'data-active': String(tab === item.key),
              onClick: () => { setError(''); setTab(item.key); },
            },
            item.label,
          ),
        ),
      ),
      h('button', { className: 'lp-btn-ghost', type: 'button',
        onClick: () => api('settings').then(setSettings).catch((err) => setError(err.message)) }, t('settings')),
    ),
    error
      ? h('div', { className: 'lp-err', style: { padding: '8px 14px', margin: 0 } }, error)
      : null,
    tab === 'today' && loading.learning && !data
      ? h('div', { className: 'lp-empty' }, t('loading'))
      : tab === 'today'
        ? h(StudyOverview, { t, data, advice, onReload: () => { reloadLearning(); return readAdvice(); }, onOpenPlan: () => setTab('plan') })
        : null,
    tab === 'plan' ? h(StudyPlanTab, { t, data, shelf, onReload: reloadLearning, onError: setError }) : null,
    tab === 'shelf'
      ? loading.shelf && shelf.length === 0
        ? h('div', { className: 'lp-empty' }, t('loading'))
        : h(ShelfTab, { t, items: shelf, onReload: () => loadShelf(undefined, true), onOpen: openShelf, onError: setError })
      : null,
    tab === 'mistakes'
      ? loading.mistakes && mistakes.length === 0
        ? h('div', { className: 'lp-empty' }, t('loading'))
        : h(MistakeTab, { t, items: mistakes, onReload: () => loadMistakes(undefined, true), onError: setError })
      : null,
    tab === 'habits'
      ? loading.habits && !habits
        ? h('div', { className: 'lp-empty' }, t('loading'))
        : h(StudyHabitTab, { t, data: habits, advice })
      : null,
    tab === 'external' ? h(ExternalStudyTab, { t, onReload: reloadLearning }) : null,
    settings ? h(SettingsModal, { t, settings, initialPage: 'appearance',
      onClose: () => setSettings(null), onSaved: () => { setSettings(null); reloadLearning(); } }) : null,
  );
}
