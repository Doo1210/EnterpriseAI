<script setup lang="ts">
import { useListPaging } from '@/useListPaging'
import ListPagination from '@/components/ListPagination.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Plus, Search } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AssistantCard from '@/components/AssistantCard.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import AssistantCreateDialog from '@/components/AssistantCreateDialog.vue'
import DeleteByNameDialog, { type DeleteTarget } from '@/components/DeleteByNameDialog.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import { portalAuthorizedCount } from '@/resourceCard'
import { usePlatformStore, type Assistant } from '@/stores/platform'

const platform = usePlatformStore()
const router = useRouter()
const route = useRoute()
const scopes = [
  { id: 'all', label: '全部' },
  { id: 'own', label: '我的' },
  { id: 'shared', label: '共享' },
] as const
const scope = computed(() => scopes.find(item => item.id === route.query.scope)?.id ?? 'all')
const search = computed({
  get: () => typeof route.query.q === 'string' ? route.query.q : '',
  set: (value: string) => { void router.replace({ query: { ...route.query, q: value || undefined } }) },
})
const keyword = computed(() => search.value.trim().toLocaleLowerCase())
const showPersonalAssistants = computed(() => scope.value === 'all' || scope.value === 'own')
const showSharedAssistants = computed(() => scope.value === 'all' || scope.value === 'shared')
const assistantCards = computed(() => [
  ...(showPersonalAssistants.value ? platform.myAssistants : []),
  ...(showSharedAssistants.value ? platform.sharedAssistants : []),
].filter(assistant => matchesSearch(assistant.name, assistant.description)).map(assistant => {
  const owned = assistant.scope !== 'organization' && assistant.userId === platform.currentUser.id
  return {
    ...assistant,
    owned,
    canCopy: assistant.scope !== 'organization' && platform.canCopyAssistant(assistant.id),
    canConfigure: owned && platform.canEditResourceConfiguration(assistant.id),
    canShare: platform.canDistributeEditors(assistant.id, 'portal'),
  }
}))
const creating = ref(false)
const deletingAssistant = ref<DeleteTarget>()
const permissionId = ref('')
const permissionOpen = ref(false)
watch(() => platform.currentUser.id, () => {
  deletingAssistant.value = undefined
  permissionOpen.value = false
  permissionId.value = ''
})
watch(() => route.query.sharing, id => {
  if (typeof id !== 'string') return
  if (platform.canDistributeEditors(id, 'portal')) openPermissions(id)
  void router.replace({ name: 'personal-assistants', query: { ...route.query, sharing: undefined } })
}, { immediate: true })

function matchesSearch(title: string, intro: string) {
  return title.toLocaleLowerCase().includes(keyword.value) || intro.toLocaleLowerCase().includes(keyword.value)
}

function selectScope(value: typeof scopes[number]['id']) {
  void router.push({ name: 'personal-assistants', query: { ...route.query, scope: value === 'all' ? undefined : value } })
}

function configurationLocation(id: string, section?: 'instructions', view = false) {
  return {
    name: 'personal-assistant-configuration', params: { id }, query: { scope: route.query.scope, q: route.query.q, section, view: view ? '1' : undefined },
  }
}

function openPermissions(id: string) {
  permissionId.value = id
  permissionOpen.value = true
}

function conversationLocation(id: string) {
  return { path: '/work/chat', query: { assistant: id } }
}

function copyAssistant(id: string) {
  const result = platform.copyAssistant(id)
  if (!result) {
    ElMessage.warning('当前助理无法复制，请检查权限后重试。')
    return
  }
  ElMessage.success(['已复制到我的助理', result.omittedBindings ? `已跳过 ${result.omittedBindings} 个不可用引用` : ''].filter(Boolean).join('，'))
  void router.push({ name: 'personal-assistant-configuration', params: { id: result.configuration.id }, query: { scope: 'own' } })
}

async function removeCard(card: Assistant & { owned: boolean }) {
  if (card.owned) {
    deletingAssistant.value = { id: card.id, name: card.name }
    return
  }
  try {
    await ElMessageBox.confirm(`移除「${card.name}」后，你将失去对它的授权。助理原件、其他成员的授权和你的历史会话都会保留。`,
      '移除共享助理', { type: 'warning', confirmButtonType: 'danger', confirmButtonText: '移除', cancelButtonText: '取消' })
  } catch {
    return
  }
  if (platform.dismissSharedAssistant(card.id)) ElMessage.success('已从我的助理移除')
  else ElMessage.error('权限已变更，请刷新后重试')
}

