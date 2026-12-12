export function shouldRefreshCalendar(now, day, cached, automatic) {
  return automatic && (!cached || (now.getHours() >= 12 && cached.autoDay !== day))
}

export function shouldRetryWeather(now, day, cached, automatic) {
  if (!automatic || cached?.days?.[day]?.weather) return false
  const lastAttempt = Date.parse(cached?.weatherAttemptAt)
  return !Number.isFinite(lastAttempt) || now.getTime() - lastAttempt >= 5 * 60_000
}

export function mergeCalendarDays(cached, region, incoming) {
  const stored = cached?.region
  const sameRegion = stored && ['label', 'country', 'latitude', 'longitude'].every((key) => stored[key] === region[key])
  return Object.fromEntries(Object.entries(incoming).map(([day, entry]) => {
    const previous = sameRegion ? cached.days?.[day] : null
    return [day, {
      weather: entry.weather ?? previous?.weather ?? null,
      holiday: entry.holiday ?? previous?.holiday ?? null,
    }]
  }))
}

export function calendarWeatherAdvice(weather) {
  if (!weather) return null
  if (weather.wmoCode >= 95) return 'storm'
  if ((weather.wmoCode >= 71 && weather.wmoCode <= 77) || [85, 86].includes(weather.wmoCode)) return 'snow'
  if (weather.precipitationProbability >= 50 || weather.wmoCode >= 51) return 'rain'
  if (weather.maxC >= 33) return 'heat'
  if (weather.minC <= 2) return 'cold'
  if (weather.windKph >= 40) return 'wind'
  return 'fair'
}

export function calendarAdvice(items, weather, dayOf, now) {
  const open = items.filter((item) =>
    ['task', 'project'].includes(item.kind) && !item.derived.done && !item.derived.archived && !item.derived.deleted)
  const due = open.filter((item) => item.dueAt && dayOf(item.dueAt))
  const starting = open.filter((item) => item.startAt && dayOf(item.startAt))
  const overdue = open.filter((item) => item.dueAt && Date.parse(item.dueAt) < now.getTime())
  const top = [...new Set([...due, ...starting])].filter((item) => !item.derived.blocked)
    .sort((a, b) => Number(due.includes(b)) - Number(due.includes(a)) ||
      (b.priority ?? 0) - (a.priority ?? 0) || (a.dueAt || a.startAt).localeCompare(b.dueAt || b.startAt))[0]
  return { due: due.length, starting: starting.length, overdue: overdue.length, top: top?.title || '',
    weatherAdvice: calendarWeatherAdvice(weather) }
}

export function calendarWithWeather(previous, preference, { region, days, error }, now, day) {
  const merged = mergeCalendarDays(previous, region, days)
  const advice = previous?.adviceDay === day && previous.advice
    ? { ...previous.advice, weatherAdvice: calendarWeatherAdvice(merged[day]?.weather) } : previous?.advice
  return { ...previous, region, preference, days: merged, advice, weatherAttemptAt: now.toISOString(), weatherError: error }
}
