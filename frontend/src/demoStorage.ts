// 同一页面的路由和演示账号共用快照。刷新或另开标签页时重新从预置数据开始。
export const demoStorage = new Map<string, string>()

export function clearMemberDrafts(memberId: string, removedAssets: ReadonlySet<string>) {
  demoStorage.delete('conversation-view:' + memberId)
  for (const area of ['ao-knowledge', 'ao-workbench', 'design-studio', 'eid-workbench', 'project-workbench',
    'tender-workbench', 'trade-draft', 'coding-workbench']) {
    demoStorage.delete(`ai-worker-${area}:${memberId}`)
  }
  for (const key of demoStorage.keys()) {
    if (key.startsWith(`ai-worker-conversation-sidebar:${memberId}:`) ||
      key.startsWith(`ai-worker-coding-workbench:${memberId}:`)) demoStorage.delete(key)
    if (key.startsWith('ai-worker-draft:')) {
      const [, , editor, ...asset] = key.split(':')
      if (editor === memberId || removedAssets.has(asset.join(':'))) demoStorage.delete(key)
    }
  }
}
