import { pluginTypes, type PluginType } from './pluginProjects'
import type { Project } from './stores/development'
import type { LogTab } from './stores/bomPreview'
import { makeId } from './stores/platform'

// 开发版只保存在当前项目。测试助理、服务和文件均为独立的演示数据。
export const destinations = {
  tool: { mount: '资源库 / 工具 / 独立工具', targets: ['直接测试', '测试会话'] },
  connector: { mount: '资源库 / 连接器', targets: ['ERP 物料服务', '模拟认证失效'] },
  workbench: { mount: '工作区 / 工作台', targets: ['主轴总成 · A 与 B 版', '主轴总成 · B 与 C 版'] },
  resource: { mount: '资源库 / 资源目录、测试助理', targets: ['全部工艺资料', '作业指导书'] },
  session: { mount: '工作区 / 新建会话 / 右侧多功能栏', targets: ['主轴零件图 A-102', '主轴零件图 A-103'] },
}
export function targetOptions(p: Project, type: PluginType) {
  if (type === 'workbench' && !p.bom) return ['主轴总成工艺检查', '物料清单复核']
  return destinations[type].targets
}
export function targetFor(p: Project, type: PluginType, selected: string) {
  const options = targetOptions(p,type)
  return options.includes(selected) ? selected : options[0]
}
export const folderLink = (type: Project['type']) => type === 'connector'
  ? { name: 'asset-connectors' } : type === 'tool'
    ? { name: 'asset-resources', query: { type: '工具' } }
    : { name: 'asset-extensions', query: { tab: type } }
export function createRuntime() {
  return {
    toolbarPosition: undefined as { left: number; top: number } | undefined,
    enabled: true, target: '', length: '3500', converted: '', service: 'ERP 物料服务',
    connected: false, authError: false, code: 'SP-1001', answer: '', failed: false,
    filter: '', scope: '全部工艺资料', referenced: true, selected: 0,
    docs: [
      { title: '主轴加工规范', kind: '工艺规程', number: 'GY-021', text: '按毛坯、粗加工、精加工三个阶段记录工序。精加工完成后，将检测记录关联到对应零件图。' },
      { title: '精密加工参数表', kind: '参数表', number: 'GY-032', text: '按物料编码核对材料、工艺版本与设备编号。变更工艺参数时保留原始记录，注明变更原因。' },
      { title: '装配作业指导书', kind: '作业指导书', number: 'ZY-106', text: '主轴装配前核对零件清单和图纸版本。记录轴承批次、装配日期及复核人。' },
    ],
    thread: [] as { request:string; result:string }[], message: '',
    draftId: '', chatId: '',
    point: 0, note: '', notes: [] as { point:number; text:string }[],
  }
}
export function isTestChat(p: Project, view: unknown) {
  return ['tool','connector','resource'].includes(p.debugType)
    && (view === 'chat' || (!view && p.runtime.target === '测试会话'))
}
export function record(p: Project, tab: LogTab, message: string, detail: Record<string,unknown> = {}) {
  p.debug.logs.push({ tab, message, source: pluginTypes[p.debugType].name,
    time: new Date().toTimeString().slice(0,8), detail: { 模式: '本地模拟', 调试目标: p.runtime.target, ...detail } })
  if (p.debug.logs.length > 200) p.debug.logs.shift()
}
export const drawingPoints = ['轴颈','轴肩','键槽']
export function drawingReply(project: Project, chatId: string, prompt: string) {
  const r = project.runtime
  if (!project.running || !project.debug.debugging || project.debugger.paused || !r.enabled || r.chatId !== chatId) return
  if (!/(汇总|查看|总结|列出|读取|有哪些).*(图纸)?(批注|标注)|(批注|标注).*(汇总|有哪些)/.test(prompt)) return
  record(project,'工具调用','读取图纸批注',{图纸:r.target, 数量:r.notes.length})
  return { text: r.notes.length ? r.notes.map(n => drawingPoints[n.point]+' · '+n.text).join('\n')
    : '目前没有批注。请在右侧图纸上选择标记点并填写批注。' }
}
export function loadRuntime(p: Project) {
  const type = p.debugType
  if (type === 'draft') return
  const target = targetFor(p,type,p.debugger.target)
  const r = p.runtime = createRuntime()
  r.target = target
  if (type === 'session') r.draftId = makeId('debug-session')
  if (type === 'resource') r.scope = target
  if (type === 'connector') r.authError = target === destinations.connector.targets[1]
  if (type === 'workbench' && !p.bom) r.code = target
  if (p.debuggingBom) {
    const base = destinations.workbench.targets.indexOf(target)
    if (base !== p.debug.base || base + 1 !== p.debug.target) {
      p.debug.base = base
      p.debug.target = base + 1
      p.debug.result = null
      p.debug.error = ''
      p.debug.query = ''
      p.debug.filter = '全部'
    }
  }
  p.debug.panel = 'open'
  p.debug.tab = '控制台'
  if (!p.debuggingBom) record(p, '控制台', p.debug.plugin + ' ' + p.debug.version + ' 已加载到个人 dsh', { 挂载位置: destinations[type].mount })
}
export function stopRuntime(p: Project) {
  p.debugger.paused = p.running = p.debug.debugging = false
  record(p, '控制台', '已停止调试，已移除临时入口')
  p.runtime = createRuntime()
  p.output.push('已停止调试 ' + p.debug.version)
}
export function toMeters(p: Project, length: string) {
  const mm = Number(length)
  const valid = !!length.trim() && Number.isFinite(mm) && mm >= 0
  const result = valid ? mm + ' mm = ' + mm / 1000 + ' m' : '请输入非负的毫米数'
  record(p,valid ? '工具调用' : '异常',result,{ 工具:'toMeters', 入参:length })
  return result
}
export function connect(p: Project) {
  const r = p.runtime
  r.connected = !!r.service.trim() && !r.authError
  r.failed = !r.connected
  r.answer = !r.service.trim() ? '请填写服务名称' : r.authError ? '认证已失效，请切换到测试账号后重试。' : '连接成功，可查询物料。'
  record(p,r.connected ? '接口请求' : '异常',r.answer,{ 服务:r.service, 认证:r.authError ? '失效' : '测试账号' })
}
const materials: Record<string,string> = {
  'SP-1001':'主轴箱体 · HT300 · 库存 28 件', 'BR-2014':'角接触球轴承 · 库存 146 件', 'SH-1203':'主轴 · 40Cr · 库存 18 件',
}
export function queryERP(p: Project, input: string) {
  const code = input.trim().toUpperCase()
  const found = p.runtime.connected && Object.hasOwn(materials, code)
  const result = !p.runtime.connected ? '请先测试连接' : found ? code + ' · ' + materials[code] : '未找到该物料，请核对编码。'
  record(p,found ? '接口请求' : '异常',result,{ 服务:p.runtime.service, 物料编码:code })
  p.runtime.failed = !found
  return result
}
export function getDocuments(p: Project, query: string) {
  const r = p.runtime
  return r.docs.filter(doc => (r.scope === '全部工艺资料' || doc.kind === r.scope)
    && [doc.title,doc.kind,doc.number,doc.text].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
}
