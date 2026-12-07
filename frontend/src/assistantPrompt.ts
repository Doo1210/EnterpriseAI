export const assistantPromptParts = [
  { value: 'responsibility', label: '岗位职责', placeholder: '说明助理负责的任务、服务对象和职责范围。' },
  { value: 'workflow', label: '作业流程', placeholder: '说明处理任务的顺序、所需资料和交付步骤。' },
  { value: 'rules', label: '工作规范', placeholder: '说明输出格式、需要人工确认的条件和处理约束。' },
] as const

export type AssistantPromptPart = (typeof assistantPromptParts)[number]['value']
type AssistantPrompt = Record<AssistantPromptPart, string>
const title = '# 系统提示词'
const partHeading = /^## (岗位职责|作业流程|工作规范)[ \t]*$/gm
export const assistantPromptLimit = 20_000

export function readAssistantPrompt(text: string): AssistantPrompt {
  const parts: AssistantPrompt = { responsibility: text, workflow: '', rules: '' }
  const normalized = text.replace(/\r\n?/g, '\n')
  const start = title + '\n\n'
  if (!normalized.startsWith(start)) return parts
  const body = normalized.slice(start.length)
  const headings = [...body.matchAll(partHeading)]
  if (headings[0]?.index !== 0 || new Set(headings.map(match => match[1])).size !== headings.length) return parts

  parts.responsibility = ''
  for (const [index, heading] of headings.entries()) {
    const part = assistantPromptParts.find(item => item.label === heading[1])
    if (part) parts[part.value] = body.slice(heading.index + heading[0].length, headings[index + 1]?.index).trim()
  }
  return parts
}

export function writeAssistantPrompt(parts: AssistantPrompt): string {
  const blocks = assistantPromptParts.flatMap(({ value, label }) => {
    const body = parts[value].replace(/\r\n?/g, '\n').trim()
    return body ? [`## ${label}\n\n${body}`] : []
  })
  return blocks.length ? title + '\n\n' + blocks.join('\n\n') : ''
}

export function containsPromptPartHeading(parts: AssistantPrompt): boolean {
  return Object.values(parts).some(text => [...text.replace(/\r\n?/g, '\n').matchAll(partHeading)].length > 0)
}
