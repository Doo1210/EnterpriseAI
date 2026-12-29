import { computed, reactive } from 'vue'
import { defineStore } from 'pinia'
import { createRuntime, destinations } from '@/studioRuntime'
import { defaultDisplay, newBomSession, version, type BomDisplay } from './bomPreview'
import { makeId, usePlatformStore } from './platform'
import { exampleReleases, latestVersion, makeRelease, submissionIssue, versionIssue, type StudioRelease } from '@/studioReleases'
import type { TransferItem } from '@/workspaceTransfer'
import { inspectFiles, pluginTypes, samples, validateInfo, validProjectPath, type PluginType, type ProjectInfo, type SourceLocation, type ProjectFiles } from '@/pluginProjects'
import type { ConversationAttachment } from '@/conversationAttachments'
import type { CodingReference } from './codingWorkbench'
import { presetInstructions, studioResources } from '@/studioAgent'
import { sourceControl, studioTools, type StudioTool } from '@/studioChanges'

export const displayPath = 'src/display.json'
export const mainPath = 'src/compare.ts'
const initialFiles: Record<string, string> = {
  [mainPath]: `import type { Material, Change } from './types'
import display from './display.json'

// 按物料编码对齐两份清单
export function compareBom(
  base: Material[],
  target: Material[],
): Change[] {
  const before = new Map(base.map(row => [row.code, row]))
  const after = new Map(target.map(row => [row.code, row]))
  const changes: Change[] = []

  for (const [code, row] of after) {
    const previous = before.get(code)
    if (!previous) {
      changes.push({ type: '新增', code, to: row })
    } else if (previous.value !== row.value) {
      changes.push({ type: '修改', code, from: previous, to: row })
    }
  }

  for (const [code, row] of before) {
    if (!after.has(code)) {
      changes.push({ type: '删除', code, from: row })
    }
  }
  return changes
}

export function getSummary(rows: Change[]) {
  if (!display.summary) return
  return ['新增', '修改', '删除'].map(type => ({
    type,
    count: rows.filter(row => row.type === type).length,
  }))
}
`,
  [displayPath]: JSON.stringify(defaultDisplay, null, 2),
  'src/index.ts': `import { compareBom, getSummary } from './compare'
import { validate } from './validate'
import type { Material } from './types'
import display from './display.json'

export function run(base: Material[], target: Material[]) {
  validate(base)
  validate(target)
  const rows = compareBom(base, target)
  return { display, rows, summary: getSummary(rows) }
}
`,
  'src/types.ts': `export interface Material {
  code: string
  name: string
  value: string
}

export interface Change {
  type: '新增' | '修改' | '删除'
  code: string
  from?: Material
  to?: Material
}
`,
  'src/validate.ts': `import type { Material } from './types'

export function validate(rows: Material[]) {
  if (rows.some(row => !row.code)) {
    throw new Error('缺少物料编码')
  }
}
`,
  'tests/compare.test.ts': `import { test } from 'node:test'
import { deepEqual } from 'node:assert/strict'
import { compareBom } from '../src/compare'

const row = { code: 'SP-1001', name: '主轴箱体', value: 'HT250' }

test('识别新增的物料', () => {
  deepEqual(compareBom([], [row]), [
    { type: '新增', code: row.code, to: row },
  ])
})
`,
  'manifest.json': JSON.stringify({ id: 'bom-compare', name: 'BOM 对比', version: version.slice(1), type: 'workbench', entry: 'src/index.ts' }, null, 2),
  'package.json': JSON.stringify({ name: 'bom-compare', private: true, version: version.slice(1), type: 'module' }, null, 2),
  'README.md': `# BOM 对比

按物料编码比较主轴总成的两份清单，标记新增、修改和删除。

## 运行与调试
编辑 src/display.json 或用 AI 助手调整界面。
点击「运行并调试」前往「工作」验证效果。
调试时读取显示配置，其他源码可在编辑器中查看和修改。
终端输入 help 可查看支持的命令。
`,
}

export interface Proposal {
  before: string
  after: string
  status: 'pending' | 'accepted' | 'dismissed' | 'undone' | 'saved'
}
export type Layout = 'editor' | 'agent'
export type StudioTab = 'versions' | 'diff'
export type ChatMode = 'Agent' | 'Ask' | 'Plan' | 'Debug'

