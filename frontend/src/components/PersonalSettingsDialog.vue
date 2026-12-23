<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { Info, KeyRound, MessageSquareText, MousePointerClick, SlidersHorizontal } from 'lucide-vue-next'
import { version } from '../../package.json'
import { conversationPermissions, type ConversationPermission } from '@/conversationPermission'
import { usePersonalSettings } from '@/stores/personalSettings'
import { usePlatformStore } from '@/stores/platform'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import PlatformMark from './PlatformMark.vue'
import SettingsPasswordForm from './SettingsPasswordForm.vue'
import SettingsRuntime from './SettingsRuntime.vue'

const open = defineModel<boolean>({ required: true })
const platform = usePlatformStore()
const organization = useOrganizationAdminStore()
const settings = usePersonalSettings()
const prefs = computed(() => settings.current)
const sections = {
  conversation: { title: '会话偏好', icon: MessageSquareText },
  interaction: { title: '交互偏好', icon: MousePointerClick },
  runtime: { title: 'Agent运行', icon: SlidersHorizontal },
  password: { title: '修改密码', icon: KeyRound },
  about: { title: '关于', icon: Info },
}
const active = ref<keyof typeof sections>('conversation')
const conversationRows = [
  { key: 'steps', title: '工作步骤展示', hint: '选择助理处理任务时展示的细节',
    options: { compact: '简洁', standard: '标准', detailed: '详细', verbose: '完全展开' } },
  { key: 'collapse', title: '工作步骤收起时机', hint: '选择何时自动收起已完成的步骤',
    options: { completion: '回答结束后', 'next-input': '下次有新消息时' } },
  { key: 'replies', title: '收起后显示的回复', hint: '选择收起工作步骤后保留的内容',
    options: { all: '全部回复', final: '仅最终回答' } },
  { key: 'usage', title: '性能与用量', hint: '选择每轮耗时与用量的显示方式',
    options: { compact: '简洁', detailed: '详细' } },
] as const
const interactionRows = [
  { key: 'busy', title: '繁忙时的发送行为', hint: '助理处理任务时，新消息可排队或补充到当前任务',
    options: { queue: '排队发送', steer: '插话发送' } },
  { key: 'links', title: '网页链接默认打开方式', hint: '选择对话中网页链接的打开位置',
    options: { sidebar: '应用内侧边栏', 'new-tab': '默认浏览器' } },
] as const
const rows = computed(() => active.value === 'conversation' ? conversationRows : interactionRows)

async function setPermission(value: ConversationPermission) {
  const member = platform.currentUser.id
  if (value === 'full-access') {
    if (platform.currentUser.role !== 'admin') return
    const accepted = await ElMessageBox.confirm('今后新建的会话将默认使用完全权限。实际文件操作仍须通过组织与目录授权校验。',
      '将完全权限设为默认？', { type: 'warning', confirmButtonText: '确认设置', cancelButtonText: '取消' })
      .then(() => true, () => false)
    if (!accepted || !open.value || platform.currentUser.id !== member) return
  }
  prefs.value.permission = platform.effectiveConversationPermission(value)
}

const online = ref(navigator.onLine)
function updateConnection() { online.value = navigator.onLine }
window.addEventListener('online', updateConnection)
window.addEventListener('offline', updateConnection)
onBeforeUnmount(() => {
  window.removeEventListener('online', updateConnection)
  window.removeEventListener('offline', updateConnection)
})
</script>

<template>
  <el-dialog v-model="open" title="设置" width="776px" class="personal-settings" align-center
    append-to-body destroy-on-close @open="active = 'conversation'">
    <template #header>
      <div class="settings-heading">
        <h2>设置</h2>
        <h3>{{ sections[active].title }}</h3>
      </div>
    </template>
    <div class="settings-layout">
      <nav aria-label="设置分类">
        <button v-for="(section, key) in sections" :key="key" type="button"
          :aria-current="active === key ? 'page' : undefined" @click="active = key">
          <component :is="section.icon" :size="17" :stroke-width="1.8" aria-hidden="true" />
          {{ section.title }}
        </button>
      </nav>
      <section :key="active" :aria-label="sections[active].title">
        <template v-if="active === 'conversation' || active === 'interaction'">
          <div v-if="active === 'conversation'" class="preference-row">
            <div>新会话默认权限<small>只影响新建会话，可在会话中单独调整</small></div>
            <el-select :model-value="platform.effectiveConversationPermission(prefs.permission)"
              aria-label="新会话默认权限" @change="setPermission">
              <el-option v-for="(label, value) in conversationPermissions" :key="value" :label="label"
                :value="value" :disabled="value === 'full-access' && platform.currentUser.role !== 'admin'" />
            </el-select>
          </div>
          <template v-for="row in rows" :key="row.key">
            <div v-if="row.key !== 'replies' || prefs.steps !== 'verbose'" class="preference-row">
              <div>{{ row.title }}<small>{{ row.hint }}</small></div>
              <el-select v-model="prefs[row.key]" :aria-label="row.title">
                <el-option v-for="(label, value) in row.options" :key="value" :label="label" :value="value" />
              </el-select>
            </div>
          </template>
        </template>
        <SettingsRuntime v-else-if="active === 'runtime'" />
        <SettingsPasswordForm v-else-if="active === 'password'" @close="open = false" />
        <template v-else>
          <div class="brand-logo">
            <PlatformMark :logo="organization.appearance.logo" />
          </div>
          <div class="about-row">平台名称 <span class="platform-name">{{ organization.appearance.name }}</span></div>
          <div class="about-row">平台版本 <span>v{{ version }}</span></div>
          <div class="about-row">服务连接状态
            <span class="connection" :class="{ offline: !online }" title="原型按浏览器联网状态模拟">{{ online ? '正常' : '离线' }}</span>
          </div>
        </template>
      </section>
    </div>
  </el-dialog>
