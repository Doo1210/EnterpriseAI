<script setup lang="ts">
import { useTemplateRef } from 'vue'
import type { DropdownInstance } from 'element-plus'
import { Ellipsis, FileText, Folder, LogOut, Pencil, Trash2, UsersRound } from 'lucide-vue-next'
import ResourceCardFooter from './ResourceCardFooter.vue'
import type { RouteLocationRaw } from 'vue-router'

defineProps<{
  cards: {
    id: string
    name: string
    description: string
    ownerName: string
    memberCount: number
    fileCount: number
    permission: string
    isOwner: boolean
    to: RouteLocationRaw
  }[]
}>()

const ownerActions = [
  { id: 'edit', label: '编辑空间信息', icon: Pencil, destructive: false },
  { id: 'members', label: '管理成员', icon: UsersRound, destructive: false },
  { id: 'delete', label: '删除空间', icon: Trash2, destructive: true },
] as const
const memberActions = [
  { id: 'members', label: '查看成员', icon: UsersRound, destructive: false },
  { id: 'leave', label: '退出空间', icon: LogOut, destructive: true },
] as const
type SpaceAction = (typeof ownerActions | typeof memberActions)[number]['id']
const emit = defineEmits<{ action: [command: SpaceAction, spaceId: string] }>()
const menus = useTemplateRef<DropdownInstance[]>('menus')

function closeMenu(spaceId: string) {
  const triggerId = 'shared-space-menu-' + spaceId
  menus.value?.find(menu => menu.triggerId === triggerId)?.handleClose()
  document.getElementById(triggerId)?.focus({ preventScroll: true })
}
</script>

<template>
  <ul class="workspace-card-grid" role="list" aria-label="共享空间">
    <li v-for="card in cards" :key="card.id">
      <div class="workspace-card resource-card-elevated" data-resource-kind="共享空间">
        <RouterLink :to="card.to" class="card-link" :aria-labelledby="'shared-space-name-' + card.id"
          :aria-describedby="`shared-space-permission-${card.id} shared-space-owner-${card.id} shared-space-summary-${card.id} shared-space-stats-${card.id}`">
          <div class="card-heading">
            <span class="card-icon"><Folder :size="22" aria-hidden="true" /></span>
            <div class="card-title">
              <div class="card-title-line">
                <span class="card-name" :id="'shared-space-name-' + card.id" :title="card.name">{{ card.name }}</span>
                <span class="workspace-permission-badge" :id="'shared-space-permission-' + card.id" title="我的权限">
                  <span class="visually-hidden">我的权限 </span>{{ card.permission }}
                </span>
              </div>
              <span class="card-owner" :id="'shared-space-owner-' + card.id" :title="card.ownerName">
                <span class="visually-hidden">创建者 </span>{{ card.ownerName }}
              </span>
            </div>
          </div>
          <p v-show="card.description" class="card-description" :id="'shared-space-summary-' + card.id" :title="card.description">{{ card.description }}</p>
        </RouterLink>
        <ResourceCardFooter :id="'shared-space-stats-' + card.id">
          <button type="button" class="card-count member-count" aria-haspopup="dialog"
            :title="card.isOwner ? '管理成员' : '查看成员'"
            :aria-label="`${card.memberCount} 名成员，${card.isOwner ? '管理成员' : '查看成员'}：${card.name}`"
            @click="emit('action', 'members', card.id)">
            <UsersRound :size="14" aria-hidden="true" />{{ card.memberCount }} 名成员
          </button>
          <span class="card-count"><FileText :size="14" aria-hidden="true" />{{ card.fileCount }} 个文件</span>
        </ResourceCardFooter>
      </div>
      <el-dropdown ref="menus" :id="'shared-space-menu-' + card.id" class="card-menu" trigger="click" placement="bottom-end"
        :persistent="false" @command="emit('action', $event, card.id)">
        <button type="button" class="card-menu-trigger" :aria-label="'更多操作：' + card.name" title="更多操作"
          @keydown.esc.stop="closeMenu(card.id)">
          <Ellipsis :size="18" aria-hidden="true" />
        </button>
        <template #dropdown>
          <el-dropdown-menu @keydown.esc.capture.stop="closeMenu(card.id)">
            <el-dropdown-item v-for="action in card.isOwner ? ownerActions : memberActions" :key="action.id"
              :command="action.id" :icon="action.icon" :class="{ 'card-menu-danger': action.destructive }">
              {{ action.label }}
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </li>
  </ul>
</template>

<style scoped>
.workspace-card-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
  padding: var(--page-body-start, 16px) var(--page-control-inline, 16px) 16px;
  list-style: none;
}
.workspace-card-grid > li { --card-menu-size: 28px; position: relative; min-width: 0; }
.workspace-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  min-width: 0;
  padding: 13px;
  color: var(--text);
}
.card-link { display: flex; flex-direction: column; flex: 1; gap: 8px; }
.card-link::before { position: absolute; inset: 0; border-radius: 14px; content: ''; }
.card-link:focus-visible { outline: none; }
.card-link:focus-visible::before { outline: 2px solid var(--accent); outline-offset: 2px; }
.card-heading, .card-description { position: relative; }
.card-heading {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.card-icon {
  display: grid;
  flex: none;
  width: 40px;
  height: 40px;
  place-items: center;
  border-radius: 12px;
  background: var(--card-tint);
  color: var(--card-ink);
}
.card-icon svg { stroke-width: 1.8; fill: color-mix(in srgb, currentColor 12%, transparent); }
.card-title {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1fr);
  gap: 2px;
  min-width: 0;
  padding-inline-end: calc(var(--card-menu-size) + 3px);
}
.card-title-line {
  display: flex;
  align-items: flex-start;
  gap: 6px;
}
.card-name, .card-description {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  min-width: 0;
  overflow-wrap: anywhere;
}
.card-name {
  font-size: 16px;
  font-weight: 650;
  line-height: 22px;
}
.card-owner {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--muted);
  font-size: 12px;
  line-height: 16px;
}
.card-title-line > .workspace-permission-badge { margin-top: 2px; }
.card-description { margin: 0; color: var(--text-secondary); font-size: 13px; line-height: 1.5; }
.card-count { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
.member-count {
  position: relative; padding: 5px 4px; margin: -5px -4px;
  border: 0; border-radius: 5px; color: var(--link); background: transparent;
}
.member-count:is(:hover, :focus-visible) { background: var(--surface-hover); }
.visually-hidden { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.card-menu { position: absolute; inset-block-start: 10px; inset-inline-end: 9px; }
.card-menu-trigger {
  display: grid;
  place-items: center;
  width: var(--card-menu-size);
  height: var(--card-menu-size);
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--muted);
}
.card-menu-trigger:hover, .card-menu-trigger[aria-expanded="true"] {
  color: var(--text);
}
.card-menu-danger { color: var(--el-color-danger); }
@container (max-width: 920px) { .workspace-card-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container (max-width: 580px) { .workspace-card-grid { grid-template-columns: minmax(0, 1fr); } }
@container (max-width: 380px) {
  .workspace-card-grid { gap: 8px; padding-block-end: 12px; }
  .workspace-card { padding-inline: 10px; }
  .card-heading { gap: 7px; }
  .card-name { font-size: 15px; }
}
</style>