export function defaultSettings() {
  return {
    layout: 'agent' as Layout, density: '详细' as '详细' | '均衡' | '精简',
    title: true, status: true, floating: false,
    rememberLayout: true, rememberSizes: true,
  }
}
export type StudioSettings = ReturnType<typeof defaultSettings>
export const panelSizes = () => ({ files: 0, chat: 0, list: 0, dock: 0 })
export const defaultPanels = (layout: Layout) => ({ files: layout === 'editor', list: layout === 'agent', chat: true })
export interface Message {
  configuration?: string[]
  createdAt?: string
  repliedAt?: string
  attachments?: ConversationAttachment[]
  references?: { id: string; name: string }[]
  interrupted?: boolean
  mode?: ChatMode
  plan?: { request: string; executed: boolean }
  request: string
  answer: string
  proposal?: Proposal
  reference?: CodingReference
  model?: string
}
export type ThreadAction = 'read' | 'rename' | 'archive' | 'restore' | 'delete' | 'pin' | 'unread'
export const proposalStatus = { saved: '已保存', accepted: '已应用', dismissed: '已忽略', undone: '已撤销', pending: '待确认' }
export interface Thread {
  id: string
  attachments: ConversationAttachment[]
  attachedIds: string[]
  workspaceRefs: TransferItem[]
  running?: Message
  queue: string[]
  archivedAt?: number
  pinned?: boolean
  unread?: boolean
  mode: ChatMode
  model: string
  title?: string
  updated: number
  messages: Message[]
  input: string
  context?: CodingReference
}

export function newThread(messages: Message[] = [], title?: string, age = 0): Thread {
  const updated = Date.now() - age * 60000
  const at = new Date(updated).toISOString()
  return {
    id: makeId('studio-chat'), attachedIds: [], workspaceRefs: [], attachments: [], queue: [],
    messages: messages.map(m => ({ createdAt: at, repliedAt: at, ...m })), title, input: '', mode: 'Agent', model: '', updated,
  }
}
export function threadName(t: Thread) {
  return t.title || t.messages[0]?.request || t.messages[0]?.attachments?.[0]?.name || t.running?.request || t.running?.attachments?.[0]?.name || t.input.trim() || t.attachments[0]?.name || t.context?.path || '新会话'
}
export function threadPending(t: Thread) {
  return t.messages.find(m => m.proposal?.status === 'pending')?.proposal
}

export function threadStatus(t: Thread) {
  const last = t.messages.at(-1)
  const waiting = threadPending(t) ? '待确认' : t.messages.some(m => m.plan && !m.plan.executed) ? '待执行' : ''
  const draft = t.input.trim() || t.context || t.attachments.length || t.attachedIds.length
  const result = !last ? '新会话' : last.interrupted ? '已停止' : last.proposal ? proposalStatus[last.proposal.status] : '已完成'
  const state = t.archivedAt ? 'archived' : t.running ? 'running' : waiting ? 'waiting' : t.unread ? 'manual' : 'idle'
  const detail = t.archivedAt ? '已归档' : t.running ? '处理中' : [waiting, draft && '草稿', t.unread && '未读'].filter(Boolean).join('，') || result
  return { state, detail, attention: state === 'running' || state === 'waiting' || state === 'manual' } as const
}

export function readDisplay(text: string): BomDisplay | undefined {
  try {
    const data = JSON.parse(text)
    if (typeof data.title === 'string' && data.title.trim() && data.title.length <= 24
      && typeof data.compareLabel === 'string' && data.compareLabel.trim() && data.compareLabel.length <= 8
      && typeof data.summary === 'boolean' && typeof data.compact === 'boolean' && typeof data.allowExport === 'boolean') {
      return { title: data.title, compareLabel: data.compareLabel, summary: data.summary,
        compact: data.compact, allowExport: data.allowExport }
    }
  } catch { /* 编辑过程中允许临时无效的 JSON。 */ }
}

export function projectIssues(source: Record<string, string>) {
  const issues: { path: string; reason: string }[] = []
  for (const [path, text] of Object.entries(source)) {
    if (path.endsWith('.json')) {
      try { JSON.parse(text) } catch {
        issues.push({ path, reason: 'JSON 格式有误，请检查引号和逗号。' })
        continue
      }
    }
    if (path === displayPath && !readDisplay(text)) {
      issues.push({ path, reason: '请检查三个布尔开关、标题（1 至 24 字）和按钮文案（1 至 8 字）。' })
    } else if (path === mainPath && !text.includes('export function compareBom(')) {
      issues.push({ path, reason: '缺少 compareBom 导出。' })
    }
  }
  return issues
}