</template>

<style scoped>
:global(.personal-settings.el-dialog) {
  --settings-nav-width: 186px;
  --settings-header-height: 56px;
  --settings-padding: 28px;
  display: flex; flex-direction: column; height: min(480px, 100dvh - 32px); padding: 0; overflow: hidden;
}
/* The two columns own their insets, including in the admin shell. */
:global(.personal-settings > .el-dialog__header),
:global(body:has(.app-shell.admin-mode) .personal-settings > :is(.el-dialog__header, .el-dialog__body)) {
  padding: 0; border: 0;
}
:global(.personal-settings .el-dialog__headerbtn) { top: 0; right: 6px; height: var(--settings-header-height); }
:global(.personal-settings > .el-dialog__body) { flex: 1; min-height: 0; }
.settings-heading, .settings-layout { display: grid; grid-template-columns: var(--settings-nav-width) minmax(0, 1fr); color: var(--text); }
.settings-heading { height: var(--settings-header-height); }
h2, h3 { display: flex; align-items: center; margin: 0; font-size: 18px; line-height: 24px; font-weight: 600; }
h2, nav { background: #f7f8fb; }
h2 { padding-left: 26px; }
h3 { padding-left: var(--settings-padding); }
.settings-layout { height: 100%; grid-template-rows: minmax(0, 1fr); }
nav, section { overflow-y: auto; overscroll-behavior: contain; }
nav { padding: 4px 12px 14px; }
nav button {
  display: flex; align-items: center; gap: 11px; width: 100%; min-height: 38px; padding: 0 14px;
  background: transparent; color: var(--text-secondary); border: 0; border-radius: 8px;
}
nav button + button { margin-top: 4px; }
nav button:focus-visible { outline-offset: -2px; }
nav button:hover { background: var(--surface-hover); color: var(--text); }
nav button[aria-current] { background: var(--soft); color: var(--accent); font-weight: 600; }
section { padding: 6px var(--settings-padding) 22px; }
.preference-row, .about-row {
  display: flex; align-items: center; justify-content: space-between; gap: 14px;
}
.preference-row { padding: 16px 0; line-height: 21px; font-weight: 500; }
.preference-row:first-child { padding-top: 8px; }
.preference-row + .preference-row, .about-row + .about-row { border-top: 1px solid var(--line); }
small { display: block; margin-top: 4px; font-size: 13px; line-height: 18px; font-weight: 400; color: var(--muted); }
.preference-row .el-select { width: 164px; flex: none; font-weight: 400; }
.brand-logo { margin: 8px 0 16px; width: min(144px, 100%); }
.platform-name { max-width: 68%; overflow-wrap: anywhere; text-align: right; }
.about-row { padding: 16px 0; }
.about-row span { color: var(--muted); font-variant-numeric: tabular-nums; }
.connection { display: inline-flex; align-items: center; gap: 6px; }
.connection::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: #199568; }
.connection.offline::before { background: var(--line-strong); }
@media (max-width: 740px) {
  :global(.personal-settings.el-dialog) { --settings-nav-width: 154px; --settings-padding: 20px; }
}
@media (max-width: 640px) {
  :global(.personal-settings.el-dialog) { --settings-header-height: 48px; --settings-padding: 16px; height: min(600px, 100dvh - 24px); }
  :global(.personal-settings .el-dialog__headerbtn) { right: 3px; }
  h2, nav { background: var(--surface); }
  h2 { padding-left: var(--settings-padding); }
  h3, nav button svg { display: none; }
  .settings-layout { grid-template: auto minmax(0, 1fr) / minmax(0, 1fr); }
  nav { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; padding: 0 10px 9px; border-bottom: 1px solid var(--line); }
  nav button { justify-content: center; min-height: 34px; padding: 0; font-size: 13px; }
  nav button + button { margin-top: 0; }
  section { padding-top: 18px; }
  .preference-row:first-child { padding-top: 0; }
}
@media (max-width: 500px) {
  .preference-row { flex-direction: column; align-items: stretch; gap: 9px; }
  .preference-row .el-select { width: 100%; }
}
</style>
