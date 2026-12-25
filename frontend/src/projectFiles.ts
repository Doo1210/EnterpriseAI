import type { Project } from '@/stores/development'
import { codingFileName, codingTree } from '@/stores/codingWorkbench'
import { decodeProjectFile, downloadProjectFile, validProjectPath } from '@/pluginProjects'
import { workspaceFileSizeLimit, workspaceTotalSizeLimit } from '@/workspaceTextFiles'

export const projectTree = (p: Project) => codingTree(Object.keys(p.source), new Set(), p.folders)
export const under = (path: string, root: string) => path === root || path.startsWith(root + '/')
export const relativeTo = (parent: string, name: string) => parent ? parent + '/' + name : name
export const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')))

function assertAvailable(project: Project, path: string) {
  if (!validProjectPath(path)) throw Error('请填写有效的项目相对路径，例如 src/utils.ts')
  for (const node of projectTree(project)) {
    if (node.path === path) throw Error('「' + path + '」已存在，请换一个名称。')
    if (!node.folder && under(path, node.path)) throw Error('「' + node.path + '」是文件，不能作为目录。')
  }
}
export function suggestCopy(p: Project, path: string, folder: boolean) {
  const taken = new Set(projectTree(p).map(node => node.path))
  const dot = path.lastIndexOf('.')
  const pos = !folder && dot > path.lastIndexOf('/') + 1 ? dot : path.length
  let next = path
  for (let i = 1; taken.has(next); i++)
    next = path.slice(0, pos) + ' 副本' + (i === 1 ? '' : ' ' + i) + path.slice(pos)
  return next
}

function reveal(p: Project, path: string) {
  p.closed = p.closed.filter(dir => !under(path, dir))
}
export function createEntry(p: Project, path: string, folder: boolean) {
  assertAvailable(p, path)
  if (folder) p.folders.push(path)
  else p.source[path] = p.saved[path] = ''
  reveal(p, path)
}

// 变更当前项目的路径和编辑状态。初始版本、提交快照和历史消息保持原样。
export function changeEntry(p: Project, from: string, to: string, copy = false) {
  if (!from || !projectTree(p).some(item => item.path === from)) throw Error('项目文件已不存在。')
  if (to) {
    if (under(to, from)) throw Error('目标路径不能是原路径或其子目录。')
    assertAvailable(p, to)
  }
  const matches = (path: string) => under(path, from)
  const next = (path: string) => matches(path) ? (to && to + path.slice(from.length)) : path
  const folders = projectTree(p).filter(item => item.folder).map(item => item.path)
  p.folders = copy ? [...folders, ...folders.filter(matches).map(next)] : folders.map(next).filter(Boolean)
  function update<T>(table: Record<string, T>) {
    for (const path of Object.keys(table).filter(matches)) {
      if (to) table[next(path)] = table[path]
      if (!copy) delete table[path]
    }
  }
  update(p.source)
  update(p.saved)
  update(p.binaries)
  if (!copy) {
    p.tabs = p.tabs.map(next).filter(Boolean)
    p.active = next(p.active) || p.tabs.at(-1) || ''
    p.closed = p.closed.map(next).filter(Boolean)
    p.history = p.history.filter(entry => next(entry.path)).map(entry => ({ ...entry, path: next(entry.path) }))
    p.debugger.breaks = p.debugger.breaks.map(b => ({ ...b, path: next(b.path) })).filter(b => b.path)
    if (matches(p.debugger.path)) {
      p.debugger.path = next(p.debugger.path)
      if (!p.debugger.path) p.debugger.paused = false
    }
    if (!p.review && to) p.diffFile = next(p.diffFile)
    for (const thread of p.threads) {
      thread.attachedIds = thread.attachedIds.flatMap(id => {
        if (!id.startsWith('source:')) return [id]
        const path = next(id.slice(7))
        return path ? ['source:' + path] : []
      })
      if (thread.context && matches(thread.context.path))
        thread.context = to ? { ...thread.context, path: next(thread.context.path) } : undefined
    }
  }
  if (to) reveal(p, to)
}

export async function addFiles(p: Project, parent: string, files: File[]) {
  if (files.some(file => file.size > workspaceFileSizeLimit) || files.reduce((n, f) => n + f.size, 0) > workspaceTotalSizeLimit)
    throw Error('单个文件不超过 1 MB，每次最多上传 2 MB。')
  const entries = await Promise.all(files.map(async file => ({
    path: relativeTo(parent, file.name), ...decodeProjectFile(file.name, new Uint8Array(await file.arrayBuffer())),
  })))
  if (parent && !projectTree(p).some(node => node.path === parent && node.folder)) throw Error('目标文件夹已不存在。')
  if (new Set(entries.map(entry => entry.path)).size !== entries.length) throw Error('所选文件中存在重名文件，请分别添加。')
  entries.forEach(entry => assertAvailable(p, entry.path))
  for (const { path, text, binary } of entries) {
    p.source[path] = p.saved[path] = text
    if (binary) p.binaries[path] = binary
  }
  reveal(p, parent)
}

export function downloadEntry(p: Project, path: string) {
  const bytes = p.binaries[path]
  downloadProjectFile(new File([bytes ? new Uint8Array(bytes) : p.source[path]], codingFileName(path)))
}
