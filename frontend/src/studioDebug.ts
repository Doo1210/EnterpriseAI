import type { Project } from '@/stores/development'

export function breakpoint(p: Project, line: number) {
  const list = p.debugger.breaks
  const pos = list.findIndex(b => b.path === p.active && b.line === line)
  if (pos >= 0) list.splice(pos, 1)
  else list.push({ path: p.active, line, enabled: true })
}
export function debugLog(p: Project, message: string) {
  if (!p.debuggingBom) {
    p.runs.push(message)
    return
  }
  const debug = p.debugger
  p.debug.logs.push({ tab:'控制台', message, time:new Date().toTimeString().slice(0,8),
    source: debug.path ? debug.path + ':' + debug.line : '调试器', detail:{ mode:'模拟调试' } })
  if (p.debug.logs.length > 200) p.debug.logs.shift()
}
export function pauseAt(p: Project, path: string, line: number) {
  const d = p.debugger
  d.paused = true
  d.path = path
  d.line = line
  debugLog(p, '已暂停 · ' + path + ':' + line)
}
