
// 按物料编码匹配，版本间只改一个字段，方便对照调试记录。
const parts = [
  ['SP-1001', '主轴箱体', '材质', 'HT250', 'HT300', 'HT300'],
  ['BR-2014', '角接触球轴承', '数量', '2 件', '4 件', '4 件'],
  ['SL-3021', '主轴密封圈', '规格', 'Ø65 × 3 mm', 'Ø65 × 4 mm', 'Ø65 × 4 mm'],
  ['FT-4012', '防松垫圈', '数量', '', '8 件', '12 件'],
  ['SN-5006', '温度传感器', '规格', '', 'PT100', 'PT1000'],
  ['CV-1062', '后端防尘盖', '数量', '1 件', '', ''],
  ['BL-2220', '内六角螺钉', '数量', '8 件', '8 件', '12 件'],
  ['SH-1203', '主轴', '材质', '40Cr', '40Cr', '40Cr'],
  ['SP-1003', '压紧螺母', '数量', '2 件', '2 件', '2 件'],
  ['CL-6011', '冷却喷嘴', '数量', '4 件', '4 件', '4 件'],
] as const

export const files = [
  ...['A', 'B', 'C'].map((revision, i) => ({
    name: `主轴总成_Rev.${revision}.xlsx`, count: parts.filter(row => row[3 + i]).length, invalid: false,
  })),
  { name: '主轴总成_缺少编码.xlsx', count: 9, invalid: true },
]
export const version = 'v1.3.0'
export const defaultDisplay = { title: 'BOM 对比', summary: false, compact: false, allowExport: true, compareLabel: '开始对比' }
export type BomDisplay = typeof defaultDisplay
export const tabs = ['控制台', '工具调用', '接口请求', '异常'] as const
export type LogTab = typeof tabs[number]
export interface LogEntry {
  tab: LogTab
  time: string
  message: string
  source: string
  detail: Record<string, unknown>
}
export type Change = '修改' | '新增' | '删除'

function compare(base: number, target: number) {
  return parts.flatMap(([code, name, field, ...values]) => {
    const from = values[base]
    const to = values[target]
    const type: Change = !from ? '新增' : !to ? '删除' : '修改'
    return from === to ? [] : [{ code, name, type, field, from, to }]
  })
}
export type Difference = ReturnType<typeof compare>[number]

export function newBomSession(debugging = false) {
  const session = {
    display: { ...defaultDisplay }, plugin: 'bom-compare', version,
    base: 0, target: 1, filter: '全部' as Change | '全部', query: '',
    debugging, panel: 'open' as 'open' | 'collapsed' | 'full',
    tab: '控制台' as LogTab, logs: [] as LogEntry[], result: null as Difference[] | null, error: '',
  }
  if (debugging) startDebug(session)
  runComparison(session)
  return session
}
export type PreviewSession = ReturnType<typeof newBomSession>

function log(session: PreviewSession, tab: LogTab, message: string, source: string, detail: LogEntry['detail']) {
  if (!session.debugging) return
  const time = new Date().toTimeString().slice(0, 8)
  session.logs.push({ tab, time, message, source, detail })
  if (session.logs.length > 200) session.logs.shift()
}

export function startDebug(session: PreviewSession, reload = false) {
  session.debugging = true
  session.panel = 'open'
  session.tab = '控制台'
  log(session, '控制台', `${session.display.title} ${session.version} 已${reload ? '重新' : ''}加载到个人 dsh`, 'index.ts:18',
    { plugin: session.plugin, version: session.version, runtime: '个人 dsh' })
  log(session, '控制台', '工作台工具 compare_bom 注册成功', 'tools.ts:26', { tool: 'compare_bom', scope: '当前工作台' })
}

export function clearResult(session: PreviewSession) {
  session.result = null
  session.error = ''
  session.filter = '全部'
  session.query = ''
}

export function runComparison(session: PreviewSession) {
  clearResult(session)
  const { base, target } = session
  const input = { base: files[base].name, target: files[target].name }
  for (const id of [base, target]) {
    const { name, count, invalid } = files[id]
    log(session, '接口请求', `读取 ${name} · ${count} 项物料`, 'reader.ts:32',
      { method: 'GET', path: '/bom/' + name, status: 200, rows: count, columns: invalid ? ['物料名称', '数量'] : ['物料编码', '物料名称', '数量', '材质', '规格'] })
  }
  const missing = [base, target].find(id => files[id].invalid)
  if (missing !== undefined) {
    session.error = `${files[missing].name} 缺少「物料编码」列，请更换清单后重新对比。`
    log(session, '工具调用', 'compare_bom 校验失败', 'tools.ts:41', { input, error: 'MISSING_PART_CODE' })
    log(session, '异常', session.error, 'validate.ts:17', { error: 'MISSING_PART_CODE', file: files[missing].name, stack: ['validate.ts:17', 'tools.ts:41'] })
    if (session.debugging) {
      session.tab = '异常'
      session.panel = 'open'
    }
    return
  }
  session.result = compare(base, target)
  log(session, '工具调用', `compare_bom 对比完成，发现 ${session.result.length} 项差异`, 'compare.ts:86',
    { input, output: session.result })
  if (session.tab === '异常') session.tab = '控制台'
}
