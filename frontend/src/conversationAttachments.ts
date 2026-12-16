import { officeExcerptLength, officeTextName } from './officeDocument'

export interface ConversationAttachment {
  name: string
  // Only the local summary demo needs a text excerpt. Keep original bytes in the page's live File.
  content: string
  sourceFile?: File
}

// dsh ui-conversation classifies by MIME. Everything else goes through its general file upload.
const imageTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
const MiB = 1024 * 1024

export function attachmentIssue(attachments: readonly ConversationAttachment[]) {
  const images = attachments.flatMap(({ sourceFile }) => sourceFile && imageTypes.has(sourceFile.type) ? [sourceFile] : [])
  if (images.length > 20) return '每条消息最多添加 20 张图片。'
  if (images.some(image => image.size > 50 * MiB)) return '单张图片不能超过 50 MiB。'
  if (images.reduce((sum, image) => sum + image.size, 0) > 200 * MiB) return '每条消息的图片合计不能超过 200 MiB。'
}

async function checkImage(file: File) {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const signature = String.fromCharCode(...header)
  const type = signature.startsWith('\x89PNG\r\n\x1a\n') ? 'image/png'
    : signature.startsWith('\xff\xd8\xff') ? 'image/jpeg'
    : signature.startsWith('GIF8') ? 'image/gif'
    : signature.startsWith('RIFF') && signature.endsWith('WEBP') ? 'image/webp' : undefined
  if (type !== file.type) throw new Error('图片内容与格式不符，请检查「' + file.name + '」。')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('无法读取图片「' + file.name + '」。'))
      image.src = url
    })
    const { naturalWidth: width, naturalHeight: height } = image
    if (width * height > 64_000_000 || Math.max(width, height) > 65_535) {
      throw new Error('图片「' + file.name + '」超过 6400 万像素或单边超过 65535 像素。')
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function prepareAttachments(files: File[], current: ConversationAttachment[]) {
  const picked = files.map(sourceFile => ({ name: sourceFile.name, sourceFile, content: '' }))
  const issue = attachmentIssue([...current, ...picked])
  if (issue) throw new Error(issue)
  for (const item of picked) {
    const file = item.sourceFile
    if (imageTypes.has(file.type)) await checkImage(file)
    else if (officeTextName.test(file.name)) {
      // Bound the demo excerpt, never the upload. UTF-8 needs up to three bytes per UTF-16 code unit.
      const text = await file.slice(0, officeExcerptLength * 3 + 3).text()
      item.content = text.slice(0, officeExcerptLength)
    }
  }
  return picked
}

export function downloadAttachment(attachment: ConversationAttachment) {
  const file = attachment.sourceFile ?? new Blob([attachment.content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = attachment.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
