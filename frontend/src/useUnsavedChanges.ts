import { onBeforeUnmount, onMounted, type ComputedRef } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { ElMessageBox } from 'element-plus'

// In-app navigation can offer to save. A full page unload only supports the browser's native warning.
export function useUnsavedChanges(needsConfirmation: ComputedRef<boolean>, editorKeys: string[] = [],
  confirmNavigation?: () => boolean | Promise<boolean>) {
  let pending: Promise<boolean> | undefined
  function confirmDiscard() {
    if (!needsConfirmation.value) return true
    pending ??= ElMessageBox.confirm('有尚未保存的修改，离开后将丢失。', '离开当前编辑？', {
      confirmButtonText: '放弃修改并离开', cancelButtonText: '继续编辑', type: 'warning', closeOnHashChange: false,
    }).then(() => true, () => false).finally(() => { pending = undefined })
    return pending
  }
  function beforeUnload(event: BeforeUnloadEvent) {
    if (!needsConfirmation.value) return
    event.preventDefault()
    event.returnValue = ''
  }
  async function beforeClose(done: () => void) { if (await confirmDiscard()) done() }
  const confirmLeave = confirmNavigation ?? confirmDiscard
  onBeforeRouteLeave(confirmLeave)
  onBeforeRouteUpdate((to, from) => to.path !== from.path || editorKeys.some(key => to.query[key] !== from.query[key])
    ? confirmLeave() : true)
  onMounted(() => window.addEventListener('beforeunload', beforeUnload))
  onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
  return { confirmDiscard, beforeClose }
}
