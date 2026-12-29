import { reactive, ref, shallowReactive } from 'vue'
import { defaultPanels, newThread, panelSizes, threadName } from '@/stores/development'
import { assemble, clone, hash, original, starter } from './project.mjs'
import { dependencies, references, templates, ticketDemo } from './objects.mjs'
import { debugContext, newDebugger } from './debug.mjs'
import { proposal } from './proposals.mjs'

export function buildThread(title,target,messages,minutes=0){
  return {...newThread(messages,title,minutes),target}
}

// 首页按当前草稿展示对象和直接引用，资源库原件不属于项目对象。
export function projectRow({ project, pool, saved, links, savedLinks, active, debug }) {
  const { id, name, description, template, layout, lastOpened } = project
  const items = pool.value
  const baseline = new Map(saved.value.map(o => [o.id, o]))
  const objects = items.map(o => ({
    id:o.id, kind:o.kind, name:o.name, type:o.type, dirty:hash(o) !== hash(baseline.get(o.id)),
  }))
  const process = template === 'process'
  const graph = assemble(items, links)
  const edges = items.flatMap(o => references(o,items).map(child => [o.id,child.id]))
  // 送审模板的工作台绑定、技能和流程使用的工具保存在联调配置中。
  if (process) edges.push([links.plugin,links.assistant], [links.skill,links.tool], [links.flow,links.tool])

  const thread = project.threads[project.currentThread]
  const current = items.find(o => o.id === active.value)
  const assistants = items.filter(o => o.kind === 'assistant')
  const assistant = assistants.find(o => o.id === thread?.testAssistantId)
    || assistants.find(o => o === current || o.id === current?.assistantId)
    || assistants.find(o => current && dependencies(o,items).includes(current))
    || graph.assistant || assistants[0]
  let activity = layout
  let activityName = layout === 'agent' ? threadName(thread) : current?.name
  if (debug.visible && (layout === 'agent' || project.panels.editor.chat)) {
    activity = 'manual'
    activityName = debugContext(debug.mode,current,debug.entry,items,process,graph)?.root.name
  } else if (layout === 'agent' && thread?.testAssistantId) {
    activity = 'chat'
    activityName = assistant?.name
  }
  return {
    id, name, description, lastOpened, template, layout, objects, count:objects.length, links:edges,
    activeId:active.value, assistantId:assistant?.id || '', activity, activityName:activityName || '',
    dirty:items.length !== baseline.size || hash(links) !== hash(savedLinks.value) || objects.some(o => o.dirty),
  }
}

const libraries = new Map()
const examples = [
  { id:'process', template:'process', name:'工艺卡送审', description:'校核工艺参数，按偏差分流到人工复核或直接审批。', minutes:5 },
  { id:'tickets', template:'assistant', name:'设备报修分派', items:ticketDemo, description:'同一助理处理故障描述检查和工单分派，两条路径可分别试跑或一起对比。', minutes:185 },
  { id:'extensions', template:'plugin', name:'维修服务扩展', description:'为维修人员配置工作台、设备台账和会话中的工单摘要入口。', minutes:1600 },
]

// 路由只传递项目编号，未保存的编辑、会话和试跑记录按成员及项目隔离。
export function projectLibrary(memberId) {
  if (!libraries.has(memberId)) {
    const projects = shallowReactive(new Map())
    for (const info of examples) projects.set(info.id, createWorkspace(info))
    libraries.set(memberId, { projects, home: reactive({ query:'', order:'recent', request:'' }), nextId:1 })
  }
  return libraries.get(memberId)
}

// 离线项目演示直接进入预置的工艺卡送审项目。
export function previewWorkspace(layout) {
  return createWorkspace({ ...examples[0], layout })
}

function demoThreads(pool) {
  const first = proposal(pool.value.find(item => item.id === original.flow), 'limit', .20)
  return [
      buildThread('调整复核阈值','review',[
        {request:'工艺卡 A 偏差 0.28 mm，为什么直接进入审批？',answer:'工具返回了正确的偏差。工作流的复核阈值是 0.30 mm，所以这张卡走了审批分支。',target:'review'},
        {request:'超过 0.20 mm 要人工复核，等于时照常送审。',answer:'只修改工作流的判断条件，保留等于阈值时的审批分支。',target:'review',proposal:{...first,status:'pending'}}
      ],3),
      buildThread('校核工具的输出字段','delta',[{request:'工作流要读取哪个字段？',answer:'校核工具输出 deviationMm，表示以毫米为单位的绝对偏差。',target:'delta'}],64),
      buildThread('工艺卡缺值处理','rules',[{request:'漏填实测值怎么办？',answer:'工序编制规范要求先检查必填项，实测值缺失时退回补录。',target:'rules'}],1480)
  ]
}

export function createWorkspace({ id, name, description, template, items, refs, minutes = 0, layout = 'editor', plan }) {
  const process = template === 'process'
  const defaults = process ? starter.filter(o => original[o.kind] === o.id) : templates[template]
  const pool = ref(clone(items ?? defaults))
  const links = reactive(clone(refs ?? (process ? original : {})))
  const tabs = process ? [links.flow, links.assistant, links.skill] : pool.value.slice(0,1).map(o => o.id)
  const active = tabs[0] ?? ''
  const project = reactive({
    id, name, description, template, layout, currentThread:0, dock:'', lastOpened:Date.now() - minutes * 60000,
    panels: { editor:defaultPanels('editor'), agent:defaultPanels('agent') },
    sizes: { editor:panelSizes(), agent:panelSizes() },
    plan, showPlan:!!plan,
    threads: plan ? [buildThread(name + ' · 方案设计', active, [
      { request:plan.request, answer:plan.summary, target:active, scenario:true },
    ])] : process && !items ? demoThreads(pool) : [buildThread('', active, [])],
  })

  return {
    project, pool, saved: ref(clone(pool.value)),
    links, savedLinks: ref(clone(links)),
    tabs: ref(tabs), active: ref(active), fold: reactive({}), parents: reactive({}),
    versions: ref([]), debug: reactive(newDebugger()), mode: ref('Agent'),
    search: ref(''), finding: ref(false), sequence: 0,
  }
}
