import { FolderCode } from 'lucide-vue-next'
import { resourceIcons } from './resourceNavigation'
import { validWorkspaceEntryName } from './workspaceDirectory'
import { isWorkspaceTextFileName, workspaceFileSizeLimit, workspaceTotalSizeLimit } from './workspaceTextFiles'

export const pluginTypes = {
  draft: { name: '未配置', icon: FolderCode, hint: '输入一段内容，查看运行结果', label: '运行', example: '我的插件' },
  workbench: { name: '工作台', icon: resourceIcons.工作台, hint: '提供独立的业务操作界面', label: '开始处理', example: '工艺编制' },
  session: { name: '会话扩展', icon: resourceIcons.会话扩展, hint: '在会话中增加功能或侧栏', label: '添加批注', example: '图纸批注' },
  resource: { name: '资源扩展', icon: resourceIcons.能力扩展, hint: '扩展资源目录与助理配置', label: '检索', example: '工艺知识' },
  connector: { name: '连接器', icon: resourceIcons.连接器, hint: '连接企业系统和外部服务', label: '测试连接', example: 'ERP 查询' },
  tool: { name: '工具', icon: resourceIcons.工具, hint: '供助理调用的独立能力', label: '测试工具', example: '单位换算' },
} as const
export type PluginType = Exclude<keyof typeof pluginTypes, 'draft'>
export const typeKeys = ['tool', 'connector', 'workbench', 'resource', 'session'] as const satisfies readonly PluginType[]
export interface ProjectInfo {
  name: string
  bundle: string
  type: PluginType | 'draft'
  tags?: string[]
  description: string
  bom: boolean
}
export const samples: ProjectInfo[] = [
  { name: 'BOM 对比', bundle: 'bom-compare', type: 'workbench', description: '比较两版物料清单并汇总差异。', bom: true },
  { name: 'CAD 图纸批注', bundle: 'cad-annotation', type: 'session', description: '在会话中标记图纸并添加批注。', bom: false },
  { name: '工艺知识引擎', bundle: 'process-knowledge', type: 'resource', description: '检索工艺规范与作业指导书。', bom: false },
  { name: 'ERP 数据查询', bundle: 'erp-connector', type: 'connector', description: '验证连接并查询物料信息。', bom: false },
  { name: '工程单位换算', bundle: 'unit-converter', type: 'tool', description: '将长度从毫米换算为米。', bom: false },
]
export const projectLink = (id: string) => ({ name: 'development-project', params: { projectId: id } })
export const debugLink = (id: string) => id === 'bom-compare'
  ? { name: 'bom-preview' } : { name: 'project-debug', params: { projectId: id } }
export const bundlePattern = /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/
export function validateInfo(info: ProjectInfo) {
  if (!info.name.trim() || info.name.length > 24) throw Error('项目名称需为 1 至 24 个字符。')
  if (!bundlePattern.test(info.bundle) || !validWorkspaceEntryName(info.bundle) || info.bundle.length > 64)
    throw Error('manifest.json 中的 id 格式无效，请检查源码。')
  if (info.type !== 'draft' && !typeKeys.includes(info.type)) throw Error('不支持此插件类型。')
}
export type ProjectFiles = Record<string, string>
export interface SourceLocation {
  folders?: string[]
  binaries?: Record<string, Uint8Array>
  source?: ProjectFiles
  repository?: { url: string; branch: string }
}
export function inspectFiles(source: ProjectFiles): ProjectInfo {
  if (!source['manifest.json']) throw Error('项目根目录缺少 manifest.json。')
  let manifest
  try { manifest = JSON.parse(source['manifest.json']) } catch { throw Error('manifest.json 不是有效的 JSON。') }
  if (typeof manifest?.name !== 'string' || typeof manifest.id !== 'string')
    throw Error('manifest.json 缺少有效的 name 或 id。')
  if (manifest.type !== undefined && !typeKeys.includes(manifest.type))
    throw Error('manifest.json 中的 type 不是支持的插件类型。')
  if (manifest.tags !== undefined && (!Array.isArray(manifest.tags) || !manifest.tags.every((tag: unknown) => typeof tag === 'string')))
    throw Error('manifest.json 中的 tags 应为字符串数组。')
  if (!Object.hasOwn(source, manifest.entry || 'src/index.ts')) throw Error('找不到清单中声明的入口文件。')
  const info = { name: manifest.name.trim(), bundle: manifest.id, type: manifest.type ?? 'draft', tags: manifest.tags,
    description: String(manifest.description || ''), bom: manifest.type === 'workbench' && !!source['src/compare.ts'] }
  validateInfo(info)
  return info
}

