import { BookOpen, Bot, ChartColumn, ClipboardList, FileText, Star, Wrench } from 'lucide-vue-next'

export const assistantIconOptions = [
  { id: 'bot', label: '助理', icon: Bot },
  { id: 'clipboard-list', label: '清单', icon: ClipboardList },
  { id: 'file-text', label: '文档', icon: FileText },
  { id: 'chart-column', label: '分析', icon: ChartColumn },
  { id: 'book-open', label: '知识', icon: BookOpen },
  { id: 'wrench', label: '工具', icon: Wrench },
] as const

export const defaultAssistantIcon = assistantIconOptions[0].id

export function assistantIcon(id?: string) {
  if (id === 'star') return Star
  return assistantIconOptions.find(option => option.id === id)?.icon
}
