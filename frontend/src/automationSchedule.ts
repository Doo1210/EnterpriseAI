import { rrulestr } from 'rrule'
import { Temporal } from '@js-temporal/polyfill'
import { CronExpressionParser } from 'cron-parser'

export const automationFrequencies = {
  weekly: '每周',
  weekdays: '工作日',
  daily: '每天',
  hourly: '每小时',
  minutely: '每分钟',
  monthly: '每月',
  once: '仅一次',
  custom: '自定义',
} as const
export type AutomationFrequency = keyof typeof automationFrequencies

export interface AutomationTiming {
  frequency: AutomationFrequency
  startAt: string
  timeZone?: string
  interval?: number
  weekdays?: number[]
  monthDay?: number
  customRule?: string
}

export const weekdayOptions = [
  { value: 1, label: '一', code: 'MO' },
  { value: 2, label: '二', code: 'TU' },
  { value: 3, label: '三', code: 'WE' },
  { value: 4, label: '四', code: 'TH' },
  { value: 5, label: '五', code: 'FR' },
  { value: 6, label: '六', code: 'SA' },
  { value: 0, label: '日', code: 'SU' },
]

export function localAutomationTime(
  date = new Date(Date.now() + 3_600_000),
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
) {
  const fields = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => fields.find((field) => field.type === type)!.value
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`
}

export function automationTimeZone(timing: AutomationTiming) {
  const customZone =
    timing.frequency === 'custom' ? /^DTSTART;TZID=([^:]+):/m.exec(timing.customRule ?? '')?.[1] : undefined
  if (timing.frequency === 'custom' && /^DTSTART:\d{8}T\d{6}Z/m.test(timing.customRule ?? '')) return 'UTC'
  return customZone ?? timing.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
}

export function automationRule(timing: AutomationTiming) {
  if (timing.frequency === 'custom') return timing.customRule?.trim() ?? ''
  const start = `${timing.startAt.replaceAll(/[-:]/g, '')}00`
  const interval = timing.interval ?? 1
  const weekday = new Date(`${timing.startAt.slice(0, 10)}T00:00:00Z`).getUTCDay()
  const codes = (timing.frequency === 'weekdays' ? [1, 2, 3, 4, 5] : (timing.weekdays ?? [weekday]))
    .map((day) => weekdayOptions.find((option) => option.value === day)!.code)
    .join(',')
  const rules = {
    once: 'FREQ=DAILY;COUNT=1',
    minutely: `FREQ=MINUTELY;INTERVAL=${interval}`,
    hourly: `FREQ=HOURLY;INTERVAL=${interval}`,
    daily: `FREQ=DAILY;INTERVAL=${interval}`,
    weekly: `FREQ=WEEKLY;INTERVAL=${interval};BYDAY=${codes}`,
    weekdays: `FREQ=WEEKLY;INTERVAL=${interval};BYDAY=${codes}`,
    monthly: `FREQ=MONTHLY;INTERVAL=${interval};BYMONTHDAY=${timing.monthDay ?? Number(timing.startAt.slice(8, 10))},-1;BYSETPOS=1`,
  }
  return `DTSTART;TZID=${automationTimeZone(timing)}:${start}\nRRULE:${rules[timing.frequency]}`
}

export function nextAutomationRun(timing: AutomationTiming, after = new Date()) {
  const rule = automationRule(timing)
  if (timing.frequency === 'custom' && !rule.startsWith('DTSTART')) {
    if (rule.split(/\s+/).length !== 5) throw new Error('请填写有效的五字段规则，或包含 DTSTART 和 RRULE 的两行规则。')
    return CronExpressionParser.parse(rule, { currentDate: after, tz: automationTimeZone(timing) })
      .next()
      .toDate()
  }
  const zone = /^DTSTART;TZID=([^:]+):/m.exec(rule)?.[1]
  if (!zone) return rrulestr(rule).after(after, false) ?? undefined
  // Evaluate recurrence in wall-clock time, then resolve each occurrence in its own zone.
  // rrule's TZID conversion otherwise depends on the browser's system zone.
  const floatingRule = rrulestr(rule.replace(/^DTSTART;TZID=[^:]+:/m, 'DTSTART:'))
  let cursor = new Date(localAutomationTime(after, zone) + ':00Z')
  cursor.setUTCSeconds(after.getSeconds(), after.getMilliseconds())
  for (let attempt = 0; attempt < 1500; attempt++) {
    const occurrence = floatingRule.after(cursor, false)
    if (!occurrence) return undefined
    cursor = occurrence
    try {
      const wall = Temporal.PlainDateTime.from(occurrence.toISOString().slice(0, -1))
      const instant = wall.toZonedDateTime(zone, { disambiguation: 'compatible' })
      if (!instant.toPlainDateTime().equals(wall)) continue
      if (instant.epochMilliseconds > after.getTime()) return new Date(instant.epochMilliseconds)
    } catch {
      // A nonexistent wall-clock occurrence advances to the next rule occurrence.
    }
  }
  throw new Error('暂时无法计算此时区规则的后续时间。')
}

export function validateAutomationTiming(timing: AutomationTiming, allowElapsed = false) {
  if (!(timing.frequency in automationFrequencies)) return '请选择重复方式。'
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(timing.startAt) || !Number.isFinite(Date.parse(timing.startAt)))
    return '请填写有效的日期和时间。'
  if (!Number.isSafeInteger(timing.interval ?? 1) || (timing.interval ?? 1) < 1) return '重复间隔须为正整数。'
  if (
    timing.frequency === 'weekly' &&
    (!timing.weekdays?.length || timing.weekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6))
  )
    return '请至少选择一个有效的星期。'
  if (
    timing.frequency === 'monthly' &&
    (!Number.isInteger(timing.monthDay) || timing.monthDay! < 1 || timing.monthDay! > 31)
  )
    return '请选择每月 1 至 31 日。'
  try {
    Temporal.PlainDateTime.from(timing.startAt, { overflow: 'reject' })
    new Intl.DateTimeFormat('zh-CN', { timeZone: automationTimeZone(timing) })
    if (
      timing.frequency === 'custom' &&
      (!timing.customRule?.trim() || timing.customRule.length > 2000 || /FREQ=SECONDLY/i.test(timing.customRule))
    )
      return '请填写有效的自定义规则，最小时间单位为分钟。'
    if (!nextAutomationRun(timing) && !allowElapsed) return '此规则没有后续运行时间，请调整日期或重复规则。'
  } catch {
    return '日期、时区或重复规则无效，请检查后再保存。'
  }
  return ''
}

export function automationSummary(timing: AutomationTiming) {
  const interval = timing.interval ?? 1
  const time = timing.startAt.slice(11)
  const day = new Date(`${timing.startAt.slice(0, 10)}T00:00:00Z`).getUTCDay()
  switch (timing.frequency) {
    case 'once':
      return timing.startAt.replace('T', ' ')
    case 'minutely':
      return `每 ${interval} 分钟`
    case 'hourly':
      return `每 ${interval} 小时`
    case 'daily':
      return `${interval === 1 ? '每天' : `每 ${interval} 天`} ${time}`
    case 'weekdays':
      return `${interval === 1 ? '工作日' : `每 ${interval} 周的工作日`} ${time}`
    case 'weekly':
      return `${interval === 1 ? '每周' : `每 ${interval} 周`}${(timing.weekdays ?? [day]).map((value) => weekdayOptions.find((option) => option.value === value)?.label).join('、')} ${time}`
    case 'monthly':
      return `每${interval === 1 ? '' : ` ${interval} 个`}月 ${timing.monthDay ?? Number(timing.startAt.slice(8, 10))} 日 ${time}`
    case 'custom':
      return '自定义规则'
  }
}