const paging = useListPaging({
  directory: 'Assistants', total: () => assistantCards.value.length,
  filters: () => [scope.value, search.value],
})
</script>

<template>
  <section class="page-surface page-with-control-inset list-page assistants-page" aria-labelledby="assistants-title">
    <header class="page-controls">
      <div class="page-title-row">
        <h1 id="assistants-title">我的助理</h1>
        <div v-if="showPersonalAssistants" class="page-toolbar-controls">
          <el-button type="primary" :icon="Plus" @click="creating = true">新建助理</el-button>
        </div>
      </div>
      <div class="page-toolbar page-tab-toolbar">
        <div class="page-toolbar-filters assistant-filters">
          <FilterTabs :model-value="scope" label="助理来源"
            :options="scopes.map(item => ({ value: item.id, label: item.label }))"
            @update:model-value="selectScope" />
          <el-input v-model="search" :prefix-icon="Search" class="assistant-search" aria-label="搜索助理" placeholder="搜索名称或描述" clearable />
        </div>
        <span class="assistant-count" aria-live="polite">{{ assistantCards.length }} 个助理</span>
      </div>
    </header>

    <div v-if="assistantCards.length" :ref="paging.bind" class="page-body assistant-grid list-scroll">
      <AssistantCard v-for="card in paging.slice(assistantCards)" :key="card.id" :name="card.name" :description="card.description"
        kind="助理" :assistant-icon-id="card.icon" :detail="configurationLocation(card.id, undefined, !card.canConfigure)"
        :authorized-count="card.owned ? portalAuthorizedCount(platform.assistantAuthorizedMemberCount(card.id)) : undefined"
        :grant="card.owned ? undefined : platform.assistantGrantDetails(card)">
        <template #more>
          <el-dropdown-item v-if="card.canCopy" @click="copyAssistant(card.id)">复制</el-dropdown-item>
          <el-dropdown-item class="danger-action" :divided="card.canCopy" @click="removeCard(card)">{{ card.owned ? '删除' : '移除' }}</el-dropdown-item>
        </template>
        <template #actions>
          <AssistantCardAction kind="chat" text="对话" :name="card.name" :to="conversationLocation(card.id)" />
          <AssistantCardAction :kind="card.canConfigure ? 'configure' : 'view'" :label="card.canConfigure ? '配置助理' : '查看配置'" :name="card.name"
            :to="configurationLocation(card.id, undefined, !card.canConfigure)" />
          <AssistantCardAction v-if="card.canShare" kind="grant" :name="card.name" @click="openPermissions(card.id)" />
        </template>
      </AssistantCard>
    </div>
    <p v-else class="empty">{{ keyword ? '没有符合搜索条件的助理' : '暂无共享给你的助理。' }}</p>
    <ListPagination :paging="paging" />

    <ResourcePermissionDialog v-if="permissionId" v-model:open="permissionOpen" :resource-id="permissionId" via="portal" />
    <AssistantCreateDialog v-model="creating" scope="personal" @created="id => router.push(configurationLocation(id, 'instructions'))" />
    <DeleteByNameDialog v-model="deletingAssistant" kind="助理" :remove="(id, name) => platform.removeAssistant(id, 'portal', name)" />
  </section>
</template>

<style scoped>
.assistants-page { container-type: inline-size; }
.assistant-filters { flex: 1 1 min(440px, 100%); }
.assistant-search { flex: 0 1 188px; min-width: 0; }
.assistant-count { flex: none; align-self: center; margin-inline-start: auto; color: var(--muted); font-size: 13px; white-space: nowrap; }
.assistant-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-rows: max-content; gap: 16px; }
.empty { margin: 0; text-align: center; padding: 25px 18px; color: var(--muted); }
@container (max-width: 951px) {
  .assistant-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container (max-width: 609px) {
  .assistant-grid { grid-template-columns: minmax(0, 1fr); gap: 12px; }
}
</style>