export function suggestedProjectName(base: string, projects: { name: string }[]) {
  let name = base.slice(0, 24)
  for (let i = 1; projects.some(p => p.name === name); i++) {
    const suffix = i === 1 ? ' 副本' : ' 副本 ' + i
    name = base.slice(0, 24 - suffix.length).trimEnd() + suffix
  }
  return name
}

export function projectFileName(name: string) {
  const safe = name.replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g, '-').replace(/[.\s]+$/, '')
  return validProjectPath(safe) && includeInPackage(safe) ? safe : 'project'
}

export function validProjectPath(path: string) {
  return path.split('/').every(part => validWorkspaceEntryName(part) && part === part.trim()
    && !Object.hasOwn(Object.prototype, part) && part !== 'prototype')
}

export function includeInPackage(path: string) {
  return path.split('/').every(part => !['node_modules', '.git', '.cache', '.DS_Store', '__MACOSX', 'dist'].includes(part)
    && (!/^\.env($|\.)/i.test(part) || part === '.env.example'))
}

export function decodeProjectFile(name: string, bytes: Uint8Array) {
  if (!isWorkspaceTextFileName(name) && (bytes.includes(0) || /\.(png|jpe?g|gif|webp|ico|pdf|zip|woff2?|xlsx?|docx?|pptx?)$/i.test(name)))
    return { text: '', binary: bytes }
  try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) } }
  catch {
    if (isWorkspaceTextFileName(name)) throw Error(name + ' 需要使用 UTF-8 编码。')
    return { text: '', binary: bytes }
  }
}

export async function readSourceZip(file: File) {
  if (file.size > workspaceTotalSizeLimit) throw Error('源码压缩包不能超过 2 MB。')
  const { unzipSync } = await import('fflate')
  let total = 0
  const names = new Set<string>()
  const directories = new Set<string>()
  const filePaths = new Set<string>()
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: entry => {
    const path = entry.name.replace(/\/$/, '')
    if (!includeInPackage(path)) return false
    if (!validProjectPath(path)) throw Error('压缩包包含无效路径。')
    total += entry.originalSize
    if (names.has(path)) throw Error('压缩包中存在同名文件或文件夹。')
    names.add(path)
    if (!entry.name.endsWith('/')) filePaths.add(path)
    const parts = path.split('/')
    for (let i = 1; i < parts.length; i++) directories.add(parts.slice(0, i).join('/'))
    if (entry.originalSize > workspaceFileSizeLimit || total > workspaceTotalSizeLimit || names.size > 200)
      throw Error('请使用 200 项以内、单个文件不超过 1 MB、总计不超过 2 MB 的源码包。')
    return true
  } })
  if ([...filePaths].some(path => directories.has(path))) throw Error('压缩包中的文件与目录路径冲突。')
  const manifests = Object.keys(entries).filter(path => /(^|\/)manifest\.json$/.test(path))
  if (!manifests.length) throw Error('没有找到 manifest.json，请选择插件源码包。')
  const root = entries['manifest.json'] ? '' : manifests[0].slice(0, -'manifest.json'.length)
  if (manifests.some(path => !path.startsWith(root))) throw Error('请选择只包含一个插件项目的压缩包。')
  const source: ProjectFiles = {}
  const binaries: Record<string, Uint8Array> = {}
  const folders: string[] = []
  for (const [path, bytes] of Object.entries(entries)) {
    if (!path.startsWith(root) || path === root) continue
    const name = path.slice(root.length)
    if (name.endsWith('/')) { folders.push(name.slice(0, -1)); continue }
    const file = decodeProjectFile(name, bytes)
    source[name] = file.text
    if (file.binary) binaries[name] = file.binary
  }
  return { source, folders, binaries, info: inspectFiles(source) }
}

export function downloadProjectFile(file: File) {
  const link = document.createElement('a')
  link.download = file.name
  link.href = URL.createObjectURL(file)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export async function packageProject(project: { name: string; source: ProjectFiles; binaries: Record<string, Uint8Array>; folders: string[] }) {
  const { zipSync, strToU8 } = await import('fflate')
  const folder = projectFileName(project.name)
  const entries: Record<string, Uint8Array> = {}
  for (const path of project.folders) {
    if (includeInPackage(path)) entries[folder + '/' + path + '/'] = new Uint8Array()
  }
  for (const [path, text] of Object.entries(project.source)) {
    if (includeInPackage(path)) entries[folder + '/' + path] = project.binaries[path] ?? strToU8(text)
  }
  return new File([new Uint8Array(zipSync(entries))], folder + '.zip', { type: 'application/zip' })
}
