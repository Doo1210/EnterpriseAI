<script setup lang="ts">
import FilterTabs from '@/components/FilterTabs.vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Plus, Search } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AssistantCard from '@/components/AssistantCard.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import AssistantIconPicker from '@/components/AssistantIconPicker.vue'
import AssistantIdField from '@/components/AssistantIdField.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import { defaultAssistantIcon } from '@/assistantIcons'
import { makeId, usePlatformStore, type Assistant } from '@/stores/platform'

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
const name = ref('')
const description = ref('')
const assistantId = ref('')
const iconChoice = ref<string>(defaultAssistantIcon)
const permissionId = ref('')
const permissionOpen = ref(false)
watch(() => platform.currentUser.id, () => {
  creating.value = false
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

function openCreate() {
  name.value = ''
  description.value = ''
  assistantId.value = makeId('assistant')
  iconChoice.value = defaultAssistantIcon
  creating.value = true
}

function createAssistant() {
  const title = name.value.trim()
  if (!title || !creating.value) return
  const saved = platform.createPersonalAssistant({
    name: title, description: description.value, icon: iconChoice.value,
    instructions: '', resourceIds: [], allowedUserIds: [],
  }, assistantId.value)
  if (!saved) {
    ElMessage.error('创建助理失败，请重试')
    return
  }
  creating.value = false
  ElMessage.success('已创建个人助理')
  void router.push(configurationLocation(saved.id, 'instructions'))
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
  ElMessage.success(['已复制到我的助理', result.omittedBindings ? `已跳过 ${result.omittedBindings} 个不可用引用` : '',
    result.usesDefaultModel ? '副本使用你的默认模型' : ''].filter(Boolean).join('，'))
  void router.push({ name: 'personal-assistant-configuration', params: { id: result.configuration.id }, query: { scope: 'own' } })
}

async function removeCard(card: Assistant & { owned: boolean }) {
  try {
    await ElMessageBox.confirm(card.owned
      ? `删除「${card.name}」后，已获授权的成员将无法继续使用它。历史会话仍可查阅。`
      : `移除「${card.name}」后，你将失去对它的授权。助理原件、其他成员的授权和你的历史会话都会保留。`,
    card.owned ? '删除助理' : '移除共享助理',
    { type: 'warning', confirmButtonText: card.owned ? '删除' : '移除', cancelButtonText: '取消' })
  } catch {
    return
  }
  const ok = card.owned ? platform.removeAssistant(card.id, 'portal') : platform.dismissSharedAssistant(card.id)
  if (ok) ElMessage.success(card.owned ? '已删除助理' : '已从我的助理移除')
  else ElMessage.error('权限已变更，请刷新后重试')
}

</script>

<template>
  <section class="page-surface page-with-control-inset list-page assistants-page" aria-labelledby="assistants-title">
    <header class="page-controls">
      <div class="page-title-row">
        <h1 id="assistants-title">我的助理</h1>
        <div v-if="showPersonalAssistants" class="page-toolbar-controls">
          <el-button type="primary" :icon="Plus" @click="openCreate">新建助理</el-button>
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

    <div v-if="assistantCards.length" class="page-body assistant-grid list-scroll">
      <AssistantCard v-for="card in assistantCards" :key="card.id" :name="card.name" :description="card.description"
        :icon="card.icon" :detail="configurationLocation(card.id, undefined, !card.canConfigure)"
        :authorized-count="card.owned ? platform.assistantAuthorizedMemberCount(card.id) : undefined"
        :grant="card.owned ? undefined : platform.assistantGrantDetails(card)">
        <template #more>
          <el-dropdown-item v-if="card.canCopy" @click="copyAssistant(card.id)">复制</el-dropdown-item>
          <el-dropdown-item :divided="card.canCopy" @click="removeCard(card)">{{ card.owned ? '删除' : '移除' }}</el-dropdown-item>
        </template>
        <template #actions>
          <AssistantCardAction kind="chat" text="对话" :name="card.name" :to="conversationLocation(card.id)" />
          <AssistantCardAction :kind="card.canConfigure ? 'configure' : 'view'" :name="card.name"
            :to="configurationLocation(card.id, undefined, !card.canConfigure)" />
          <AssistantCardAction v-if="card.canShare" kind="grant" :name="card.name" @click="openPermissions(card.id)" />
        </template>
      </AssistantCard>
    </div>
    <p v-else class="empty">{{ keyword ? '没有符合搜索条件的助理' : '暂无共享给你的助理。' }}</p>

    <ResourcePermissionDialog v-if="permissionId" v-model:open="permissionOpen" :resource-id="permissionId" via="portal" />
    <el-dialog v-model="creating" title="新建助理" width="min(540px, calc(100vw - 28px))" align-center destroy-on-close :close-on-click-modal="false">
      <el-form id="new-assistant-form" class="assistant-create-form" label-position="top" @submit.prevent="createAssistant">
        <div class="assistant-create-identity">
          <el-form-item label="图标">
            <AssistantIconPicker v-model="iconChoice" />
          </el-form-item>
          <el-form-item label="名称" required>
            <el-input v-model="name" aria-label="助理名称" maxlength="60" placeholder="例如：项目周报助理" />
          </el-form-item>
        </div>
        <el-form-item label="描述">
          <el-input v-model="description" aria-label="描述" type="textarea" :rows="3" placeholder="例如：整理项目进展，生成每周汇报初稿" />
        </el-form-item>
        <el-form-item label="助理 ID">
          <AssistantIdField :id="assistantId" />
          <span class="assistant-id-description">系统分配，创建后沿用此 ID。</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="creating = false">取消</el-button>
        <el-button type="primary" native-type="submit" form="new-assistant-form" :disabled="!name.trim()">创建并配置</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.assistants-page { container-type: inline-size; }
.assistant-filters { flex: 1 1 min(440px, 100%); }
.assistant-search { flex: 0 1 188px; min-width: 0; }
.assistant-count { flex: none; align-self: center; margin-inline-start: auto; color: var(--muted); font-size: 13px; white-space: nowrap; }
.assistant-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-rows: 1fr; gap: 14px; }
.empty { margin: 0; text-align: center; padding: 25px 18px; color: var(--muted); }
.assistant-create-form { display: grid; gap: 14px; }
.assistant-create-form :deep(.el-form-item) { margin-bottom: 0; }
.assistant-create-identity { display: grid; grid-template-columns: 52px minmax(0, 1fr); gap: 14px; align-items: end; }
.assistant-create-identity .el-input { width: 100%; }
.assistant-id-description { color: var(--muted); font-size: 12px; line-height: 1.5; margin-top: 5px; }
@container (max-width: 780px) {
  .assistant-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container (max-width: 640px) {
  .assistant-grid { grid-template-columns: minmax(0, 1fr); grid-auto-rows: auto; gap: 10px; }
}
</style>
