import type { Project } from './stores/development'
import type { ProjectFiles } from './pluginProjects'
import { codingDiff } from './stores/codingWorkbench'
import { changeEntry } from './projectFiles'

export interface Snapshot {
  source: ProjectFiles
  binaries: Record<string, Uint8Array>
}
export interface Commit extends Snapshot {
  id: string
  message: string
  time: number
  author: string
}
export type Comparison = 'work' | 'index' | 'initial' | Commit
export type StudioTool = '文件' | '搜索' | '源代码管理' | '运行和调试'
export const studioTools: StudioTool[] = ['文件', '搜索', '源代码管理', '运行和调试']

const empty: Snapshot = { source: {}, binaries: {} }
const snapshot = (s: Snapshot): Snapshot => ({ source: { ...s.source }, binaries: { ...s.binaries } })
export function sourceControl(source: ProjectFiles, binaries: Snapshot['binaries'], bom: boolean, branch?: string) {
  const index = snapshot({ source, binaries })
  const commits: Commit[] = [{ ...snapshot(index), id: 'db3c901', author: '项目创建者', message: '初始化项目', time: Date.now() - 3 * 86400000 }]
  if (bom) {
    const first = commits[0].source
    delete first['tests/compare.test.ts']
    first['src/validate.ts'] = first['src/validate.ts'].replace(/  if \(rows[\s\S]+?\n  }/, '  // 待补充输入校验')
    commits.unshift({ ...snapshot(index), id: 'f2ac784', author: '林知远', message: '校验物料编码并补充对比测试', time: Date.now() - 7200000 })
  }
  return {
    branch: branch || (bom ? 'feature/bom' : 'main'), main: commits.at(-1)!, initial: commits[0], index, commits,
    comparison: 'work' as Comparison, message: '', tree: false, sortBy: '路径' as '路径' | '名称' | '状态',
    changesOpen: true, reviewOpen: true, historyOpen: true, detail: '', reviewBase: '当前变更',
  }
}

export function pathsBetween(before: Snapshot, after: Snapshot) {
  return [...new Set([...Object.keys(before.source), ...Object.keys(after.source)])]
    .filter(path => before.source[path] !== after.source[path] || before.binaries[path] !== after.binaries[path])
}
export const staged = (p: Project) => pathsBetween(p.scm.commits[0], p.scm.index)
export const unstaged = (p: Project) => pathsBetween(p.scm.index, p)
export const changedPaths = (p: Project) => [...new Set([...staged(p), ...unstaged(p)])]
export const status = (a: Snapshot, b: Snapshot, path: string) => !Object.hasOwn(a.source, path) ? 'A' : !Object.hasOwn(b.source, path) ? 'D' : 'M'
export function compare(p: Project, scope: Comparison): [Snapshot, Snapshot] {
  const { commits, index } = p.scm
  if (scope === 'index') return [commits[0], index]
  if (scope === 'work') return [index, p]
  if (scope === 'initial') return [p.scm.initial, p]
  return [commits[commits.findIndex(c => c.id === scope.id) + 1] ?? empty, scope]
}

// 暂存区只复制当时的内容，后续编辑保留在工作树。
function replaceFile(target: Snapshot, from: Snapshot, path: string) {
  if (Object.hasOwn(from.source, path)) target.source[path] = from.source[path]
  else delete target.source[path]
  if (from.binaries[path]) target.binaries[path] = from.binaries[path]
  else delete target.binaries[path]
}
export function stage(p: Project, files: string[], undo = false) {
  for (const path of files) replaceFile(p.scm.index, undo ? p.scm.commits[0] : p, path)
}
export function discard(p: Project, files: string[]) {
  for (const path of files) {
    if (!Object.hasOwn(p.scm.index.source, path)) changeEntry(p, path, '')
    else {
      replaceFile(p, p.scm.index, path)
      p.saved[path] = p.source[path]
    }
  }
}
export function commitChanges(p: Project, author: string) {
  const { index, commits, message } = p.scm
  const paths = staged(p)
  if (!paths.length || !message.trim()) return
  for (const path of paths) {
    if (p.source[path] === index.source[path] && Object.hasOwn(p.source, path)) p.saved[path] = index.source[path]
  }
  commits.unshift({ ...snapshot(index), author, time: Date.now(), message: message.trim(),
    id: Math.random().toString(16).slice(2, 9) })
  // 提交后已暂存的差异已清空，已打开的差异页继续展示这次提交的快照。
  if (!p.review && paths.includes(p.diffFile) && (p.scm.comparison === 'index'
    || (p.scm.comparison === 'work' && !unstaged(p).includes(p.diffFile)))) p.scm.comparison = commits[0]
  p.scm.message = ''
  p.scm.detail = commits[0].id
  p.scm.historyOpen = true
}

export function fileDiff(before: string | undefined, after: string | undefined) {
  const lines = codingDiff(before ?? '', after ?? '')
  const starts: number[] = []
  const blocks = lines.map((line, i) => {
    if (line.kind === 'same') return -1
    if (!i || lines[i - 1].kind === 'same') starts.push(i)
    return starts.length - 1
  })
  function merge(block: number, accept: boolean) {
    return lines.filter((line, i) => {
      if (line.kind === 'same') return true
      const takeNew = blocks[i] === block ? accept : !accept
      return line.kind === (takeNew ? 'added' : 'removed')
    }).map(line => line.text).join('\n')
  }
  return { lines, blocks, starts, merge }
}