// 根据当前显示配置生成待审阅的差异。
export function propose(request: string, before: string, reference?: CodingReference, info: ProjectInfo = samples[0]): Message {
  const reply = (answer: string, proposal?: Proposal) => ({ request, answer, proposal, reference })
  const config = readDisplay(before)
  if (!config) return reply('显示配置暂时无法读取，请先修复 src/display.json。')
  if (/解释|说明|如何|怎么|分析/.test(request)) {
    if (reference) {
      const excerpt = reference.text.split('\n').slice(0, 9).join('\n').slice(0, 500).trimEnd()
      const fence = '~'.repeat(Math.max(3, ...(excerpt.match(/~+/g) ?? []).map(part => part.length + 1)))
      return reply('已引用 ' + reference.path + ' 第 ' + reference.start + ' 至 ' + reference.end + ' 行。'
        + (excerpt ? '\n\n' + fence + '\n' + excerpt + '\n' + fence : '')
        + '\n\n可以在 `src/display.json` 修改显示配置，再启动调试。')
    }
    if (info.type === 'draft') return reply(info.name + '可通过「运行并调试」验证。首次调试或创建版本时选择插件类型。可在 src/display.json 中调整标题和按钮文案。')
    if (!info.bom) return reply(info.name + '属于' + pluginTypes[info.type].name + '。' + (info.description || pluginTypes[info.type].hint)
      + ' 可在 src/display.json 中调整标题和按钮文案。')
    return reply('compareBom 按编码匹配物料，先识别新增和修改，再查找已删除的物料。汇总使用全部差异，搜索和筛选只影响下方明细。')
  }
  const next = { ...config }
  const hide = /隐藏|关闭|去掉|移除|取消|不要|禁用/.test(request)
  const notes: string[] = []
  if (info.bom && /汇总|统计|概览|摘要/.test(request)) {
    next.summary = !hide
    notes.push(hide ? '隐藏差异汇总。' : '在明细上方汇总新增、修改和删除数量。筛选明细时，汇总保持不变。')
  }
  if (info.bom && /紧凑|行高|宽松|间距/.test(request)) {
    next.compact = !hide && !/宽松|增大|加大|恢复/.test(request)
    notes.push(next.compact ? '缩小表格行高，让一屏能看到更多物料。' : '恢复标准行高。')
  }
  if (info.bom && /导出/.test(request)) {
    next.allowExport = !hide
    notes.push(hide ? '隐藏导出按钮。' : '显示导出按钮。')
  }
  const label = request.match(/(标题|按钮文案|按钮)(?:改为|改成|换成|设为|叫|为)?\s*[「“"']?([^」”"'，。\n]+)/)
  if (label && (!info.bom || !/导出/.test(request))) {
    const key = label[1] === '标题' ? 'title' : 'compareLabel'
    next[key] = label[2].trim()
    notes.push(`将${label[1]}改为「${next[key]}」。`)
  }
  if (!notes.length) return reply(info.bom ? '请说明需要调整的显示设置，例如「显示差异汇总」「使用紧凑行高」「隐藏导出按钮」或「标题改为主轴物料对比」。'
    : '请说明需要修改的按钮或标题，例如「按钮改为立即运行」或「标题改为' + pluginTypes[info.type].example + '」。')
  const data = JSON.parse(before)
  if (JSON.stringify(config) === JSON.stringify(next)) return reply('当前配置已符合要求，可运行并调试。')
  const after = JSON.stringify({ ...data, ...next }, null, 2)
  if (!readDisplay(after)) return reply('请把标题控制在 24 字以内，按钮文案控制在 8 字以内。')
  return reply(notes.join(''), { before, after, status: 'pending' })
}

function templateSource(info: ProjectInfo, seed: number) {
  const { type, bundle, name, description } = info
  const meta = pluginTypes[type]
  const manifest = { id: bundle, name, type: type === 'draft' ? undefined : type, description, version: info.bom ? version.slice(1) : seed === 1 ? '1.0.0' : '0.1.0', entry: 'src/index.ts' }
  const code = {
    draft: "export function run(input: string) {\n  return { input }\n}",
    session: "export function annotate(note: string) {\n  return { kind: 'annotation', note }\n}",
    workbench: "export function processItem(input: string) {\n  return { input, status: '已处理' }\n}",
    resource: "export function search(query: string, items: string[]) {\n  return items.filter(item => item.includes(query))\n}",
    tool: "export function toMeters(mm: number) {\n  return mm / 1000\n}",
    connector: "export function testConnection(service: string) {\n  return { service, mode: 'local', connected: !!service }\n}",
  }
  const base: ProjectFiles = info.bom ? { ...initialFiles } : {
    'src/index.ts': '// ' + (type === 'draft' ? '' : meta.name + ' · ') + name + '\nimport display from \'./display.json\'\n\n' + code[type] + '\n\nexport { display }\n',
    'README.md': '# ' + name + '\n\n' + (description || meta.hint) + '\n\n编辑 src/display.json 后点击「运行并调试」查看运行效果。',
  }
  base[displayPath] = JSON.stringify({ ...defaultDisplay, title: name, compareLabel: info.bom ? '开始对比' : meta.label }, null, 2)
  base['manifest.json'] = JSON.stringify(manifest, null, 2)
  base['package.json'] = JSON.stringify({ name: bundle, version: manifest.version, private: true, type: 'module' }, null, 2)
  return base
}

function createProject(info: ProjectInfo, location: SourceLocation = {}, seed = -1, preferred: Layout = 'agent') {
  const source = reactive<ProjectFiles>(location.source ? { ...location.source } : templateSource(info, seed))
  if (seed === 0) {
    source['AGENTS.md'] = '按物料编码匹配两份清单，保留原始行号。\n修改对比逻辑时，补充新增、删除和数量变更的测试。'
    source['.dsh/skills/bom-compare/SKILL.md'] = '---\nname: bom-compare\ndescription: 核对物料编码、数量和单位，生成两版 BOM 的差异明细。\n---\n先检查重复的物料编码，再比对新增、删除和变更项。'
  }
  // 配置面板和源码编辑器共用清单。输入过程中 JSON 不完整时，保留上一次有效的显示。
  const manifest = computed<ProjectInfo>((previous) => {
    try { return inspectFiles(source) }
    catch { return previous ?? info }
  })
  // 工程拷贝应允许保留正在编辑或尚未修复的清单，构建时再检查。
  let projectVersion = '0.1.0'
  try { projectVersion = String(JSON.parse(source['manifest.json']).version || projectVersion) }
  catch { /* 缺少清单或格式不完整时使用初始版本。 */ }
  const releases = exampleReleases(info, { source, folders: [], binaries: {} }, seed)
  const messages = seed === 0 ? [propose('在差异明细上方加一个汇总，列表也调紧凑一点。', source[displayPath])] : []
  const tabs = [mainPath, 'src/index.ts', displayPath, 'manifest.json'].filter(path => path in source).slice(0, 3)
  const layout: Layout = seed < 0 ? preferred : seed === 1 || seed === 3 ? 'agent' : 'editor'
  const threads = [newThread(messages, seed === 0 ? '优化差异汇总' : undefined, 3)]
  if (seed === 0) {
    const archived = newThread([{ mode: 'Ask', request: '先核对物料清单的字段。', answer: '用物料编码匹配两份清单，再对比名称、规格和数量。缺少编码的行需要单独提示。' }], '核对物料清单字段', 4380)
    archived.archivedAt = Date.now() - 4320 * 60000
    threads.push(
      newThread([propose('如何判断物料变化？', source[displayPath])], '检查物料对比逻辑', 52),
      newThread([{ request: '列出需要覆盖的测试。', answer: '检查新增、删除、修改和无差异四种情况。再用缺少物料编码的输入验证异常提示。', mode: 'Ask' }], '补充对比测试用例', 1460),
      newThread([{ request: '解释一下项目结构。', answer: 'manifest.json 声明工作台入口。src/index.ts 负责校验和调用对比逻辑，src/display.json 负责显示设置。' }], '初始化 BOM 工作台', 2920),
      archived,
    )
  }
  const display = readDisplay(source[displayPath]) || { ...defaultDisplay, title: info.name, compareLabel: pluginTypes[info.type].label }
  return {
    ...info, id: seed >= 0 ? info.bundle : makeId('project'), layout: layout as Layout,
    folders: [...(location.folders ?? [])], binaries: { ...location.binaries },
    sampleType: location.source ? 'draft' as const : info.type,
    get type() { return manifest.value.type },
    get tags() { return manifest.value.tags ?? [] },
    debugType: info.type,
    get debuggingBom(): boolean { return this.bom && this.debugType === 'workbench' },
    panels: { editor: defaultPanels('editor'), agent: defaultPanels('agent') },
    sizes: { editor: panelSizes(), agent: panelSizes() },
    pane: 'code' as 'code' | StudioTab, extraTabs: [] as StudioTab[],
    review: undefined as Proposal | undefined, diffFile: displayPath,
    releases,
    history: [] as { path: string; time: number; before: string; after: string }[],
    version: projectVersion,
    repository: location.repository, lastOpened: Date.now() - ([10, 120, 1440, 4320, 7200][seed] ?? 0) * 60000,
    source, saved: { ...source }, agentResources: studioResources(),
    scm: sourceControl(source, location.binaries ?? {}, seed === 0, location.repository?.branch),
    searchOptions: { matchCase: false, word: false, regex: false, include: '', exclude: '', ranges: false, replacing: false, replacement: '' },
    runtime: { ...createRuntime(), target: seed === 0 ? destinations.workbench.targets[0] : '' },
    debugger: { configured: seed === 0, target: '', entry: undefined as PluginType | undefined, args: '', activeArgs: '', paused: false, line: 1, path: '',
      watch: ['entry', 'args'], breaks: [] as { path: string; line: number; enabled: boolean }[] },
    tabs, active: tabs[0] ?? '', closed: [] as string[],
    explorer: '文件' as StudioTool, pinnedTools: [...studioTools], search: '', dock: '终端' as '终端' | '问题' | '输出' | '',
    terminal: ['❯ pnpm dev', '✓  ' + info.name + ' 插件已就绪', '  调试环境   个人 dsh'], output: [] as string[],
    threads, currentThread: 0, chatTabs: seed === 0 ? [0, 1] : [0], command: '',
    debug: newBomSession(seed === 0), running: seed === 0, debugRelease: '',
    debugSource: seed === 0 ? { ...source } : {} as ProjectFiles,
    debugDisplay: display,
  }
}
export type Project = ReturnType<typeof createProject>
export function selectThread(p: Project, id: number) {
  const thread = p.threads[id]
  if (!thread || thread.archivedAt) return
  thread.unread = false
  if (!p.chatTabs.includes(id)) p.chatTabs.push(id)
  p.currentThread = id
}
export function emptyThread(t: Thread) {
  return !t.title && !t.messages.length && !t.running && !t.attachments.length && !t.attachedIds.length && !t.context && !t.input.trim() && !t.archivedAt && !t.pinned
}
export function createThread(p: Project) {
  const blank = p.chatTabs.find(id => emptyThread(p.threads[id]))
  selectThread(p, blank ?? p.threads.push(newThread()) - 1)
}
export function stopThread(t: Thread) {
  const request = t.running
  if (!request) return
  t.running = undefined
  t.messages.push({ ...request, repliedAt: new Date().toISOString(), interrupted: true, answer: '本轮处理已停止。' })
  t.input = [request.request, ...t.queue, t.input].filter(Boolean).join('\n\n')
  t.queue = []
  t.context = request.reference
  t.attachments = request.attachments ?? []
  t.attachedIds = request.references?.map(item => item.id) ?? []
  t.updated = Date.now()
}
// 归档保留原会话和文件修改建议，只从当前项目的打开标签中移除。
export function archiveThread(p: Project, id: number) {
  const thread = p.threads[id]
  if (!thread || thread.archivedAt) return
  stopThread(thread)
  thread.archivedAt = Date.now()
  thread.unread = thread.pinned = false
  p.chatTabs = p.chatTabs.filter(tab => tab !== id)
  if (p.review && thread.messages.some(message => message.proposal === p.review)) p.review = undefined
  if (p.currentThread === id) createThread(p)
}
export function closeThread(p: Project, id: number, remove = false) {
  const index = p.chatTabs.indexOf(id)
  if (index >= 0) p.chatTabs.splice(index, 1)
  const t = p.threads[id]
  if (id === p.currentThread) {
    if (!p.chatTabs.length && !remove && emptyThread(t)) {
      selectThread(p, id)
      return
    }
    if (!p.chatTabs.length) createThread(p)
    else selectThread(p, p.chatTabs[index] ?? p.chatTabs.at(-1)!)
  }
  if (remove || emptyThread(t)) {
    if (p.review && t.messages.some(m => m.proposal === p.review)) p.review = undefined
    p.threads.splice(id, 1)
    p.chatTabs = p.chatTabs.map(k => k > id ? k - 1 : k)
    if (p.currentThread > id) p.currentThread--
  }
}

function initialize(memberId: string) {
  const projects = samples.map((info, i) => createProject(info, {}, i))
  const preset = { instructions: presetInstructions, resources: studioResources(true) }
  if (memberId === 'lin') {
    preset.resources.技能 = ['skill-summary']
    preset.resources.MCP = ['connection-demo-mcp-project-calendar']
    projects[0].agentResources.MCP = ['connection-demo-mcp-drawing']
    projects[0].agentResources.技能 = ['demo-skill-delivery-review']
  }
  return {
    settings: defaultSettings(), preset, projects,
    home: { query: '', order: 'recent' as 'recent' | 'name' },
  }
}

export const useDevelopmentStore = defineStore('development', () => {
  const platform = usePlatformStore()
  const studios = reactive<Record<string, ReturnType<typeof initialize>>>({})
  function forMember(id: string) {
    if (!studios[id]) studios[id] = initialize(id)
    return studios[id]
  }
  function projects() { return forMember(platform.currentUser.id).projects }
  // 每位成员的项目由独立 ID 定位，根目录、草稿与保存记录只属于当前项目。
  function canAccess(project: Project) {
    return projects().includes(project)
  }
  function addProject(info: ProjectInfo, location: SourceLocation = {}) {
    validateInfo(info)
    const list = projects()
    if (list.some(item => item.name === info.name)) throw Error('项目名称已存在。')
    const project = createProject(info, location, -1, forMember(platform.currentUser.id).settings.layout)
    list.push(project)
    return project
  }
  function enter(project: Project) {
    if (!canAccess(project)) throw Error('项目不存在或无权访问。')
    project.lastOpened = Date.now()
  }
  function save(project: Project, only?: string, entry?: ProjectInfo['type']) {
    if (!canAccess(project)) throw Error('当前项目已不可用。')
    const manifestPath = 'manifest.json'
    const source = { ...project.source }
    if (entry) {
      const info = inspectFiles(source)
      if (info.bundle !== project.bundle || info.type !== project.type) throw Error('清单与项目不一致，请先核对 manifest.json。')
      if (info.type !== entry) {
        const manifest = JSON.parse(source[manifestPath])
        if (entry === 'draft') delete manifest.type
        else manifest.type = entry
        source[manifestPath] = JSON.stringify(manifest, null, 2)
      }
    }
    const dirty = (only ? [only] : Object.keys(source)).filter(key => source[key] !== project.saved[key])
    if (dirty.some(key => !validProjectPath(key))) throw Error('只能修改当前项目目录内的文件。')
    for (const key of dirty) {
      if (!Object.hasOwn(source, key)) throw Error('文件已移动或删除。')
      project.source[key] = source[key]
      project.history.unshift({ path: key, time: Date.now(), before: project.saved[key] ?? '', after: source[key] })
      if (project.history.length > 40) project.history.pop()
      project.saved[key] = source[key]
    }
    if (entry) {
      project.source[manifestPath] = source[manifestPath]
      project.debugger.entry = undefined
    }
  }
  function bundleVersions(project: Project) {
    return projects().filter(item => item.bundle === project.bundle).flatMap(item => item.releases)
  }
  async function createVersion(project: Project, entry: PluginType, version: string, note: string) {
    const { buildOfflinePackage } = await import('@/studioOffline')
    if (!canAccess(project)) throw Error('当前项目已不可用。')
    const reason = versionIssue(version, latestVersion(bundleVersions(project)))
    if (reason) throw Error(reason)
    const issue = projectIssues(project.source)[0]
    if (issue) throw Error(issue.path + ' · ' + issue.reason)
    const release = makeRelease(project, project, entry, version, note, platform.currentUser.name)
    // 构建失败时不占用版本号，也不回写开发中的清单。
    buildOfflinePackage(release.snapshot)
    // 只回写版本号，版本选择的入口不改变开发中的项目配置。
    const manifest = JSON.parse(project.source['manifest.json'])
    project.source['manifest.json'] = JSON.stringify({ ...manifest, version }, null, 2)
    if (Object.hasOwn(release.snapshot.source, 'package.json')) project.source['package.json'] = release.snapshot.source['package.json']
    save(project)
    project.version = version
    project.releases.unshift(release)
    project.output.push('❯ 创建版本 v' + version, ...release.snapshot.logs)
  }
  function submitVersion(project: Project, release: StudioRelease) {
    if (!canAccess(project) || !project.releases.includes(release)) throw Error('此版本已不可用。')
    const reason = submissionIssue(release, bundleVersions(project))
    if (reason) throw Error(reason)
    release.status = '已提交'
    release.submittedAt = Date.now()
    project.output.push('✓  已记录 v' + release.snapshot.version + ' 的提交')
  }
  return { studios, forMember, canAccess, enter, save, addProject, bundleVersions, createVersion, submitVersion }
})
