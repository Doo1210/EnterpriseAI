import { computed, ref, watch } from 'vue'
import { clone } from './project.mjs'
import { debugContext, initialInput, inferEntry, signature, execute } from './debug.mjs'

export function useProjectDebug(session, graph, target, process, lookup) {
  const { pool, debug } = session
  const selected = ref(0)
  const entry = computed(() => pool.value.find(o=>o.id===debug.entry))
  const context = computed(() => debugContext(debug.mode,target.value,debug.entry,pool.value,process,graph.value,lookup,debug.custom))
  const form = computed(() => debug.forms[context.value?.key])
  const result = computed(() => debug.reports[context.value?.key])
  const changed = computed(() => !!result.value && result.value.stamp !== signature(context.value,form.value))
  function isPassing(ctx) {
    const report = ctx && debug.reports[ctx.key]
    return !!report?.pass && report.stamp === signature(ctx,debug.forms[ctx.key])
  }
  const successful = computed(() => {
    const joint = debugContext('joint',target.value,debug.entry,pool.value,process,graph.value,lookup,debug.custom)
    if (isPassing(joint)) return true
    return pool.value.length===1 && isPassing(debugContext('unit',pool.value[0],'',pool.value,process,graph.value,lookup))
  })
  watch(() => debug.visible && context.value?.key, key => {
    if (key && !debug.forms[key]) debug.forms[key] = initialInput(context.value)
    chooseCase()
  }, { immediate:true, flush:'sync' })

  function chooseCase() {
    selected.value = Math.max(0,result.value?.cases.findIndex(c=>!c.pass) ?? 0)
  }
  function selectMode(mode) {
    if (mode === 'joint' && !process && !entry.value) {
      debug.entry = inferEntry(target.value,pool.value)
    }
    debug.mode = mode
    debug.visible = true
  }
  function linkInput() {
    const value = form.value.value
    debug.entry = inferEntry(target.value,pool.value,debug.entry)
    selectMode('joint')
    form.value.value = value
    form.value.expected = ''
  }
  function start() {
    if (!context.value) return
    const report = execute(context.value,form.value)
    report.number = ++debug.sequence
    debug.reports[report.key] = report
    debug.history.unshift(report)
    if (debug.history.length > 15) debug.history.pop()
    chooseCase()
    return report
  }
  function restoreReport(report) {
    if (!report.isUnit) { debug.entry = report.rootId; debug.custom = report.custom }
    selectMode(report.isUnit?'unit':'joint')
    debug.forms[report.key] = clone(report.form)
    debug.reports[report.key] = report
    chooseCase()
  }
  function reset() { debug.forms[context.value.key] = initialInput(context.value) }
  return { context, form, result, selected, changed, successful, selectMode, linkInput, start, restoreReport, reset }
}
