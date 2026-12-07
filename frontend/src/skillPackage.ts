import { unzipSync } from 'fflate'
import { JSON_SCHEMA, load, type LoadOptions } from 'js-yaml'

export const skillPackageLimit = 1024 * 1024

export interface SkillFile {
  name: string
  content: string
  encoding?: 'base64'
}

export interface ImportedSkill {
  name: string
  description: string
  skillSlug: string
  skillInstructions: string
  skillFiles: SkillFile[]
  skillMetadata: Record<string, unknown>
}

const decoder = new TextDecoder('utf-8', { fatal: true })

function readArchive(data: Uint8Array) {
  const sizes = new Map<string, number>()
  let expandedSize = 0
  let count = 0
  const files = unzipSync(data, { filter: entry => {
    const name = entry.name.replace(/\/$/, '')
    expandedSize += Math.max(entry.size, entry.originalSize)
    if (++count > 200 || expandedSize > skillPackageLimit) throw new Error('压缩包解包后须在 1 MB 以内，最多 200 个条目。')
    if (!name || /[\\:\x00-\x1f\x7f]/.test(name) || name.split('/').some(part => !part || part === '.' || part === '..' || part === '__proto__')) {
      throw new Error('压缩包包含无效的文件路径。')
    }
    if (entry.name.endsWith('/') || name.split('/').some(part => part === '__MACOSX' || part === '.DS_Store')) return false
    if (sizes.has(name)) throw new Error('压缩包包含重复文件名。')
    sizes.set(name, entry.originalSize)
    return true
  } })
  if (Object.entries(files).some(([name, bytes]) => bytes.length !== sizes.get(name))) throw new Error('压缩包中文件大小与记录不一致。')
  return files
}

function readMetadata(header: string): Record<string, unknown> {
  if (header.length > 16_384) throw new Error('SKILL.md 的元数据超过 16 KB。')
  try {
    const options: LoadOptions & { maxDepth: number } = { schema: JSON_SCHEMA, maxDepth: 12 }
    const parsed: unknown = load(header, options)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error()
    let budget = 32768
    const serialized = JSON.stringify(parsed, (key, value: unknown) => {
      budget -= key.length + (typeof value === 'string' ? value.length : 8)
      if (budget < 0) throw new Error()
      return value
    })
    return JSON.parse(serialized)
  } catch {
    throw new Error('无法读取 SKILL.md 的 YAML 元数据，请检查格式。')
  }
}

function preserveFile(name: string, bytes: Uint8Array): SkillFile {
  try {
    if (!bytes.includes(0)) return { name, content: decoder.decode(bytes) }
  } catch {
    // Binary attachments remain in the package without a text preview.
  }
  let binary = ''
  for (let start = 0; start < bytes.length; start += 8192) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 8192))
  }
  return { name, content: btoa(binary), encoding: 'base64' }
}

export async function readSkillPackage(file: File): Promise<ImportedSkill> {
  if (!/\.zip$/i.test(file.name)) throw new Error('请选择 ZIP 技能包。')
  if (file.size < 22 || file.size > skillPackageLimit) throw new Error('请选择大小在 1 MB 以内的有效 ZIP 技能包。')
  let files: ReturnType<typeof readArchive>
  try {
    files = readArchive(new Uint8Array(await file.arrayBuffer()))
  } catch (error) {
    if (error instanceof Error && !('code' in error)) throw error
    throw new Error('无法读取 ZIP 技能包，请检查压缩文件是否损坏。')
  }
  const entries = Object.keys(files)
  const mainFiles = entries.filter(path => path.split('/').at(-1) === 'SKILL.md')
  if (mainFiles.length !== 1) throw new Error('每个 ZIP 须包含一个技能，且仅有一个 SKILL.md。')
  const main = mainFiles[0]!
  const root = main.slice(0, -'SKILL.md'.length)
  if (root.split('/').length > 2 || entries.some(name => !name.startsWith(root))) {
    throw new Error('请将 SKILL.md 和附带文件放在压缩包根目录或同一个顶层目录。')
  }
  let markdown: string
  try {
    markdown = decoder.decode(files[main])
  } catch {
    throw new Error('SKILL.md 须使用 UTF-8 编码。')
  }
  const frontMatter = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(markdown)
  if (!frontMatter) throw new Error('SKILL.md 须以 YAML 元数据开头。')
  const skillMetadata = readMetadata(frontMatter[1]!)
  const skillSlug = typeof skillMetadata.name === 'string' ? skillMetadata.name.trim() : ''
  const description = typeof skillMetadata.description === 'string' ? skillMetadata.description.trim() : ''
  const skillInstructions = markdown.slice(frontMatter[0].length).trim()
  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(skillSlug)) throw new Error('SKILL.md 的 name 须为有效技能标识，最多 64 位。')
  if (!description || description.length > 1024) throw new Error('SKILL.md 的 description 须填写用途，最多 1024 字符。')
  if (!skillInstructions) throw new Error('SKILL.md 缺少技能指令正文。')
  const displayName = typeof skillMetadata.displayName === 'string' ? skillMetadata.displayName.trim() : ''
  return {
    name: displayName || skillSlug, description, skillSlug, skillInstructions, skillMetadata,
    skillFiles: entries.filter(name => name !== main).map(name => preserveFile(name.slice(root.length), files[name]!)),
  }
}
