import { ElMessage } from 'element-plus'
import { useRouter } from 'vue-router'
import { assetDetailLocation } from '@/resourceNavigation'
import { usePlatformStore } from '@/stores/platform'

export function useCopySkill() {
  const platform = usePlatformStore()
  const router = useRouter()

  return (id: string) => {
    const copy = platform.copySkill(id)
    if (!copy) {
      ElMessage.error('复制权已失效或技能不可用，请核对当前权限后重试。')
      return
    }
    ElMessage.success('已创建独立副本')
    void router.push(assetDetailLocation({ kind: 'resource', id: copy.id, type: '技能' }, { tab: 'mine' }))
  }
}
