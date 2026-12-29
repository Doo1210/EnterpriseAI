<script setup lang="ts">
import { ArrowLeft, ArrowUp, Bot, Clock, Folder, Plus, UsersRound, ShieldCheck, Blocks, Settings2, EyeOff } from 'lucide-vue-next'
import { portalMenus } from '@/stores/organizationRoles'
import type { OrganizationAppearance } from '@/organizationAppearance'
import LoginBackdrop from './LoginBackdrop.vue'
import PlatformMark from './PlatformMark.vue'

defineProps<{ appearance: Omit<OrganizationAppearance, 'name'>; screen: 'login' | 'portal' | 'admin'; compact: boolean }>()
const portalItems = [[Bot, '我的助理'], [Folder, '工作空间'], [Clock, '自动化任务']] as const
const adminItems = [[UsersRound, '用户管理'], [ShieldCheck, '角色与权限'], [Blocks, '用户分组']] as const
</script>

<template>
  <div class="appearance-preview" aria-hidden="true">
    <div v-if="screen === 'login'" class="login-preview">
      <LoginBackdrop :image="appearance.loginBackground" />
      <div class="preview-card">
        <PlatformMark :logo="appearance.logo" />
        <div class="subtitle">使用企业账号登录</div>
        用户名
        <div class="mock-field">请输入用户名</div>
        <span class="link">忘记密码？</span>密码
        <div class="mock-field">请输入密码<EyeOff /></div>
        <span class="link">换一张</span>图形验证码
        <div class="captcha"><div class="mock-field">请输入验证码</div><b>D 4 C 3</b></div>
        <div class="action">登录</div>
      </div>
    </div>
    <div v-else class="shell-preview" :class="{ compact }">
      <div class="preview-header">
        <PlatformMark :logo="compact ? appearance.compactLogo : appearance.logo" :square="compact" />
        <span v-if="screen === 'admin'" class="admin-home">管理后台</span>
        <b v-else class="active">{{ portalMenus.work.name }}</b>
        <span v-if="screen === 'portal'">{{ portalMenus.resources.name }}</span>
        <span v-if="screen === 'admin'" class="mode"><ArrowLeft />返回工作门户</span>
        <span v-else class="mode"><Settings2 />管理后台</span>
        <span class="avatar">林</span>
      </div>
      <div class="preview-side">
        <div v-if="screen === 'portal'" class="action"><Plus /><span>新建会话</span></div>
        <small v-else>组织与用户</small>
        <div v-for="([icon, title], i) in screen === 'admin' ? adminItems : portalItems" :key="title"
          :class="{ active: screen === 'admin' && !i }"><component :is="icon" /><span>{{ title }}</span></div>
        <hr /><small>{{ screen === 'admin' ? '系统设置' : '会话' }}</small>
        <div v-if="screen === 'admin'"><Settings2 /><span>外观设置</span></div>
        <div v-else><Folder /><span>默认工作目录</span></div>
      </div>
      <div v-if="screen === 'portal'" class="preview-chat">
        <strong>有什么需要帮忙？</strong>
        <div class="context"><Folder />默认工作目录<Bot />通用助理</div>
        <div class="composer">给助理发消息，输入 / 调用指令
          <div><Plus /><span class="action"><ArrowUp /></span></div>
        </div>
      </div>
      <div v-else class="preview-members">
        <div><strong>用户管理</strong><span class="action"><Plus />新增用户</span></div>
        <table>
          <thead><tr><th>姓名</th><th>所属部门</th><th>角色</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>
            <tr v-for="[person, department, role] in [['林知远', '产品与交付中心', '系统管理员'], ['周可欣', '客户服务部', '普通用户'], ['宋予安', '客户服务部', '普通用户']]" :key="person">
              <td>{{ person }}</td><td>{{ department }}</td><td>{{ role }}</td><td><i class="preview-switch" :class="{ disabled: role === '系统管理员' }"></i></td>
              <td class="operations"><span class="theme-link">查看资源</span><span v-if="role === '普通用户'" class="danger-link">删除</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<style scoped>
