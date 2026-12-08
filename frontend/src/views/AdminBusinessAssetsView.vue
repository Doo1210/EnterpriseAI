<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
</script>

<template>
  <section class="page-surface page-with-control-inset list-page" aria-label="业务资产管理">
    <PageHeader title="业务资产管理" />
    <div class="page-body">
      <el-empty description="业务资产目录待接入" :image-size="80" />
    </div>
  </section>
</template>
