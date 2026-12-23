<script setup lang="ts">
defineProps<{ image: string }>()
const waves = Array.from({ length: 39 }, (_, i) =>
  `M-20 ${207 + i * 5.7} C160 ${198 + i * 1.1} 258 ${460 - i * 3.4} 545 ${320 - i * 1.1} S730 ${140 + i * 8.4} 920 ${149 + i * 5.3}`)
</script>

<template>
  <div class="login-backdrop" aria-hidden="true">
    <img v-if="image" :src="image" alt="" />
    <svg v-else class="login-waves" viewBox="0 0 900 510" preserveAspectRatio="none" fill="none">
      <path v-for="path in waves" :key="path" :d="path" stroke="currentColor" vector-effect="non-scaling-stroke" />
    </svg>
  </div>
</template>

<style scoped>
.login-backdrop {
  position: absolute; inset: 0; z-index: -1; pointer-events: none;
  background: radial-gradient(ellipse at 45% 0%, var(--surface), transparent 78%),
    linear-gradient(145deg, var(--surface-muted), var(--surface-pressed));
}
img, svg { display: block; width: 100%; height: 100%; object-fit: cover; }
.login-waves {
  color: var(--hint); opacity: .22;
  mask-image: linear-gradient(to right, #000, transparent 47%, transparent 53%, #000);
}
</style>
