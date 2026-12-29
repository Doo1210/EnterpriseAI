import { resourceIcons, extensionMenuIcon } from '@/resourceNavigation'

export const objectKinds = {
  assistant:{ label:'助理', icon:resourceIcons.助理, color:'#345ed5' },
  skill:{ label:'技能', icon:resourceIcons.技能, color:'#118572' },
  tool:{ label:'工具', icon:resourceIcons.工具, color:'#b77517' },
  flow:{ label:'工作流', icon:extensionMenuIcon('workflow'), color:'#2773bd' },
  plugin:{ label:'dsh 插件', icon:resourceIcons.能力扩展, color:'#8355bf' },
}
export type Kind = keyof typeof objectKinds
export interface HomeObject {
  id: string
  name: string
  kind: Kind
  dirty: boolean
  library?: boolean
  type?: string
}
export interface ProjectRow {
  id: string
  name: string
  description: string
  lastOpened: number
  template: 'blank' | 'assistant' | 'plugin' | 'process'
  count: number
  dirty: boolean
  objects: HomeObject[]
  activeId: string
  assistantId: string
  layout: 'editor' | 'agent'
  activity: 'editor' | 'agent' | 'chat' | 'manual'
  activityName: string
  links: [string, string][]
}
