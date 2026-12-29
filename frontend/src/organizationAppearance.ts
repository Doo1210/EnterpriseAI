import { validTheme, type OrganizationTheme } from './themeColors'

export type AppearanceImage = 'logo' | 'compactLogo' | 'loginBackground'
export interface OrganizationAppearance {
  name: string
  theme: OrganizationTheme
  logo: string
  compactLogo: string
  loginBackground: string
}

export const defaultAppearance: Readonly<OrganizationAppearance> = {
  name: 'AI 工作台', theme: 'blue', logo: '', compactLogo: '', loginBackground: '',
}
export const platformNameLimit = 30
const logoLimit = 2
export const imageLimits = { logo: logoLimit, compactLogo: logoLimit, loginBackground: 10 } as const
const svgType = 'image/svg+xml'
export const imageFormats = {
  'image/png': 'PNG', 'image/jpeg': 'JPG', 'image/webp': 'WebP', [svgType]: 'SVG',
} as const
export const imageFormatLabels = Object.values(imageFormats).join('、')

export function sameAppearance(a: OrganizationAppearance, b: OrganizationAppearance) {
  return a.name === b.name && a.theme === b.theme && a.logo === b.logo
    && a.compactLogo === b.compactLogo && a.loginBackground === b.loginBackground
}

export function validAppearance(value: OrganizationAppearance) {
  const localImage = (image: string) => !image || Object.keys(imageFormats)
    .some(type => image.startsWith('data:' + type + ';base64,'))
  return !!value.name.trim() && value.name.length <= platformNameLimit && validTheme(value.theme)
    && localImage(value.logo) && localImage(value.compactLogo) && localImage(value.loginBackground)
}

// 仅检查独立的 SVG 文档。显示时始终使用 <img>，不把上传的节点插入页面。
async function checkAppearanceSvg(file: File) {
  const doc = new DOMParser().parseFromString(await file.text(), svgType)
  const root = doc.documentElement
  if (root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg' || doc.querySelector('parsererror')) {
    throw new Error('SVG 文件无法读取，请检查文件后重试')
  }
  for (const node of doc.getElementsByTagName('*')) {
    if (['script', 'foreignObject'].includes(node.localName) || node.getAttributeNames().some(name => /^on/i.test(name))) {
      throw new Error('请使用不含脚本或嵌入网页的 SVG 图片')
    }
  }
}

// 仅在本轮演示中保留已解码验证的图片，不发起上传请求。
export async function readAppearanceImage(file: File, kind: AppearanceImage) {
  // 部分系统拖入 .svg 时不提供 MIME 类型，仍需通过 SVG 解析和图片解码。
  const type = !file.type && /\.svg$/i.test(file.name) ? svgType : file.type
  if (!Object.hasOwn(imageFormats, type)) {
    const formats = Object.values(imageFormats)
    throw new Error('请选择 ' + formats.slice(0, -1).join('、') + ' 或 ' + formats.at(-1) + ' 图片')
  }
  const limit = imageLimits[kind]
  if (file.size > limit * 1024 * 1024) throw new Error('图片不能超过 ' + limit + ' MB')
  if (type === svgType) await checkAppearanceSvg(file)
  try {
    const source = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = reject
      reader.readAsDataURL(type === file.type ? file : file.slice(0, file.size, type))
    })
    const image = new Image()
    image.src = source
    await image.decode()
    return source
  } catch {
    throw new Error('图片无法读取，请重新选择')
  }
}
