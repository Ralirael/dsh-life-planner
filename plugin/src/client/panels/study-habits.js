function StudyHabitTab({ t, data: habits, advice }) {
  const data = habits || {};
  const [week, setWeek] = React.useState(null);
  const [error, setError] = React.useState('');

  useVisibleRefresh((active) => {
    api('study-time').then((next) => {
      if (active()) { setWeek(next); setError(''); }
    }).catch((err) => { if (active()) setError(err.message); });
  }, 30000);

  const days = Array.isArray(data.days) ? data.days : [];
  const sessions = data.sessions || [];
  const weekDays = week?.days || [];
  const weekdays = weekdayLabels(t);
  const today = studyLocalDayKey();
  const daySeconds = (day) => Number(day.seconds ?? day.minutes * 60) || 0;
  const actualSeconds = (day) => Number(day.actualSeconds ?? day.actual * 60) || 0;
  const historyMax = Math.max(1, ...days.map(daySeconds));
  const plannedTotal = weekDays.reduce((sum, day) => sum + (Number(day.planned) || 0), 0);
  const actualTotal = weekDays.reduce((sum, day) => sum + actualSeconds(day), 0);
  const popularHours = (data.hours || []).filter((hour) => hour.seconds > 0)
    .sort((a, b) => b.seconds - a.seconds).slice(0, 3);
  const duration = (seconds) => {
    const whole = Math.max(0, Math.round(seconds) || 0);
    const minutes = Math.floor(whole / 60);
    const rest = whole % 60;
    return minutes ? minutes + t('studyMinuteUnit') + (rest ? ' ' + rest + t('studySecondUnit') : '') : whole + t('studySecondUnit');
  };
  const practiceLine = row => {
    const pct = (n, total) => total ? Math.round(100 * n / total) + '%' : '—';
    return [
      t('gradePractice') + ' ' + row.attempts,
      t('gradeIndependent') + ' ' + pct(row.independentCorrect, row.attempts - row.hinted),
      t('gradeHinted') + ' ' + pct(row.hintedCorrect, row.hinted),
      t('gradeDepend') + ' ' + pct(row.hinted, row.attempts),
      t('gradeRecovered') + ' ' + row.recoveredIndependent,
    ].join(' · ');
  };
  const metrics = [
    [t('habitStreak'), `${data.streak || 0} ${t('habitDays')}`],
    [t('habitAvg'), duration(data.averageSeconds ?? data.averageMinutes * 60)],
    [t('habitRate'), `${data.completionRate || 0}%`],
  ];

  return h('div', { className: 'lp-body lp-study-habits' },
    data.practice?.attempts > 0 ? h('section', { className: 'lp-card lp-study-section' },
      h('h2', { className: 'lp-card-title' }, t('gradeQuality')),
      h('p', null, practiceLine(data.practice)),
      h('div', { className: 'lp-meta' }, t('gradeGoal')),
      h(DialogDisclosure, { title: t('gradeCourses') }, ...(data.practiceByTask || []).map((row, index) =>
        h('div', { key: index }, h('strong', null, row.title), h('div', { className: 'lp-meta' }, practiceLine(row)))))) : null,
    h('section', { className: 'lp-card lp-study-section' },
      h('h2', { className: 'lp-card-title' }, t('habitCompletion')),
      h('dl', { className: 'lp-habit-metrics' }, metrics.map(([label, value]) =>
        h('div', { key: label }, h('dt', { className: 'lp-meta' }, label), h('dd', null, value)))),
      h('div', { className: 'lp-habit-summary lp-meta' },
        h('span', null, `${t('habitStudyDone')} ${data.studyDoneDays || 0}/${data.studyGoalDays || 0}`),
        h('span', null, `${t('habitTaskDone')} ${data.planningCompleted || 0}`),
        h('span', null, `${t('habitOnTime')} ${data.planningOnTime || 0}/${data.planningWithDeadline || 0}`)),
      popularHours.length > 0 && h('div', { className: 'lp-meta lp-habit-note' }, `${t('habitHourly')} · ` + popularHours.map((slot) =>
        `${String(slot.hour).padStart(2, '0')}:00 (${duration(slot.seconds)})`).join(' · '))),
    h('section', { className: 'lp-card lp-study-section lp-habit-timetable', 'aria-busy': !week && !error },
      h('header', { className: 'lp-habit-heading' },
        h('h2', { className: 'lp-card-title' }, t('timePlanTitle')),
        week && h('div', { className: 'lp-habit-summary lp-meta' },
          h('span', null, `${t('timePlanTotal')} ${plannedTotal}${t('studyMinuteUnit')}`),
          h('span', null, `${t('timePlanActual')} ${duration(actualTotal)}`))),
      error && h('div', { className: 'lp-err', role: 'alert' }, error),
      week ? h('div', { className: 'lp-week lp-habit-week' }, weekDays.map((day, index) =>
        h('div', { key: day.day, className: 'lp-week-day', 'aria-current': day.day === today ? 'date' : undefined,
          'data-planned': String(day.planned !== null) },
          h('div', { className: 'lp-timetable-day' }, h('span', null, weekdays[index]),
            h('time', { className: 'lp-meta', dateTime: day.day }, day.day.slice(5))),
          h('div', { className: 'lp-week-value' }, day.planned === null ? '—' : `${day.planned}${t('studyMinuteUnit')}`),
          h('div', { className: 'lp-meta' }, `${t('timePlanActual')} ${duration(actualSeconds(day))}`)))) :
        !error && h('div', { className: 'lp-meta', role: 'status' }, t('timePlanLoading')),
      h('p', { className: 'lp-meta lp-habit-note' }, t('timePlanAgentHint'))),
    h(StudyProfilePanel, { t, advice }),
    h('div', { className: 'lp-habit-history' },
      h('section', { className: 'lp-card lp-study-section' },
        h('h2', { className: 'lp-card-title' }, t('habitSessions')),
        h('p', { className: 'lp-meta lp-habit-note' }, t('habitTimingScope')),
        sessions.length ? h('ul', { className: 'lp-habit-list' }, sessions.map((session, index) =>
          h('li', { key: session.id, className: 'lp-habit-row' },
            h('span', { className: 'lp-habit-session' }, session.title || `${t('studyNav')} ${index + 1}`),
            h('span', { className: 'lp-habit-duration' }, duration(session.seconds))))) :
          h('p', { className: 'lp-empty' }, t('habitNoTime'))),
      h('section', { className: 'lp-card lp-study-section' },
        h('h2', { className: 'lp-card-title' }, t('habitRecent')),
        days.length ? h('ul', { className: 'lp-habit-list' }, days.map((day) =>
          h('li', { key: day.day, className: 'lp-habit-row' },
            h('time', { className: 'lp-meta', dateTime: day.day }, day.day.slice(5)),
            h('span', { className: 'lp-habit-track', 'aria-hidden': 'true' },
              daySeconds(day) > 0 && h('span', { className: 'lp-bar', style: { width: `${Math.round(daySeconds(day) / historyMax * 100)}%` } })),
            h('span', { className: 'lp-habit-duration' }, duration(daySeconds(day))),
            day.segments > 1 && h('span', { className: 'lp-meta' }, t('habitSegments').replace('{n}', String(day.segments)))))) :
          h('p', { className: 'lp-empty' }, t('habitNoRecords')))),
  );
}
