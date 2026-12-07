<script setup lang="ts">
import FilterTabs from '@/components/FilterTabs.vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Plus, Search, Setting, Share, User, View } from '@element-plus/icons-vue'
import { ElMessage, ElTooltip } from 'element-plus'
import AssistantIconPicker from '@/components/AssistantIconPicker.vue'
import AssistantIdField from '@/components/AssistantIdField.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import { assistantIcon, defaultAssistantIcon } from '@/assistantIcons'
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
const createdAssistants = computed(() => platform.myAssistants.filter(item => item.scope !== 'organization'))
const assistantCards = computed(() => {
  const assistants = [
    ...(showPersonalAssistants.value ? createdAssistants.value : []),
    ...(showSharedAssistants.value ? [...new Map([...platform.visibleAssistants.filter(item => item.id !== platform.generalAssistant.id),
      ...platform.editableAssistants].filter(item => !createdAssistants.value.includes(item)).map(item => [item.id, item])).values()] : []),
  ].filter(assistant => matchesSearch(assistant.name, assistant.description))
  const cards = assistants.map(assistant => {
    const isOwn = assistant.scope !== 'organization' && platform.assistantOwner(assistant) === platform.currentUser.id
    const canConfigure = platform.canEditResourceConfiguration(assistant.id)
    return {
      id: assistant.id,
      name: assistant.name,
      description: assistant.description,
      sourceLabel: isOwn ? '' : [sharedSource(assistant), canConfigure ? '可编辑' : ''].filter(Boolean).join(' · '),
      canConfigure: isOwn && canConfigure,
      canShare: isOwn && platform.canDistributeEditors(assistant.id, 'portal'),
      canChat: platform.visibleAssistants.includes(assistant),
      icon: assistantIcon(assistant.icon) ?? (isOwn ? User : Share),
    }
  })
  const builtIn = platform.generalAssistant
  if (showPersonalAssistants.value && matchesSearch(builtIn.name, builtIn.description)) {
    cards.unshift({
      id: builtIn.id, name: builtIn.name, description: builtIn.description,
      sourceLabel: '内置', canConfigure: false, canShare: false, canChat: true, icon: assistantIcon(builtIn.icon) ?? User,
    })
  }
  return cards
})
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

function sharedSource(assistant: Assistant) {
  if (assistant.scope === 'organization') return '组织分配'
  const member = platform.users.find((user) => user.id === assistant.userId)
  return member ? member.name + '共享' : '成员共享'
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
      <article v-for="card in assistantCards" :key="card.id" class="panel assistant-card">
        <div class="assistant-card-body">
          <div class="assistant-card-heading">
            <div class="assistant-icon" aria-hidden="true"><el-icon><component :is="card.icon" /></el-icon></div>
            <span v-if="card.sourceLabel" class="assistant-card-label">{{ card.sourceLabel }}</span>
          </div>
          <div class="assistant-card-details">
            <h2 :title="card.name">
              <RouterLink v-if="!card.canConfigure" class="assistant-card-link" :to="card.canChat ? conversationLocation(card.id) : configurationLocation(card.id, undefined, true)">{{ card.name }}</RouterLink>
              <template v-else>{{ card.name }}</template>
            </h2>
            <p v-if="card.description" class="description" :title="card.description">{{ card.description }}</p>
          </div>
        </div>
        <div class="assistant-card-footer">
          <div class="card-actions">
            <RouterLink v-if="card.canChat" class="el-button el-button--primary" :to="conversationLocation(card.id)" :aria-label="`对话：${card.name}`">对话</RouterLink>
            <ElTooltip :content="card.canConfigure ? '配置助理' : '查看配置'"
              placement="top" :show-after="300" :enterable="false">
              <RouterLink :to="configurationLocation(card.id, undefined, !card.canConfigure)" class="assistant-config-action"
                :aria-label="`${card.canConfigure ? '配置助理' : '查看配置'}：${card.name}`">
                <el-icon aria-hidden="true"><component :is="card.canConfigure ? Setting : View" /></el-icon>
              </RouterLink>
            </ElTooltip>
            <ElTooltip v-if="card.canShare" content="权限分配" placement="top" :show-after="300" :enterable="false">
              <button type="button" class="assistant-config-action assistant-permission-action"
                :aria-label="`权限分配：${card.name}`" @click="openPermissions(card.id)">
                <el-icon aria-hidden="true"><Share /></el-icon>
              </button>
            </ElTooltip>
          </div>
        </div>
      </article>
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
.assistant-card { position: relative; display: flex; flex-direction: column; min-width: 0; border-radius: 10px; }
.assistant-card-body { display: grid; flex: 1; align-content: start; gap: 8px; padding: 14px; }
.assistant-card-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.assistant-icon { display: grid; flex: none; place-items: center; width: 36px; height: 36px; border-radius: 8px; color: var(--accent); background: var(--soft); font-size: 18px; }
.assistant-card-label {
  min-width: 0; padding: 2px 8px; border-radius: 999px; color: var(--text-secondary); background: var(--surface-hover);
  font-size: 12px; line-height: 1.5; overflow-wrap: anywhere;
}
.assistant-icon :deep(svg) { width: 18px; height: 18px; }
.assistant-card-details { display: grid; gap: 4px; min-width: 0; }
.assistant-card h2 { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 16px; font-weight: 650; }
.assistant-card-link { color: inherit; }
.assistant-card-link::after { position: absolute; inset: 0; border-radius: inherit; content: ''; }
.assistant-card-link:focus-visible { outline: none; }
.assistant-card-link:focus-visible::after { outline: 2px solid var(--accent); outline-offset: 2px; }
.description { display: -webkit-box; margin: 0; overflow: hidden; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 2; color: var(--text-secondary); font-size: 13px; line-height: 1.5; }
.assistant-card-footer { padding: 6px 14px; border-top: 1px solid var(--line); }
.card-actions { display: grid; grid-template-columns: minmax(0, 1fr) repeat(2, auto); gap: 8px; }
.card-actions > .el-button { position: relative; z-index: 1; height: 34px; margin: 0; border-radius: var(--radius-surface); }
.assistant-config-action {
  position: relative; z-index: 1; grid-column: 2;
  display: grid; place-items: center; width: 36px; height: 34px; border-radius: 50%; color: var(--text-secondary); font-size: 20px;
}
.assistant-config-action:is(:hover, :focus-visible) { background: var(--surface-hover); color: var(--text); }
.assistant-permission-action { grid-column: 3; grid-row: 1; padding: 0; border: 0; background: transparent; }
.assistant-card:is(:hover, :focus-within) { border-color: var(--line-strong); }
@media (hover: hover) and (pointer: fine) {
  .assistant-card:not(:hover, :focus-within) .assistant-card-footer { border-top-color: transparent; }
  .card-actions { opacity: 0; pointer-events: none; }
  .assistant-card:is(:hover, :focus-within) .card-actions { opacity: 1; pointer-events: auto; }
}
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
