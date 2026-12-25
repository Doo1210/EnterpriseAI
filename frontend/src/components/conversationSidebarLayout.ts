export type SidebarTab = 'guide' | 'files' | 'terminal' | 'browser' | 'tasks' | `file:${string}` | `artifact:${string}` | `session:${string}` | `extension:${string}`
export type SidebarPaneId = 'primary' | 'secondary'
export interface SidebarDebugExtension {
  tab: `extension:${string}`
  label: string
}

export interface SidebarPane {
  tabs: SidebarTab[]
  active: SidebarTab
}

export interface SidebarLayout extends SidebarPane {
  open: boolean
  secondary?: SidebarPane
  focused?: SidebarPaneId
  expanded?: boolean
  width?: number
  ratio?: number
}

export const sidebarGuide: SidebarPane = { tabs: ['guide'], active: 'guide' }

function isSidebarTab(value: unknown): value is SidebarTab {
  return typeof value === 'string' && /^(guide|files|terminal|browser|tasks|file:.+|artifact:.+|session:.+|extension:.+)$/.test(value)
}

function readPane(value: unknown): SidebarPane | undefined {
  if (!value || typeof value !== 'object') return
  const { tabs, active } = value as Partial<SidebarPane>
  if (Array.isArray(tabs) && tabs.length && tabs.every(isSidebarTab) && active && tabs.includes(active)) {
    return { tabs: [...new Set(tabs)], active }
  }
}

export function readSidebarLayout(value: unknown): SidebarLayout | undefined {
  if (!value || typeof value !== 'object') return
  const { open, secondary, focused, expanded, width, ratio } = value as Partial<SidebarLayout>
  const primary = readPane(value)
  if (!primary || typeof open !== 'boolean') return
  const second = readPane(secondary)
  const secondTabs = second?.tabs.filter(tab => tab === 'guide' || !primary.tabs.includes(tab))
  const secondPane = second && secondTabs?.length ? { tabs: secondTabs, active: secondTabs.includes(second.active) ? second.active : secondTabs[0]! } : undefined
  return {
    ...primary, open, secondary: secondPane, focused: secondPane && focused === 'secondary' ? 'secondary' : 'primary', expanded: expanded === true,
    width: typeof width === 'number' && Number.isFinite(width) ? Math.min(960, Math.max(300, width)) : undefined,
    ratio: typeof ratio === 'number' && Number.isFinite(ratio) ? Math.min(.8, Math.max(.2, ratio)) : undefined,
  }
}

export function resetSidebarFiles(pane: SidebarPane): SidebarPane {
  const tabs = pane.tabs.filter(tab => !tab.startsWith('file:'))
  return tabs.length ? { tabs, active: tabs.includes(pane.active) ? pane.active : tabs[0]! } : sidebarGuide
}

// A disabled extension must disappear from parked sessions as well as the mounted panes.
export function filterSidebarExtensions(layout: SidebarLayout, allowed: Set<string>): SidebarLayout {
  function clean(pane: SidebarPane): SidebarPane {
    const tabs = pane.tabs.filter(tab => !tab.startsWith('extension:') || allowed.has(tab.slice(10)))
    if (tabs.length === pane.tabs.length) return pane
    return { tabs, active: tabs.includes(pane.active) ? pane.active : tabs[0] ?? 'guide' }
  }
  const primary = clean(layout)
  const second = layout.secondary && clean(layout.secondary)
  if (primary === layout && second === layout.secondary) return layout
  const first = primary.tabs.length ? primary : second?.tabs.length ? second : sidebarGuide
  const secondary = primary.tabs.length && second?.tabs.length ? second : undefined
  return { ...layout, tabs: first.tabs, active: first.active, secondary, focused: secondary ? layout.focused : 'primary' }
}
