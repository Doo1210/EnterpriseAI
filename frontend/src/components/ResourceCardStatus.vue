<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { ElTooltip } from 'element-plus'

const props = defineProps<{ status: string; reason?: string }>()
const tooltip = useTemplateRef<InstanceType<typeof ElTooltip>>('tooltip')
const touchOnly = window.matchMedia('(hover: none)').matches
const statusHints: Record<string, string> = {
  已停用: '该资源已停用，重新启用后才能使用。',
  未连接: '尚未建立可用连接，请检查接入配置。',
  异常: '连接异常，请检查接入配置和服务状态。',
  待检测: '当前接入配置尚未通过连接检测。',
  待升级: '授权版本落后于组织版本，请先升级授权版本再调整授权范围。',
}
const hint = computed(() => {
  const reason = props.reason?.trim()
  if (props.status === '待升级' && reason) return `${statusHints.待升级}\n${reason}`
  return reason || statusHints[props.status]
})
</script>

<template>
  <ElTooltip v-if="hint" ref="tooltip" :content="hint" :trigger="touchOnly ? 'click' : ['hover', 'focus']" placement="top"
    :show-after="touchOnly ? 0 : 180" :hide-after="80" :persistent="false" popper-class="resource-status-tip">
    <span class="card-state" :data-status="status" tabindex="0" @click.stop @keydown.esc.stop="tooltip?.onClose()"><slot />{{ status }}</span>
  </ElTooltip>
  <span v-else class="card-state" :data-status="status"><slot />{{ status }}</span>
</template>

<style scoped>
.card-state {
  display: inline-flex; align-items: center; gap: 3px; flex: none;
  padding: 2px 8px; border-radius: var(--radius-pill);
  background: #eff1f4; color: #555e6d;
  font-size: 12px; line-height: 16px; font-weight: 500; white-space: nowrap;
}
.card-state[tabindex] { position: relative; z-index: 1; cursor: help; }
.card-state:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
:global(.el-popper.resource-status-tip) {
  max-width: min(340px, calc(100vw - 32px)); white-space: pre-line; overflow-wrap: anywhere; line-height: 1.6;
}
.card-state[data-status="已停用"] { background: #e9edf3; color: #525e72; }
.card-state[data-status="默认停用"] { background: #eeeaf1; color: #65586e; }
.card-state[data-status="待升级"] { background: #fff0da; color: #8b4c06; }
.card-state[data-status="待检测"] { background: #fbf4d5; color: #76600d; }
.card-state[data-status="审核中"] { background: #eaeefe; color: #4655a2; }
.card-state[data-status="未通过"] { background: #fbeaea; color: #9a3535; }
.card-state[data-status="待发布"] { background: #e2f3fb; color: #276782; }
.card-state[data-status="待启用"] { background: #ecf3e8; color: #526a3a; }
.card-state[data-status="高敏"] { background: #fbe7f0; color: #963761; }
.card-state[data-status="异常"] { background: #fce6e6; color: #a53037; }
.card-state[data-status="未连接"] { background: #fceae1; color: #984526; }
.card-state[data-status="暂不可用"] { background: #f3e9ed; color: #82435b; }
.card-state[data-status="额度不足"] { background: #fbe7d8; color: #9a4317; }
@container (max-width: 320px) {
  .card-state { padding-inline: 6px; }
}
</style>
