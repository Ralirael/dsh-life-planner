// Injected by build-client from the same policy table as offline grading.
const gradingPresets = __GRADING_PRESETS__;

function gradingCode(value) {
  return value?.startsWith('custom:') ? value.slice(7) : gradingPresets[value];
}

function gradingFields(t, value, change, inherited = true, disabled = false, globalPolicy = 'neutral') {
  const mode = value?.startsWith('custom:') ? 'custom' : value;
  const rules = gradingCode(value === 'inherit' ? globalPolicy : value);
  const options = [...(inherited ? ['inherit'] : []), 'lenient', 'neutral', 'strict', 'custom'];
  return dialogSelect(t('studyGrading'), {
    value: mode, disabled,
    options: options.map(key => ({ value: key, label: t('studyGrading_' + key) })),
    onChange: key => change(key === 'custom' ? 'custom:' + (rules || gradingPresets.neutral) : key),
  });
}

function gradingRules(t, value, change, disabled = false, globalPolicy = 'neutral') {
  const custom = value?.startsWith('custom:');
  const effective = value === 'inherit' ? globalPolicy : value;
  const rules = gradingCode(effective);
  const hint = value === 'inherit' ? t('studyGrading_inherit') + ' · ' +
    t('studyGrading_' + (effective.startsWith('custom:') ? 'custom' : effective)) : undefined;
  const labels = ['hintOne','hintTwo','hintThree','hintFour','gradePartial'];
  const outcomes = ['+', '0', '-'].map((key, index) => ({ value: key, label: t(['gradeRight','gradeHold','gradeWrong'][index]) }));
  return h('div', { className: 'lp-field' },
    h('div', { className: 'lp-meta' }, t('gradeGoal')),
    rules ? h(DialogDisclosure, { title: t('gradeRules'), hint, open: custom ? true : undefined },
      h('p', { className: 'lp-meta' }, t('gradeExplain')),
      ...labels.map((label, index) => h('div', { key: label, style: {
        display: 'grid', alignItems: 'center', gridTemplateColumns: 'minmax(0,1fr) minmax(130px,.65fr)', gap: 10, padding: '5px 0',
      } }, h('span', null, t(label)), custom ? h(Dropdown, {
        label: t(label), options: outcomes, value: rules[index], disabled,
        onChange: key => change('custom:' + rules.slice(0, index) + key + rules.slice(index + 1)),
      }) : h('span', null, outcomes.find(o => o.value === rules[index])?.label)))) : null);
}