.appearance-preview {
  container-type: inline-size; overflow: hidden; border-radius: 12px; border: 1px solid var(--admin-stroke);
  background: white; color: var(--text); user-select: none; pointer-events: none;
}
.login-preview, .shell-preview { position: relative; isolation: isolate; display: grid; aspect-ratio: 1.36; font-size: 1.68cqi; }
.login-preview { place-items: center; }
.preview-card {
  width: 44%; background: white; border-radius: 1.1em; padding: 2em 2.3em 2.3em;
  box-shadow: 0 1.2em 3.5em #1f232914;
  border: 1px solid var(--line);
}
strong { display: flex; align-items: center; gap: .45em; overflow: hidden; }
.preview-card .platform-mark { width: 52%; margin: 0 auto; }
.subtitle { text-align: center; color: var(--muted); margin: .55em 0 1.75em; }
.link { float: right; font-size: .92em; color: var(--link); }
.mock-field {
  display: flex; align-items: center; justify-content: space-between; border: 1px solid var(--line);
  height: 3.1em; padding-inline: .8em; border-radius: .58em; margin: .45em 0 1.15em; color: var(--hint);
}
.captcha { display: grid; grid-template-columns: 1fr 35%; gap: .7em; align-items: center; margin: .45em 0 1.65em; }
.captcha .mock-field { margin: 0; }
.captcha b { display: grid; place-items: center; height: 100%; border-radius: .35em; font-size: 1.37em; font-style: italic; color: var(--text-secondary); background: var(--surface-muted); }
.action { display: flex; align-items: center; justify-content: center; gap: .4em; color: var(--action-ink); background: var(--action-fill); box-shadow: inset 0 0 0 1px var(--action-border); font-weight: 600; border-radius: 2em; }
.preview-card .action { border-radius: .55em; height: 3em; font-size: 1.04em; }
.shell-preview { grid-template: 4.35em 1fr / 23% 1fr; }
.preview-header, .mode, .preview-side div, .context, .composer div, .preview-members > div { display: flex; align-items: center; }
.preview-header { grid-column: 1 / -1; padding: 0 1.25em; gap: 1.25em; }
.preview-header:has(.admin-home) { gap: .93em; }
.preview-header .platform-mark { width: 15%; }
.active { background: var(--soft); color: var(--accent); border-radius: .5em; padding: .6em; }
.avatar { background: var(--surface-pressed); color: var(--accent); border-radius: 50%; padding: .6em; }
.mode { margin-left: auto; gap: .4em; font-size: .92em; }
svg:not(.platform-mark) { width: 1.2em; height: 1.2em; flex: none; }
.preview-side {
  padding: .7em; background: var(--canvas);
  border-inline-end: 1px solid var(--line); border-image: var(--sidebar-divider) 1;
}
.preview-side div { gap: .6em; padding: .7em; margin-bottom: .4em; }
.shell-preview.compact { grid-template-columns: 4em 1fr; }
.compact .preview-header { padding-left: .85em; }
.compact .preview-header .platform-mark { width: 2.3em; }
.compact .preview-side :is(span, small) { display: none; }
.compact .preview-side div { justify-content: center; padding-inline: 0; }
hr { margin: 1.25em 0; border: 0; border-top: 1px solid var(--line); }
small { display: block; margin: 0 0 .8em .75em; color: var(--muted); }
.preview-chat { align-self: center; padding: 0 8% 12%; }
.preview-chat strong { justify-content: center; font-size: 1.8em; }
.context { margin: 1.7em 0 .9em; gap: .55em; }
.context svg { margin-left: 1em; }
.composer { border: 1px solid var(--line-strong); border-radius: 1.4em; padding: 1em; color: var(--muted); }
.composer div, .preview-members > div { justify-content: space-between; }
.composer div { margin-top: 3.1em; }
.composer .action { padding: .5em; }
.preview-members { padding: 1.2em; }
.preview-members strong { font-size: 1.4em; }
.preview-members .action { padding: .65em 1em; }
table { margin-top: 1.4em; width: 100%; border: 1px solid var(--line); border-radius: .6em; overflow: hidden; border-spacing: 0; text-align: left; }
th, td { padding: 1em .6em; white-space: nowrap; }
.operations span + span { margin-left: .9em; }
th { background: var(--admin-header-surface); }
td { border-top: 1px solid var(--line); }
.preview-switch { display: block; border-radius: 2em; background: var(--interactive-blue); padding: .2em; width: 2.5em; }
.preview-switch.disabled { background: var(--line-strong); opacity: .6; }
.preview-switch::after { content: ''; display: block; background: white; width: 1em; height: 1em; border-radius: 50%; margin-left: auto; }
</style>
