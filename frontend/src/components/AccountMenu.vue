<script setup lang="ts">
import { ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { ArrowLeftRight, ChevronDown, LogOut, Settings } from 'lucide-vue-next'
import { usePlatformStore } from '@/stores/platform'
import PersonalSettingsDialog from './PersonalSettingsDialog.vue'

const store = usePlatformStore()
const theme = defineModel<string>('theme', { default: 'blue' })
const emit = defineEmits<{ switch: []; logout: [] }>()
const menu = ref<HTMLElement>()
const settingsOpen = ref(false)

async function logout() {
  menu.value?.hidePopover()
  const confirmed = await ElMessageBox.confirm('确定退出当前账号吗？', '退出登录', {
    confirmButtonText: '退出登录', cancelButtonText: '取消',
  }).then(() => true, () => false)
  if (confirmed) emit('logout')
}
</script>

<template>
  <button type="button" class="account-button" popovertarget="account-menu" aria-label="用户菜单"
    :aria-description="store.currentUser.name" :title="store.currentUser.name">
    <span class="account-avatar">{{ store.currentUser.initials }}</span>
    <span class="account-name">{{ store.currentUser.name }}</span>
    <ChevronDown :size="13" class="account-chevron" aria-hidden="true" />
  </button>
  <div id="account-menu" ref="menu" class="account-menu" popover="auto">
    <div class="account-summary">
      <span class="account-avatar" aria-hidden="true">{{ store.currentUser.initials }}</span>
      <div>
        <strong :title="store.currentUser.name">{{ store.currentUser.name }}</strong>
        <span :title="store.currentUser.loginName || store.currentUser.id">{{ store.currentUser.loginName || store.currentUser.id }}</span>
      </div>
    </div>
    <hr />
    <button type="button" aria-haspopup="dialog" @click="menu?.hidePopover(); settingsOpen = true">
      <Settings :size="17" aria-hidden="true" />设置
    </button>
    <button type="button" class="logout" aria-haspopup="dialog" @click="logout">
      <LogOut :size="17" aria-hidden="true" />退出登录
    </button>
    <hr />
    <button type="button" aria-label="切换账号" aria-describedby="switch-account-note" aria-haspopup="dialog"
      @click="menu?.hidePopover(); emit('switch')">
      <ArrowLeftRight :size="17" aria-hidden="true" />切换账号
      <span id="switch-account-note" class="demo-tag">无该功能，仅原型演示</span>
    </button>
  </div>

  <PersonalSettingsDialog v-model="settingsOpen" v-model:theme="theme" />
</template>

<style scoped>
.account-button {
  display: flex; align-items: center; gap: 7px; padding: 4px 7px; border: 0; border-radius: 9px;
  color: var(--text); background: transparent; font-weight: 600;
}
.account-name { max-width: 8em; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.account-chevron { flex: none; color: var(--muted); transition: transform .16s; }
.account-button:hover:not(:has(+ :popover-open)) { background: var(--surface-muted); }
.account-button:has(+ :popover-open) { background: var(--soft); color: var(--accent); }
.account-button:has(+ :popover-open) .account-avatar { background: var(--surface); }
.account-button:has(+ :popover-open) .account-chevron { color: inherit; transform: rotate(180deg); }
.account-menu {
  inset: calc(var(--shell-header-height) + 4px) var(--header-inset) auto auto;
  width: 268px; max-height: calc(var(--shell-body-height) - 12px); margin: 0; padding: 7px;
  color: var(--text); background: var(--surface); border: 1px solid var(--line); border-radius: 14px;
  box-shadow: 0 12px 32px #1f2d4817, 0 2px 7px #1f2d480d;
}
.account-summary { display: flex; align-items: center; gap: 11px; padding: 10px 11px 7px; }
.account-summary .account-avatar { width: 38px; height: 38px; font-size: 16px; }
.account-summary > div { display: grid; min-width: 0; gap: 2px; color: var(--muted); font-size: 13px; }
.account-summary > div > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.account-summary strong { color: var(--text); font-size: 15px; font-weight: 600; }
.account-menu button {
  display: flex; align-items: center; gap: 11px; width: 100%; min-height: 40px;
  padding: 0 12px; background: transparent; color: var(--text); border: 0; border-radius: 8px;
}
.account-menu button svg { color: var(--muted); stroke-width: 1.8; }
.account-menu button:is(:hover, :focus-visible) { color: var(--accent); background: var(--soft); outline-offset: -1px; }
.account-menu .logout:is(:hover, :focus-visible) { color: #bd3434; background: #fff2f2; }
.account-menu button:is(:hover, :focus-visible) svg { color: inherit; }
.account-menu hr { margin: 6px 10px; border: 0; border-top: 1px solid var(--line); }
.demo-tag { margin-left: auto; padding: 2px 6px; border-radius: 5px; color: var(--muted); background: #f3f5f9; font-size: 11px; }
@media (max-width: 700px) {
  .account-button { padding: 3px; }
  .account-name, .account-chevron { display: none; }
}
</style>
