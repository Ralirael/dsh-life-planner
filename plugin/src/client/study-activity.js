const STUDY_ACTIVITY_SAMPLE = 15000;
const STUDY_ACTIVITY_IDLE = 300000;
const STUDY_ACTIVITY_MAX_SPAN = 45000;
const studyActivityReports = new Map();
let lastStudyView;

function createStudyClock({ now, visible, report, lastActivity = now() }) {
  let start = null;
  const sample = (stop = false) => {
    const at = now();
    const idleAt = lastActivity + STUDY_ACTIVITY_IDLE;
    if (start !== null && at - start <= STUDY_ACTIVITY_MAX_SPAN) {
      const end = Math.min(at, idleAt);
      if (end > start) report(start, end);
    }
    start = !stop && visible() && at < idleAt ? at : null;
  };
  return {
    sample,
    activity() {
      const at = now();
      const resume = start === null || at >= lastActivity + STUDY_ACTIVITY_IDLE || at - start > STUDY_ACTIVITY_MAX_SPAN;
      if (resume) sample(true);
      lastActivity = at;
      if (resume) sample();
    },
    stop() { sample(true); return lastActivity; },
  };
}

async function sendStudyActivity(sessionId, state) {
  if (state.sending || state.retry) return;
  state.spans = state.spans.filter((span) => span.from >= Date.now() - STUDY_ACTIVITY_IDLE);
  if (state.spans.length === 0) { studyActivityReports.delete(sessionId); return; }
  state.sending = true;
  const spans = state.spans.slice(0, 32);
  try {
    const response = await fetch(new URL('life-planner/api/habit.beat', document.baseURI), {
      method: 'POST', keepalive: true, signal: AbortSignal.timeout(10000),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId, spans }),
    });
    if (response.ok || [400, 403].includes(response.status)) state.spans.splice(0, spans.length);
    else throw new Error('Study activity report could not be sent');
  } catch {
    state.retry = setTimeout(() => {
      state.retry = null;
      sendStudyActivity(sessionId, state);
    }, 5000);
  } finally {
    state.sending = false;
  }
  if (!state.retry) sendStudyActivity(sessionId, state);
}

function queueStudyActivity(sessionId, from, to) {
  const state = studyActivityReports.get(sessionId) || { spans: [], sending: false, retry: null };
  state.spans.push({ from, to });
  studyActivityReports.set(sessionId, state);
  sendStudyActivity(sessionId, state);
}

function watchStudyActivity(sessionId, element, reportSpan = (from, to) => queueStudyActivity(sessionId, from, to)) {
  const now = Date.now();
  const clock = createStudyClock({
    now: Date.now,
    lastActivity: lastStudyView?.sessionId === sessionId && now - lastStudyView.at < 1000 ? lastStudyView.activity : now,
    visible: () => {
      if (document.visibilityState !== 'visible' || !document.hasFocus()) return false;
      const view = element();
      return Boolean(view?.checkVisibility?.({ visibilityProperty: true }) ?? view?.getClientRects().length);
    },
    report: reportSpan,
  });
  const activity = () => clock.activity();
  const stop = () => clock.stop();
  const onVisibility = () => document.visibilityState === 'visible' ? activity() : stop();
  const events = ['pointerdown', 'keydown', 'wheel', 'input'];
  for (const event of events) document.addEventListener(event, activity, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('focus', activity);
  window.addEventListener('blur', stop);
  window.addEventListener('pagehide', stop);
  const timer = setInterval(() => clock.sample(), STUDY_ACTIVITY_SAMPLE);
  clock.sample();
  return () => {
    clearInterval(timer);
    for (const event of events) document.removeEventListener(event, activity);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('focus', activity);
    window.removeEventListener('blur', stop);
    window.removeEventListener('pagehide', stop);
    lastStudyView = { sessionId, at: Date.now(), activity: clock.stop() };
  };
}
