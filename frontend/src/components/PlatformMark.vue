<script setup lang="ts">
import squareLogo from '@/assets/square-logo.svg'

defineProps<{ logo: string; square?: boolean }>()
</script>

<template>
  <img v-if="logo || square" class="platform-mark" :class="{ square }" :src="logo || squareLogo" alt="" />
  <svg v-else class="platform-mark" viewBox="0 0 128 32" aria-hidden="true">
    <path fill="#274cd6" d="M28 2h17l18 22-12 6zM70 2h17l18 22-12 6z" />
    <path fill="#2e5bff" d="M1 30 22 5q2.5-3 7-3h16L24 27q-2.5 3-7 3zM43 30 64 5q2.5-3 7-3h16L66 27q-2.5 3-7 3z" />
    <path fill="#6284ff" d="M85 30 106 5q2.5-3 7-3h14l-21 25q-2.5 3-7 3z" />
  </svg>
</template>

<style scoped>
.platform-mark { display: block; width: 100%; aspect-ratio: 4 / 1; object-fit: contain; }
.platform-mark.square { aspect-ratio: 1; }
</style>
