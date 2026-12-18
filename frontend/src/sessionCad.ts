import { markRaw } from 'vue'
import { getBounds, parseDrawing, sampleDxf, type DrawingEntity } from '@/components/etDrawing'
import { cadExtensionId, cadSampleName } from '@/stores/sessionExtensionSample'
import { extensionToolId } from '@/toolCatalog'
import { extensionOperations } from '@/stores/toolCatalogSample'
import type { DirectoryFile } from '@/workspaceDirectory'

export interface CadDrawing {
  name: string
  fileId?: string
  source: string
  version: number
  geometry: ReturnType<typeof parseDrawing>
  selection: DrawingEntity[]
  hidden: string[]
  output?: { name: string; content: string; savedId?: string }
}

export function readCad(file?: DirectoryFile, version = 1): CadDrawing {
  // Workspace uploads retain the original bytes. Only decode the working copy for preview.
  const source = file ? file.dataUrl || file.content : sampleDxf()
  let text = source
  if (file?.dataUrl) {
    const data = atob(file.dataUrl.split(',')[1] ?? '')
    text = new TextDecoder().decode(Uint8Array.from(data, char => char.charCodeAt(0)))
  }
  const geometry = parseDrawing(text, true)
  geometry.entities.forEach(entity => markRaw(entity))
  return { name: file?.name ?? cadSampleName, fileId: file?.id, source, version,
    geometry: markRaw(geometry), selection: [], hidden: [] }
}

export function currentCad(drawing: CadDrawing, files: DirectoryFile[]) {
  return !drawing.fileId || files.some(item => item.id === drawing.fileId && (item.dataUrl || item.content) === drawing.source && item.name === drawing.name)
}

export function drawingSummary(entities: DrawingEntity[]) {
  const bounds = getBounds(entities)
  const width = Number((bounds.right - bounds.left).toFixed(2))
  const height = Number((bounds.top - bounds.bottom).toFixed(2))
  const layers = new Set(entities.map(item => item.layer))
  const circles = entities.filter(item => item.type === 'CIRCLE').length
  return `${entities.length} 个图元，${layers.size} 个图层，范围 ${width} × ${height} 图纸单位${circles ? '，含 ' + circles + ' 个圆' : ''}`
}

// Export the original entity group codes, preserving arcs and circles instead of the canvas polylines.
export function splitCad(drawing: CadDrawing, entities: DrawingEntity[]) {
  const content = ['0', 'SECTION', '2', 'ENTITIES', ...entities.map(item => item.dxf), '0', 'ENDSEC', '0', 'EOF', ''].join('\n')
  return { name: drawing.name.replace(/\.dxf$/i, '') + '-拆分.dxf', content }
}

interface CadRequest {
  prompt: string
  host: 'local' | 'remote' | 'unavailable'
  disabledExtensionToolIds?: string[]
  current?: CadDrawing
  files: DirectoryFile[]
  references: string[]
  canWrite: boolean
  open: (drawing: CadDrawing) => void
}

