import { onBeforeUnmount, onMounted, type ComputedRef, type Ref } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { ElMessageBox } from 'element-plus'

export function useUnsavedChanges(dirty: ComputedRef<boolean>, retainDraft?: Readonly<Ref<boolean>>) {
  async function confirmDiscard() {
    if (!dirty.value) return true
    try {
      await ElMessageBox.confirm(retainDraft?.value ? '修改已保留为个人草稿，成功保存后才会生效。' : '有尚未保存的修改，离开后将丢失。', '离开当前编辑？', {
        confirmButtonText: retainDraft?.value ? '保留草稿并离开' : '放弃修改并离开', cancelButtonText: '继续编辑', type: 'warning', closeOnHashChange: false,
      })
      return true
    } catch { return false }
  }
  function beforeUnload(event: BeforeUnloadEvent) {
    if (!dirty.value || retainDraft?.value) return
    event.preventDefault()
    event.returnValue = ''
  }
  async function beforeClose(done: () => void) { if (await confirmDiscard()) done() }
  onBeforeRouteLeave(confirmDiscard)
  onBeforeRouteUpdate((to, from) => to.query.detail === from.query.detail
    && JSON.stringify(to.params) === JSON.stringify(from.params) ? true : confirmDiscard())
  onMounted(() => window.addEventListener('beforeunload', beforeUnload))
  onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
  return { confirmDiscard, beforeClose }
}
