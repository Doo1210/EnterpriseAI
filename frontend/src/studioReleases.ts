import { comparePluginVersions, readPluginPackage } from '@/pluginPackage'
import { includeInPackage, inspectFiles, pluginTypes, type PluginType, type ProjectInfo, type SourceLocation } from '@/pluginProjects'

const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

export function versionIssue(value: string, latest?: string) {
  if (!value || value.length > 32 || !versionPattern.test(value)) return '请输入三段数字，例如 1.0.0，各段不含前导零。'
  if (latest && comparePluginVersions(value, latest) <= 0) return '版本号必须高于 v' + latest + '，已有版本不可覆盖。'
  return ''
}

export function versionOptions(latest?: string) {
  if (!latest) return [{ label: '首个版本', value: '1.0.0' }]
  const [major, minor, patch] = latest.split('.').map(BigInt)
  return [
    { label: '修订', value: [major, minor, patch + 1n].join('.') },
    { label: '次版本', value: [major, minor + 1n, 0].join('.') },
    { label: '主版本', value: [major + 1n, 0, 0].join('.') },
  ]
}

export type ReleaseStatus = '未提交' | '已提交' | '已安装' | '历史版本'
type Content = Required<Pick<SourceLocation, 'source' | 'binaries' | 'folders'>>
type Snapshot = Content & {
  type: PluginType
  name: string
  description: string
  bom: boolean
  bundle: string
  version: string
  tag: string
  note: string
  author: string
  createdAt: number
  artifact: string
  logs: string[]
}
export interface StudioRelease {
  snapshot: Readonly<Snapshot>
  status: ReleaseStatus
  submittedAt?: number
}

export function offlineFileName({ bundle, tag }: Pick<Snapshot, 'bundle' | 'tag'>) {
  return bundle + '-' + tag + '.zip'
}

export function latestVersion(versions: StudioRelease[]) {
  return versions.reduce<string | undefined>((highest, { snapshot }) =>
    !highest || comparePluginVersions(snapshot.version, highest) > 0 ? snapshot.version : highest, undefined)
}

export function entryIssue(entry: PluginType, versions: StudioRelease[]) {
  const installed = versions.find(r => r.status === '已安装')?.snapshot.type
  return installed && installed !== entry
    ? '企业已安装的是「' + pluginTypes[installed].name + '」。更换类型后可调试，但无法提交为企业升级版本。'
    : ''
}

export function submissionIssue(release: StudioRelease, versions: StudioRelease[]) {
  if (release.status !== '未提交') return '此版本已提交。'
  const submitted = latestVersion(versions.filter(r => r.status !== '未提交'))
  if (submitted && comparePluginVersions(release.snapshot.version, submitted) <= 0)
    return '已有 v' + submitted + ' 提交记录，不能提交更低版本。'
  return entryIssue(release.snapshot.type, versions)
}

// 制作独立快照。只有提交状态可变，后续操作均读取这一份文件和清单。
export function makeRelease(info: ProjectInfo, content: Content, entry: PluginType,
  version: string, note: string, author: string, createdAt = Date.now()): StudioRelease {
  const source = Object.fromEntries(Object.entries(content.source).filter(([path]) => includeInPackage(path)))
  const binaries = Object.fromEntries(Object.entries(content.binaries)
    .filter(([path]) => path in source).map(([path, bytes]) => [path, bytes.slice()]))
  const folders = content.folders.filter(includeInPackage)
  const meta = inspectFiles(source)
  if (meta.bundle !== info.bundle) throw Error('插件标识已更改，请核对 manifest.json。')
  if (!note.trim()) throw Error('请填写更新说明。')
  const manifest = JSON.parse(source['manifest.json'])
  manifest.version = version
  manifest.type = entry
  source['manifest.json'] = JSON.stringify(manifest, null, 2)
  if (Object.hasOwn(source, 'package.json')) {
    const pkg = JSON.parse(source['package.json'])
    if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) throw Error('请检查 package.json 格式。')
    source['package.json'] = JSON.stringify({ ...pkg, version }, null, 2)
  }
  const { name, description, bundle, bom } = info
  const type = { workbench: '工作台', resource: '能力扩展', session: '会话扩展', connector: '连接器', tool: '工具' }[entry]
  const summary = description.trim().slice(0, 500) || name
  // 沿用平台的 Bundle 清单格式。此处不运行用户代码，也不调用管理后台。
  const artifact = JSON.stringify({
    format: 'ai-worker-plugin/v1', id: bundle, name, description: summary, version, deliveryType: 'Bundle',
    dependencies: manifest.dependencies ?? [],
    features: [{ id: bundle, type, name, description: summary }],
  }, null, 2)
  readPluginPackage(artifact)
  const tag = 'v' + version
  const logs = [
    '已校验 manifest.json 和插件入口 ' + (manifest.entry || 'src/index.ts'),
    '已记录 ' + Object.keys(source).length + ' 个项目文件，插件类型为' + pluginTypes[entry].name,
    '已校验 Bundle 清单和依赖声明格式',
    '已生成离线包 ' + offlineFileName({ bundle, tag }),
    '已固定版本标签 ' + tag,
  ]
  const snapshot = Object.freeze({
    version, tag, note: note.trim(), author, createdAt, name, description, bundle, bom: bom && entry === 'workbench',
    type: entry, source, folders, binaries, artifact, logs,
  })
  return { snapshot, status: '未提交' }
}

export function exampleReleases(info: ProjectInfo, content: Content, seed: number): StudioRelease[] {
  if (seed !== 0 && seed !== 1 || info.type === 'draft') return []
  const entry = info.type
  const example = (version: string, age: number, status: ReleaseStatus, note: string, config: object) => {
    const createdAt = Date.now() - age * 86400000
    const path = 'src/display.json'
    const source = { ...content.source, [path]: JSON.stringify({ ...JSON.parse(content.source[path]), ...config }, null, 2) }
    const item = makeRelease(info, { ...content, source }, entry, version, note, '林知远', createdAt)
    item.status = status
    if (status !== '未提交') item.submittedAt = createdAt + 1800000
    return item
  }
  return seed === 0 ? [
    example('1.3.0', 1, '未提交', '支持导出差异明细，便于线下复核物料变更。', {}),
    example('1.2.1', 5, '已安装', '调整对比按钮文案，优化清单选择流程。', { allowExport: false }),
    example('1.2.0', 12, '历史版本', '支持对比两版物料清单，标记新增、修改和删除。', { allowExport: false, compareLabel: '对比' }),
  ] : [example('1.0.0', 2, '已提交', '支持在会话中查看图纸并添加批注。', {})]
}