export function cadReply({ prompt, host, current, files, references, canWrite, open, disabledExtensionToolIds }: CadRequest) {
  const drawings = files.filter(file => /\.dxf$/i.test(file.name))
  const mentioned = drawings.filter(file => prompt.toLowerCase().includes(file.name.toLowerCase()))
  const referenced = drawings.filter(file => references.includes(file.id))
  const explicit = referenced.length ? referenced : mentioned
  const wantsSelection = /选中|选区|框选|所选/.test(prompt)
  const wantsExport = /拆分|拆图|导出|另存/.test(prompt)
  const wantsSample = /示例|样图|简单的?\s*(DXF|图纸)/i.test(prompt)
  const wantsOpen = /打开|查看|加载|展示/.test(prompt)
  if (!explicit.length && !/CAD|DXF|DWG|拆图/i.test(prompt)
    && !(current && (wantsSelection || /图纸|图元|图层/.test(prompt)))
    && !(wantsSelection && /图纸|图元|选区|零件/.test(prompt))
    && !((wantsOpen || wantsExport) && /图纸|样图/.test(prompt))) return
  if (/\bDWG\b/i.test(prompt) && !/DXF/i.test(prompt)) return { text: '当前查看器支持文本 DXF，请先将 DWG 另存为 DXF。' }
  if (host === 'unavailable') return { text: '当前助理所在的运行环境未开启「CAD 图纸」，无法调用看图和拆图工具。' }
  if (host === 'remote' && wantsSelection) return { text: '当前助理无法读取你侧栏中的选区。请指定工作目录中的 DXF 文件和图元编号，例如“导出 demo-panel.dxf 的图元 1、2”。' }
  if (explicit.length > 1) return { text: '找到多份图纸，请用 @ 引用需要处理的一份 DXF 文件。' }
  if (!explicit.length && /[\w\u4e00-\u9fff.-]+\.dxf/i.test(prompt) && !wantsSample) {
    return { text: '当前工作目录中未找到指定图纸，请通过 @ 引用可访问的 DXF 文件。' }
  }
  if (host === 'remote' && !explicit.length) return { text: '请提供当前工作目录中的 DXF 文件名或用 @ 引用文件。此助理无法直接读取你的侧栏。' }
  const file = explicit[0] ?? (wantsSample ? drawings.find(file => file.name === cadSampleName)
    : !current && drawings.length === 1 ? drawings[0] : undefined)
  const ids = prompt.match(/图元(?:编号)?\s*([\d、,， ]+)/)?.[1]?.trim().split(/[、,， ]+/).map(Number)
  const whole = /整图|全图|全部/.test(prompt)
  const loadFile = (file || wantsSample) && (!current || current.fileId !== file?.id || !currentCad(current, files))
  const required = new Set(['cad_read_entities'])
  if (wantsOpen || loadFile) required.add('cad_open')
  if (wantsSelection || (!ids && !whole && !loadFile && current?.selection.length)) required.add('cad_get_selection')
  if (/拆分|拆图/.test(prompt) || (wantsExport && !whole)) required.add('cad_split')
  if (wantsExport) required.add('cad_export')
  const blocked = extensionOperations[cadExtensionId].find(([key]) =>
    required.has(key) && disabledExtensionToolIds?.includes(extensionToolId(cadExtensionId, key)))
  if (blocked) return { text: `当前助理已关闭「${blocked[1]}」，无法执行此操作。` }
  let drawing = current
  if (loadFile) {
    try { drawing = readCad(file, current && current.fileId === file?.id ? current.version + 1 : 1) }
    catch (error) { return { text: (error as Error).message } }
  }
  if (!drawing || !currentCad(drawing, files)) return { text: '请先在「CAD 图纸」中打开图纸，或用 @ 引用当前工作目录中的 DXF 文件。' }
  if (drawing !== current && current?.output && !current.output.savedId) {
    return { text: '当前图纸有未保存的拆分结果，请先在右侧栏保存或放弃，再打开其他图纸。' }
  }
  if (host === 'local' && (drawing !== current || wantsOpen)) open(drawing)
  const entities = drawing.geometry.entities
  const selected = ids ? entities.filter((_, i) => ids.includes(i + 1)) : whole ? [] : drawing.selection
  if (ids?.some(id => !entities[id - 1])) return { text: `图元编号超出范围，请使用 1 至 ${entities.length} 的编号。` }
  if (wantsSelection && !selected.length) return { text: '当前图纸还没有选区，请先拖动框选要处理的图元。' }
  const scope = selected.length ? selected : entities
  const summary = `「${drawing.name}」${selected.length ? '选区' : '全图'}有 ${drawingSummary(scope)}。`
  if (wantsExport) {
    if (!canWrite) return { text: summary + '当前会话没有写入权限，无法导出。' }
    if (!selected.length && !whole) return { text: summary + '请指定要导出的图元编号或图纸范围。' }
    const output = splitCad(drawing, scope)
    return { text: summary + '已生成 DXF 文件，可保存到当前工作目录。', artifactName: output.name, artifactContent: output.content }
  }
  const location = wantsOpen && host === 'local' ? '已在右侧「CAD 图纸」中打开。' : ''
  return { text: location + summary + '图层包括 ' + [...new Set(scope.map(item => item.layer))].slice(0, 8).join('、') + '。' }
}
