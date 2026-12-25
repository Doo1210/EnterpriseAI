import type { Project } from '@/stores/development'
import { projectIssues } from '@/stores/development'
import { inspectFiles } from '@/pluginProjects'
import { pathsBetween } from '@/studioChanges'

export function reviewChanges(p: Project) {
  const base = p.scm.reviewBase === '当前变更' ? p.scm.commits[0] : p.scm.main
  const paths = pathsBetween(base, p)
  const findings: { path: string; line: number; title: string; tip: string }[] = []
  const add = (path: string, title: string, tip: string, line = 1) => findings.push({ path, title, tip, line })
  if (!paths.length) return { findings, paths }
  for (const issue of projectIssues(p.source)) {
    if (paths.includes(issue.path)) add(issue.path, '文件配置异常', issue.reason)
  }
  try {
    const info = inspectFiles(p.source)
    if (info.bundle !== p.bundle) add('manifest.json', '清单标识不一致', '请核对插件 id 与当前项目标识。')
  } catch (e) { add('manifest.json', '清单检查失败', (e as Error).message) }
  const json = (path: string) => { try { return JSON.parse(p.source[path]) ?? {} } catch { return {} } }
  const pkg = json('package.json')
  const manifest = json('manifest.json')
  const deps = { ...pkg.dependencies, ...pkg.devDependencies }
  for (const path of Object.keys(p.source)) {
    if (!/\.[cm]?[jt]sx?$/.test(path)) continue
    const code = p.source[path]
    const modified = paths.includes(path)
    if (modified && path === 'src/validate.ts' && code.includes('row.code') && !/new Set|重复/.test(code))
      add(path, '物料编码可能重复', '对比前检查重复编码，避免 Map 覆盖同编码物料。', 4)
    code.split('\n').forEach((text, i) => {
      const dep = text.match(/^\s*import\s+.*?from\s+['"]([^'"]+)['"]/)?.[1]
      if (dep?.startsWith('.')) {
        const root = path.split('/').slice(0, -1)
        for (const part of dep.split('/')) {
          if (part === '..') root.pop()
          else if (part !== '.') root.push(part)
        }
        const target = root.join('/')
        if (!['', '.ts', '.js', '/index.ts'].some(ext => Object.hasOwn(p.source, target + ext)))
          add(path, '找不到本地依赖', '检查 ' + dep + ' 的路径及文件名。', i + 1)
      } else if (dep && (modified || paths.includes('package.json')) && !dep.startsWith('node:')) {
        const name = dep.split('/').slice(0, dep.startsWith('@') ? 2 : 1).join('/')
        if (!Object.hasOwn(deps, name)) add(path, '缺少依赖声明', '在 package.json 中声明 ' + name + ' 及兼容版本。', i + 1)
      }
      if ((modified || paths.includes('manifest.json')) && /\bfetch\s*\(/.test(text) && !manifest.permissions?.includes?.('network'))
        add(path, '外部接口访问', '核对目标域名及网络权限，补充请求超时和失败处理。', i + 1)
      if (modified && /\b(TODO|FIXME)\b/.test(text)) add(path, '存在待处理标记', '确认此处实现完整，并补充相应用例。', i + 1)
    })
  }
  return { paths, findings }
}
