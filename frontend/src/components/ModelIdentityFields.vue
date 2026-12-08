<script setup lang="ts">
const name = defineModel<string>('name', { required: true })
const identifier = defineModel<string>('identifier', { required: true })
</script>

<template>
  <div class="model-identity-fields">
    <el-form-item label="模型显示名称">
      <el-input v-model="name" aria-label="模型显示名称" maxlength="60" :placeholder="identifier.trim() || '留空使用模型 ID'" />
    </el-form-item>
    <el-form-item label="模型 ID" required>
      <el-input v-model="identifier" aria-label="模型 ID" placeholder="例如 deepseek-chat" />
    </el-form-item>
  </div>
</template>

<style scoped>
.model-identity-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 14px; }
@media (max-width: 600px) {
  .model-identity-fields { grid-template-columns: minmax(0, 1fr); }
}
</style>
