import {
  BookOpen, Bot, BotMessageSquare, Cat, ChartColumn, ClipboardList, Dog, FileText, Star,
  UserRound, UsersRound, Wrench, createLucideIcon,
} from 'lucide-vue-next'

// 与现有 Lucide 图标共用 24 × 24 画布、线宽和主题色。
const smilingBot = createLucideIcon('SmilingBot', [
  ['rect', { x: '3', y: '6', width: '18', height: '15', rx: '6' }],
  ['path', { d: 'M12 6V2m-2 0h4M8.5 11v1m7-1v1M9.5 16q2.5 2 5 0' }],
])
const supportBot = createLucideIcon('SupportBot', [
  ['path', { d: 'M3 12v-1a9 9 0 0 1 18 0v5a5 5 0 0 1-5 5h-3' }],
  ['rect', { x: '2', y: '10', width: '4', height: '7', rx: '2' }],
  ['rect', { x: '18', y: '10', width: '4', height: '7', rx: '2' }],
  ['path', { d: 'M10 11v2m4-2v2m-3 8h2' }],
])
const sparkBot = createLucideIcon('SparkBot', [
  ['path', { d: 'M10 5a8 8 0 1 0 8.8 8.8M7.5 12v2m6-2v2' }],
  ['path', { d: 'M18 2q.6 4.4 5 5-4.4.6-5 5-.6-4.4-5-5 4.4-.6 5-5Z' }],
])
const secretary = createLucideIcon('Secretary', [
  ['circle', { cx: '12', cy: '7', r: '4.5' }],
  ['path', { d: 'M3 22v-2a5 5 0 0 1 5-5l4 4 4-4a5 5 0 0 1 5 5v2M12 19v3' }],
])
const advisor = createLucideIcon('Advisor', [
  ['path', { d: 'M4 10a8 8 0 0 1 16 0M4 15a8.5 8.5 0 0 0 16 0M10 13h4' }],
  ['circle', { cx: '7', cy: '13', r: '3' }],
  ['circle', { cx: '17', cy: '13', r: '3' }],
])
const tutor = createLucideIcon('Tutor', [
  ['path', { d: 'm2 6 10-4 10 4-10 4ZM5 8v6a7 7 0 0 0 14 0V8m3-2v6M9.5 14v.6m5-.6v.6' }],
])
const bear = createLucideIcon('Bear', [
  ['path', { d: 'M4 10a4 4 0 1 1 5-5 10 10 0 0 1 6 0 4 4 0 1 1 5 5c4 15-20 15-16 0Z' }],
  ['path', { d: 'M8.5 11v.5m7-.5v.5M11 15h2l-1 1Z' }],
])
const owl = createLucideIcon('Owl', [
  ['path', { d: 'M3 4l5 2q4-2 8 0l5-2v8a9 9 0 0 1-18 0ZM11 15l1 1 1-1' }],
  ['circle', { cx: '8', cy: '11', r: '2' }],
  ['circle', { cx: '16', cy: '11', r: '2' }],
])

export const assistantIconOptions = [
  { id: 'bot', label: '助理', icon: Bot },
  { id: 'smiling-bot', label: '微笑助理', icon: smilingBot },
  { id: 'chat-bot', label: '对话助理', icon: BotMessageSquare },
  { id: 'support-bot', label: '客服助理', icon: supportBot },
  { id: 'spark-bot', label: '灵感助理', icon: sparkBot },
  { id: 'personal', label: '个人助理', icon: UserRound },
  { id: 'secretary', label: '商务秘书', icon: secretary },
  { id: 'advisor', label: '专业顾问', icon: advisor },
  { id: 'tutor', label: '学习助理', icon: tutor },
  { id: 'team', label: '团队助理', icon: UsersRound },
  { id: 'cat', label: '小猫助理', icon: Cat },
  { id: 'dog', label: '小狗助理', icon: Dog },
  { id: 'bear', label: '小熊助理', icon: bear },
  { id: 'owl', label: '猫头鹰助理', icon: owl },
  { id: 'star', label: '星标', icon: Star },
  { id: 'clipboard-list', label: '清单', icon: ClipboardList },
  { id: 'file-text', label: '文档', icon: FileText },
  { id: 'chart-column', label: '分析', icon: ChartColumn },
  { id: 'book-open', label: '知识', icon: BookOpen },
  { id: 'wrench', label: '工具', icon: Wrench },
] as const

export const defaultAssistantIcon = assistantIconOptions[0].id

export function assistantIconOption(id?: string) {
  return assistantIconOptions.find(option => option.id === id) ?? assistantIconOptions[0]
}
