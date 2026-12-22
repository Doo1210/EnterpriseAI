import { computed, ref, watch, type ComputedRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { packageSource } from './assetImportDetail'
import { usePlatformStore } from './stores/platform'
import { useOrganizationAdminStore } from './stores/organizationAdmin'

// 普通卡片只切换弹窗。兼容原详情链接和资产包的查看、补配置入口。
export function useMcpDialog<T extends { id: string }>(services: ComputedRef<T[]>, directory: 'portal' | 'admin' | 'member') {
  const route = useRoute()
  const router = useRouter()
  const platform = usePlatformStore()
  const admin = useOrganizationAdminStore()
  const target = ref<{ id: string; edit: boolean }>()
  const selected = computed(() => target.value && services.value.find(item => item.id === target.value?.id))
  const editing = computed(() => !!target.value?.edit)
  function open(id: string, edit = false) {
    target.value = { id, edit }
  }
  function close() {
    const id = target.value?.id
    target.value = undefined
    if (!id || (id !== route.query.inspect && id !== route.query.configure)) return
    const source = directory === 'admin' && admin.isAdmin && packageSource(route.query.returnTo, platform.businessAssetImports, 'mcps', id)
    void router.replace(source ? source.path : { query: { ...route.query, inspect: undefined, configure: undefined, returnTo: undefined } })
  }
  watch([() => route.query.inspect, () => route.query.configure], ([inspect, configure]) => {
    const id = directory === 'admin' ? configure ?? inspect : inspect
    if (typeof id !== 'string') {
      target.value = undefined
      return
    }
    open(id, directory === 'admin' && configure === id)
    if (!selected.value) close()
  }, { immediate: true })
  watch(selected, item => { if (!item && target.value) close() })
  return { selected, editing, open, close }
}
