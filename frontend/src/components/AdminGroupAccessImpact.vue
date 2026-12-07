<script setup lang="ts">
import { computed } from 'vue'
import type { GroupAccessImpact } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'

const props = defineProps<{ items: GroupAccessImpact[] }>()
const platform = usePlatformStore()
const names = computed(() => new Map(platform.users.map(user => [user.id, user.name])))
const memberNames = (ids: string[]) => ids.map(id => names.value.get(id) ?? id).join('、') || '无'
</script>

<template>
  <section v-if="props.items.length" class="group-impact" aria-label="授权影响预览" aria-live="polite">
    <h3>授权影响预览</h3>
    <div v-for="item in props.items" :key="item.id" class="group-impact-item">
      <strong>{{ item.name }}</strong>
      <dl>
        <div><dt>获得使用权 · {{ item.added.length }} 人</dt><dd>{{ memberNames(item.added) }}</dd></div>
        <div><dt>失去使用权 · {{ item.removed.length }} 人</dt><dd>{{ memberNames(item.removed) }}</dd></div>
        <div><dt>仍有使用权 · {{ item.retained.length }} 人</dt><dd>{{ memberNames(item.retained) }}</dd></div>
      </dl>
    </div>
  </section>
</template>

<style scoped>
.group-impact { padding: 12px; border: 1px solid var(--line); border-radius: 8px; }
.group-impact h3 { margin: 0 0 8px; font-size: 14px; }
.group-impact-item + .group-impact-item { margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--line); }
.group-impact-item > strong { font-size: 13px; overflow-wrap: anywhere; }
.group-impact dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 140px), 1fr)); gap: 8px; margin: 8px 0 0; font-size: 13px; }
.group-impact dt { color: var(--muted); }
.group-impact dd { margin: 4px 0 0; overflow-wrap: anywhere; }
</style>
