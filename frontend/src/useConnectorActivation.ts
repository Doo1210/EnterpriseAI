import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useConnectorAccountsStore } from '@/stores/connectorAccounts'
import { useConnectorAuthorization } from '@/stores/connectorAuthorization'

// 开启引导仅属于发起操作的页面。离开页面或切换成员后不再弹出，授权进度由个人连接器保留。
export function useConnectorActivation() {
  const route = useRoute()
  const router = useRouter()
  const accounts = useConnectorAccountsStore()
  const authorization = useConnectorAuthorization()
  const activation = ref<{ id: string; key: string }>()
  const prompt = computed(() => {
    if (!activation.value) return
    const view = accounts.inspect(activation.value.id)
    if (view?.key === activation.value.key && view.enabled && !view.pending
      && (view.status === '未连接' || view.status === '需重新连接')) return view
  })
  function dismiss() { activation.value = undefined }
  watch(() => route.fullPath, dismiss)
  watch(() => activation.value && accounts.inspect(activation.value.id), view => {
    if (!view?.enabled || view.key !== activation.value?.key || (!view.pending && !prompt.value)) dismiss()
  })

  function detail(id: string) {
    return { name: 'asset-connector-detail', params: { id }, query: { q: route.query.q } }
  }

  function toggle(id: string, enabled: boolean) {
    if (!accounts.setEnabled(id, enabled)) {
      ElMessage.warning('连接插件状态已变化，请检查当前使用权和接入状态。')
      return
    }
    dismiss()
    const view = accounts.inspect(id)
    if (!enabled || !view?.provider || view.connected) return
    if (view.provider === 'credential') {
      if (route.name !== 'asset-connector-detail') void router.push(detail(id))
      return
    }
    activation.value = { id, key: view.key }
  }

  function connect() {
    const view = prompt.value
    if (!view) return
    dismiss()
    const id = view.connection.id
    if (route.name !== 'asset-connector-detail') void router.push(detail(id))
    authorization.begin(id)
  }

  return { detail, toggle, prompt, dismiss, connect }
}
