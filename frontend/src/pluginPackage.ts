import { pluginPackageFeatureTypes, type PluginDeliveryType } from '@/stores/organizationAdminData'

export interface PackagePluginDependency {
  id: string
  versions?: string[]
}

export interface PluginPackageFeature {
  id: string
  type: typeof pluginPackageFeatureTypes[number]
  name: string
  description: string
  requires: string[]
  optional: string[]
}

export interface PluginPackage {
  format: 'ai-worker-plugin/v1'
  id: string
  name: string
  description: string
  deliveryType: PluginDeliveryType
  version: string
  dependencies: PackagePluginDependency[]
  features: PluginPackageFeature[]
}

const versionPattern = /^\d+\.\d+\.\d+$/
const idPattern = /^[a-z0-9][a-z0-9._-]{0,79}$/
const referencePattern = /^[a-z0-9][a-z0-9._:-]{0,179}$/
export const pluginPackageSizeLimit = 256 * 1024

function object(value: unknown, keys: string[], label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label}格式无效。`)
  const result = value as Record<string, unknown>
  if (Object.keys(result).some(key => !keys.includes(key))) throw new Error(`${label}包含不支持的字段。`)
  return result
}

function string(value: unknown, label: string, max: number, pattern?: RegExp) {
  const result = typeof value === 'string' ? value.trim() : ''
  if (!result || result.length > max || (pattern && !pattern.test(result))) throw new Error(`${label}缺失或格式不正确。`)
  return result
}

function list(value: unknown, label: string): unknown[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > 30) throw new Error(`${label}须为最多 30 项的列表。`)
  return value
}

function unique(values: string[], label: string) {
  if (new Set(values).size !== values.length) throw new Error(`${label}有重复标识。`)
  return values
}

export function dependencyDeclarations(value: unknown): PackagePluginDependency[] {
  const dependencies = list(value, '插件依赖').map(entry => {
    const item = object(entry, ['id', 'versions'], '插件依赖')
    const versions = unique(list(item.versions, '兼容版本').map(version => string(version, '兼容版本', 32, versionPattern)), '兼容版本')
    return { id: string(item.id, '依赖插件标识', 80, idPattern), ...(versions.length ? { versions } : {}) }
  })
  unique(dependencies.map(item => item.id), '插件依赖')
  return dependencies
}

export function readPluginPackage(text: string): PluginPackage {
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch { throw new Error('无法读取插件清单，请选择有效的 JSON 文件。') }
  const pack = object(parsed, ['format', 'id', 'name', 'description', 'deliveryType', 'version', 'dependencies', 'features'], '插件清单')
  if (pack.format !== 'ai-worker-plugin/v1') throw new Error('插件清单格式版本不受支持。')
  if (pack.deliveryType !== 'Plugin' && pack.deliveryType !== 'Bundle') throw new Error('交付类型须为 Plugin 或 Bundle。')
  const id = string(pack.id, '插件标识', 80, idPattern)
  const dependencies = dependencyDeclarations(pack.dependencies)
  if (dependencies.some(item => item.id === id)) throw new Error('插件不能依赖自身。')
  const features = list(pack.features, '包内功能').map((entry): PluginPackageFeature => {
    const item = object(entry, ['id', 'name', 'description', 'type', 'requires', 'optional'], '包内功能')
    const type = pluginPackageFeatureTypes.find(type => type === item.type)
    if (!type) throw new Error('包内功能须为工作台、工具、连接器或能力扩展。')
    const references = (value: unknown) => unique(list(value, '功能依赖').map(ref => string(ref, '功能依赖标识', 180, referencePattern)), '功能依赖')
    const requires = references(item.requires)
    const optional = references(item.optional)
    if (optional.some(id => requires.includes(id))) throw new Error('同一功能依赖不能同时为必需和可选。')
    return { id: string(item.id, '功能标识', 80, idPattern), type, name: string(item.name, '功能名称', 100),
      description: string(item.description, '功能说明', 500), requires, optional }
  })
  if (pack.deliveryType === 'Bundle' && !features.length) throw new Error('Bundle 须声明至少一项功能。')
  unique(features.map(item => item.id), '包内功能')
  const byId = new Map(features.map(item => [item.id, item]))
  const complete = new Set<string>()
  const visiting = new Set<string>()
  function visit(feature: PluginPackageFeature) {
    if (complete.has(feature.id)) return
    if (visiting.has(feature.id)) throw new Error(`包内功能存在循环依赖：${[...visiting, feature.id].map(id => byId.get(id)?.name).join(' → ')}。`)
    visiting.add(feature.id)
    for (const id of feature.requires) {
      const dependency = byId.get(id)
      if (dependency) visit(dependency)
    }
    visiting.delete(feature.id)
    complete.add(feature.id)
  }
  features.forEach(visit)
  return { format: pack.format, id, name: string(pack.name, '插件名称', 100), description: string(pack.description, '插件说明', 500),
    deliveryType: pack.deliveryType, version: string(pack.version, '插件版本', 32, versionPattern), dependencies, features }
}

export const pluginFeatureId = (packageId: string, featureId: string) => `plugin-feature:${packageId}:${featureId}`

export const pluginImportExample = JSON.stringify({
  format: 'ai-worker-plugin/v1', id: 'project-delivery-demo', name: '交付检查功能包', description: '登记交付工作台、连接器、检查工具和资料扩展。',
  deliveryType: 'Bundle', version: '1.0.0',
  features: [
    { id: 'project-api', type: '连接器', name: '交付项目 API', description: '配置并检测目标环境的项目服务连接。' },
    { id: 'delivery-check', type: '工具', name: '交付清单检查工具', description: '按项目服务所提供的数据检查交付清单。', requires: ['project-api'] },
    { id: 'delivery-workbench', type: '工作台', name: '交付检查工作台', description: '查看项目交付检查记录。', requires: ['delivery-check'], optional: ['delivery-extension'] },
    { id: 'delivery-extension', type: '能力扩展', name: '交付资料扩展', description: '供门户查阅交付资料能力配置。' },
  ],
}, null, 2)
