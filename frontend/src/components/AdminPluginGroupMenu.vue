<script setup lang="ts">
import { Ellipsis, PackageOpen, Pencil } from 'lucide-vue-next'

defineProps<{ name: string }>()
defineEmits<{ rename: []; dissolve: [] }>()
</script>

<template>
  <el-dropdown trigger="click" placement="bottom-end" :persistent="false">
    <button type="button" class="package-more" :aria-label="'更多操作：' + name"><Ellipsis :size="19" /></button>
    <template #dropdown>
      <el-dropdown-menu>
        <el-dropdown-item :icon="Pencil" @click="$emit('rename')">重命名</el-dropdown-item>
        <el-dropdown-item :icon="PackageOpen" @click="$emit('dissolve')">解散插件包</el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>
