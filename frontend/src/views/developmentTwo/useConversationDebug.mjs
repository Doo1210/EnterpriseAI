import { computed, nextTick } from 'vue'
import { buildThread } from './workspace.mjs'
import { normalizeNumbers } from './numbers.mjs'
import { dependencies } from './objects.mjs'
import { conversationExamples, conversationStamp, runConversation } from './conversationRun.mjs'

// 业务试聊与开发助手分用会话，打开任意配置页也不改变本轮的被测助理。
export function useConversationDebug(session, thread, target, graph, lookup, studio) {
  const { project, pool, debug } = session
  const process = project.template === 'process'
  const assistants = computed(() => pool.value.filter(o => o.kind === 'assistant'))
  const assistant = computed(() => assistants.value.find(o => o.id === thread.value?.testAssistantId))
  const active = computed(() => !!assistant.value && studio.agent.value && !debug.visible)
  const report = computed(() => active.value ? thread.value.messages[thread.value.selectedRound - 1] : null)
  const context = computed(() => ({ assistant:assistant.value, pool:pool.value, process, graph:graph.value, lookup }))
  const examples = computed(() => active.value ? conversationExamples(context.value) : [])
  const stale = computed(() => !!report.value && report.value.stamp !== conversationStamp(context.value))
  const trace = computed(() => active.value && !thread.value.editing)

  function start(id, fresh = false) {
    const options = assistants.value
    const selected = options.find(o => o.id === id) || assistant.value ||
      options.find(o => o === target.value) ||
      options.find(o => target.value && dependencies(o, pool.value).includes(target.value)) ||
      options.find(o => o === graph.value.assistant) || options[0]
    if (!selected) return
    const previous = thread.value
    let index = fresh ? -1 : project.threads.findIndex(t => !t.archivedAt && t.testAssistantId === selected.id)
    if (index < 0) {
      const created = buildThread('联调 · ' + selected.name, selected.id, [])
      created.testAssistantId = selected.id
      created.selectedRound = 0
      project.threads.unshift(created)
      index = 0
    }
    show(index, previous)
  }
  function show(index, previous = thread.value) {
    if (previous && !previous.testAssistantId) project.beforeTest = { threadId:previous.id, layout:project.layout }
    project.currentThread = index
    thread.value.unread = false
    thread.value.editing = false
    debug.visible = false
    studio.setLayout('agent')
    studio.revealChat()
    studio.close()
  }
  function leave(restoreLayout = false) {
    if (!thread.value?.testAssistantId) return
    const previous = project.beforeTest
    const usable = t => !t.archivedAt && !t.testAssistantId
    let index = project.threads.findIndex(t => usable(t) && t.id === previous?.threadId)
    if (index < 0) index = project.threads.findIndex(usable)
    if (index < 0) {
      project.threads.unshift(buildThread('', target.value?.id, []))
      index = 0
    }
    project.currentThread = index
    if (restoreLayout && previous?.layout) studio.setLayout(previous.layout)
    if (restoreLayout && previous?.layout === 'editor') studio.revealEditor()
    else studio.revealChat()
    studio.bottom()
  }

  function view(number) {
    if (!active.value) return
    if (number) thread.value.selectedRound = number
    thread.value.editing = false
    studio.revealEditor()
  }
  function edit() {
    if (active.value) thread.value.editing = true
    studio.revealEditor()
  }
  function send(text, prior) {
    const t = thread.value
    const message = text.trim()
    if (!active.value || !message) return
    const last = t.messages.at(-1)
    // 只把明确的数值补充接到上一条待补充请求。重试固定使用当时完整的输入。
    const supplement = !prior && last?.needsValue &&
      /^(?:[\s,。]*(?:金额|优先级|分值|实测值?|数值|补充|是|为|等于|[:=])\s*)*[-+]?\d+(?:\.\d+)?\s*(?:mm|毫米|元|级|分)?[。!]?$/i.test(normalizeNumbers(message))
    const request = supplement ? last.request + '\n' + message : message
    const result = runConversation({ ...context.value, request })
    const number = t.messages.length + 1
    const selected = assistant.value
    if (!prior) t.input = ''
    t.updated = Date.now()
    const failed = result.cases.find(c => !c.pass)
    const selectedRoute = failed?.routeKey || prior?.selectedRoute || result.cases[0]?.routeKey
    t.messages.push({ ...result, request, message, number, selectedRoute, retryOf:prior?.number, supplementOf:supplement ? last.number : undefined,
      target:selected.id, assistantName:selected.name, createdAt:new Date(t.updated).toISOString() })
    t.selectedRound = number
    t.editing = false
    if (t.title === '联调 · ' + selected.name) t.title = '联调 · ' + message.slice(0,30)
    studio.revealChat()
  }
  async function retry(previous = report.value) {
    if (!previous) return
    document.activeElement?.blur()
    await nextTick()
    send(previous.request, previous)
  }
  return { active, assistants, assistant, report, trace, stale, examples, start, show, leave, view, edit, send, retry }
}
