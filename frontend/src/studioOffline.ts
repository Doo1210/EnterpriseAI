import { strToU8, zipSync } from 'fflate'
import ts from 'typescript'
import { pluginTypes, validProjectPath, type ProjectFiles } from '@/pluginProjects'
import { offlineFileName, type StudioRelease } from '@/studioReleases'

type Snapshot = StudioRelease['snapshot']
const archives = new WeakMap<Snapshot, File>()

// 仅解析项目内的相对引用。绝不从宿主文件系统或网络加载模块。
function localModule(source: ProjectFiles, from: string, request: string) {
  const parts = from.split('/').slice(0, -1)
  for (const part of request.split('/')) {
    if (part === '.') continue
    if (part === '..') {
      if (!parts.pop()) throw Error(from + ' 引用了项目外的文件。')
    } else parts.push(part)
  }
  const path = parts.join('/')
  const candidates = [path, path + '.ts', path + '.js', path + '.json', path + '/index.ts', path + '/index.js']
  if (path.endsWith('.js')) candidates.push(path.slice(0, -3) + '.ts')
  const resolved = candidates.find(file => Object.hasOwn(source, file))
  if (!resolved) throw Error(from + ' 找不到依赖 ' + request + '。')
  return resolved
}

// 从入口遍历转译后的引用，跳过仅类型导入、测试、未引用的业务文件和开发配置。
// 不执行项目代码或安装依赖。已生成的版本始终复用同一个文件。
export function buildOfflinePackage(snapshot: Snapshot) {
  const cached = archives.get(snapshot)
  if (cached) return cached
  const { source, artifact, name, type, bundle, version, tag, note, createdAt } = snapshot
  const entry = JSON.parse(source['manifest.json']).entry || 'src/index.ts'
  if (typeof entry !== 'string' || !/\.(ts|js)$/.test(entry)) throw Error('请在 manifest.json 指定 TS 或 JS 入口文件。')
  const files: Record<string, Uint8Array> = { 'bundle.json': strToU8(artifact) }
  const external = new Set<string>()
  const output = (path: string) => 'dist/' + path.replace(/\.ts$/, '.js')
  const modules = new Set<string>([entry])
  for (const path of modules) {
    if (!validProjectPath(path) || !/\.(ts|js|json)$/.test(path)
      || /(^|\/)(\.|tests?\/)|\.(d|test|spec)\.(ts|js)$/.test(path) || Object.hasOwn(snapshot.binaries, path))
      throw Error('离线构建仅支持项目内的 TS、JS 和 JSON 运行文件，请检查 ' + path + '。')
    const target = output(path)
    if (Object.hasOwn(files, target)) throw Error('构建产物路径重复，请检查 ' + path + '。')
    if (path.endsWith('.json')) {
      files[target] = strToU8(JSON.stringify(JSON.parse(source[path]), null, 2))
      continue
    }
    const result = ts.transpileModule(source[path], {
      fileName: path, reportDiagnostics: true,
      compilerOptions: {
        target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
        removeComments: true, rewriteRelativeImportExtensions: true, newLine: ts.NewLineKind.LineFeed,
      },
    })
    const error = result.diagnostics?.find(d => d.category === ts.DiagnosticCategory.Error)
    if (error) throw Error(path + ' 构建失败，' + ts.flattenDiagnosticMessageText(error.messageText, '\n'))
    files[target] = strToU8(result.outputText)
    for (const { fileName } of ts.preProcessFile(result.outputText, true, true).importedFiles) {
      if (/^\.{1,2}\//.test(fileName)) modules.add(localModule(source, path, fileName))
      else external.add(fileName)
    }
  }
  const metadata = {
    id: bundle, name, version, tag, type, entry: output(entry), module: 'commonjs',
    createdAt: new Date(createdAt).toISOString(), note, externalModules: [...external],
  }
  files['release.json'] = strToU8(JSON.stringify(metadata, null, 2))
  files['README.txt'] = strToU8([
    name + ' ' + tag + ' · ' + pluginTypes[type].name,
    note, '',
    '离线交付说明（交互原型）',
    '1. 解压 ZIP，保留 bundle.json、release.json 和 dist 目录。',
    '2. 在管理后台的「资产管理 → 插件管理」选择「导入插件」，上传 bundle.json 进行预检。',
    '3. 核对版本及插件依赖。外部服务、凭据与运行环境由接收方另行配置。',
    '运行入口为 ' + metadata.entry + '。外部模块未随包提供，详见 release.json。',
    '本包用于原型验证。后台仅模拟清单导入，尚未接入正式 dsh 安装与签名流程。',
  ].join('\r\n'))
  const bytes = zipSync(files, { mtime: new Date(createdAt) })
  const file = new File([new Uint8Array(bytes)], offlineFileName(snapshot), {
    type: 'application/zip', lastModified: createdAt,
  })
  archives.set(snapshot, file)
  return file
}
