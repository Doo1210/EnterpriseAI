// 预设只定义原色。预设、色盘和手动输入共用同一套状态色。
export const organizationThemes = {
  blue: { name: '蓝色', hex: '#2e5bff' },
  red: { name: '红色', hex: '#b2323a' },
  green: { name: '绿色', hex: '#167d46' },
  navy: { name: '深蓝色', hex: '#274f78' },
  cyan: { name: '青色', hex: '#267184' },
  black: { name: '黑色', hex: '#343434' },
} as const

type Preset = keyof typeof organizationThemes
type Hex = `#${string}`
export type OrganizationTheme = Preset | Hex
const presets = Object.keys(organizationThemes) as Preset[]

export function validTheme(theme: string): theme is OrganizationTheme {
  return typeof theme === 'string' && (Object.hasOwn(organizationThemes, theme) || /^#[0-9a-f]{6}$/i.test(theme))
}

export function parseTheme(input: string): OrganizationTheme | undefined {
  const digits = input.trim().replace(/^#/, '').toLowerCase()
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/.test(digits)) return
  const hex: Hex = `#${digits.length === 3 ? digits.replace(/./g, '$&$&') : digits}`
  return presets.find(key => organizationThemes[key].hex === hex) ?? hex
}

export function isPreset(theme: OrganizationTheme): theme is Preset {
  return Object.hasOwn(organizationThemes, theme)
}

export function themeHex(theme: OrganizationTheme) {
  return isPreset(theme) ? organizationThemes[theme].hex : theme
}

function rgb(hex: string) {
  return [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16))
}

const white = '#ffffff'
const black = '#000000'

// 直接在 sRGB 通道混色，先舍入到实际显示的 8 位色值，再校验对比度。
function mix(color: string, target: typeof white | typeof black, percent: number) {
  const end = target === white ? 255 : 0
  return '#' + rgb(color).map(v => Math.round((v * (100 - percent) + end * percent) / 100)
    .toString(16).padStart(2, '0')).join('')
}

function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return r * 0.2126 + g * 0.7152 + b * 0.0722
}

export function contrast(a: string, b: string) {
  const x = luminance(a), y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

function interactionColors(fill: string, ink: string) {
  // 接近黑色或加深后深色文字难读时反向提亮。三种状态始终使用同一文字色。
  const lighten = Math.max(...rgb(fill)) < 64 || contrast(mix(fill, black, 16), ink) < 4.5
  const toward = lighten ? white : black
  return { hover: mix(fill, toward, 8), active: mix(fill, toward, 16) }
}

export function themeVars(theme: OrganizationTheme) {
  const fill = themeHex(theme)
  const darkInk = mix(fill, black, 72)
  const ink = contrast(fill, white) >= 4.5 ? white : contrast(fill, darkInk) >= 4.5 ? darkInk : black
  const action = interactionColors(fill, ink)

  // 强调色同时用于白底和选中底上的文字。浅色只加深强调色，保留主按钮原色。
  let accent: string = fill
  for (let shade = 1; contrast(accent, mix(accent, white, 90)) < 4.5; shade++) {
    accent = mix(fill, black, shade)
  }
  const needsBorder = [fill, action.hover, action.active].some(color => contrast(color, white) < 3)
  return {
    '--action-fill': fill, '--action-ink': ink,
    '--action-hover': action.hover, '--action-active': action.active,
    '--action-border': needsBorder ? accent : 'transparent',
    '--accent': accent, '--soft': mix(accent, white, 90),
  }
}
