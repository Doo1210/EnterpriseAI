<script setup lang="ts">
import { computed } from 'vue'
import { connectorIconUrl } from '@/connectorIcons'
import { pluginTypeLabel } from '@/extensionCatalog'
import { Blocks, Bot, Box, Cpu, LibraryBig, Link2, ListChecks, PanelsTopLeft, Server, Waypoints, Wrench, type LucideIcon } from 'lucide-vue-next'
import type { ResourceCardKind } from '@/resourceCard'
import { assistantIconOption } from '@/assistantIcons'

const props = defineProps<{ kind: ResourceCardKind; assistantIconId?: string; connectorId?: string }>()
const logo = computed(() => props.kind === '连接器' && props.connectorId ? connectorIconUrl(props.connectorId) : undefined)
const icons: Record<ResourceCardKind, LucideIcon> = {
  助理: Bot, 模型: Cpu, 技能: ListChecks, MCP: Waypoints, 知识: LibraryBig,
  工具: Wrench, 连接器: Link2, 能力扩展: Blocks, 会话扩展: Box, 工作台: PanelsTopLeft, 可调用服务: Server,
}
</script>

<template>
  <span class="resource-card-icon" :class="{ branded: logo }" :data-kind="kind" :title="pluginTypeLabel(kind)" role="img" :aria-label="pluginTypeLabel(kind)">
    <img v-if="logo" :src="logo" alt="" />
    <component v-else :is="kind === '助理' && assistantIconId ? assistantIconOption(assistantIconId).icon : icons[kind]"
      :size="23" :stroke-width="1.8" aria-hidden="true" />
  </span>
</template>

<style scoped>
.resource-card-icon {
  display: grid; place-items: center; flex: none; width: 40px; height: 40px;
  color: var(--card-ink); background: var(--card-tint); border-radius: 12px;
}
.resource-card-icon.branded { background: #fff; box-shadow: inset 0 0 0 1px #00000014; }
.resource-card-icon img { width: 75%; height: 75%; object-fit: contain; }
.resource-card-icon[data-kind="助理"] { border-radius: 50%; }
.resource-card-icon[data-kind="知识"] {
  border-radius: 5px 10px 10px 5px;
  box-shadow: inset 4px 0 color-mix(in srgb, currentColor 14%, transparent);
}
.resource-card-icon[data-kind="工作台"] { border-radius: 9px; }
.resource-card-icon :deep(rect),
.resource-card-icon[data-kind="工具"] :deep(svg),
.resource-card-icon[data-kind="能力扩展"] :deep(svg) {
  fill: color-mix(in srgb, currentColor 13%, transparent);
}
.resource-card-icon[data-kind="MCP"] :deep(circle) { fill: var(--surface); }
</style>
