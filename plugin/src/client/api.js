// api.js — generated from the original single-file client; edit here, then run node build-client.mjs.
// Reads can retry after a transport failure. A write may already have committed
// when its response is lost, so a new write requires an explicit user action.
const API_TIMEOUT_MS = 15000;
const API_INFLIGHT = new Map();
const browserNotificationsAllowed = true;

function confirmPlanner(message) {
  return typeof window === 'undefined' || window.confirm(message);
}

async function loadPlannerImage(url) {
  let source = url;
  try { source = new URL(url, typeof document === 'undefined' ? 'http://dsh.internal/' : document.baseURI).href; }
  catch { /* The fetch below reports an invalid URL. */ }
  const response = await fetch(source);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.blob();
}

function createPlannerBackgroundUrl(blob) {
  return URL.createObjectURL(blob);
}

function api(method, body, { fresh = false, timeout = API_TIMEOUT_MS, retries = 2 } = {}) {
  const key = body === undefined && !fresh ? `GET ${method}` : '';
  if (key && API_INFLIGHT.has(key)) return API_INFLIGHT.get(key);
  const request = apiRequest(method, body, body === undefined ? retries : 0, timeout);
  if (key) {
    API_INFLIGHT.set(key, request);
    request.then(
      () => API_INFLIGHT.delete(key),
      () => API_INFLIGHT.delete(key),
    );
  }
  return request;
}

async function apiRequest(method, body, retriesLeft, timeout) {
  const url = new URL('life-planner/api/' + method, document.baseURI);
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeout) : null;
  const init =
    body === undefined
      ? { method: 'GET', signal: controller ? controller.signal : undefined }
      : {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller ? controller.signal : undefined,
        };
  let response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    // A boot-time race makes the first calls fail; retry before surfacing it.
    if (retriesLeft > 0) {
      await new Promise((resolve) => setTimeout(resolve, 250 * (3 - retriesLeft)));
      return apiRequest(method, body, retriesLeft - 1, timeout);
    }
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (response.status >= 500 && retriesLeft > 0) {
    await new Promise((resolve) => setTimeout(resolve, 250 * (3 - retriesLeft)));
    return apiRequest(method, body, retriesLeft - 1, timeout);
  }
  const payload = await response
    .json()
    .catch(() => ({ ok: false, error: `HTTP ${response.status}: ${url.pathname}` }));
  if (!payload.ok) throw new Error(payload.error || 'request failed');
  return payload.data;
}
