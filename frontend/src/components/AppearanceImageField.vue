<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { Upload } from 'lucide-vue-next'
import { imageFormats, imageLimits, readAppearanceImage, type AppearanceImage } from '@/organizationAppearance'
import LoginBackdrop from './LoginBackdrop.vue'
import PlatformMark from './PlatformMark.vue'

const props = defineProps<{ kind: AppearanceImage }>()
const image = defineModel<string>({ required: true })
const busy = defineModel<boolean>('busy', { required: true })
const isLogo = computed(() => props.kind === 'logo')
const label = computed(() => isLogo.value ? '平台 logo' : '登录页背景')
const acceptedTypes = Object.keys(imageFormats).join(',')
const formatLabels = Object.values(imageFormats).join('、')
const picker = useTemplateRef<HTMLInputElement>('picker')
const error = ref('')
const dragging = ref(false)

async function choose(file?: File) {
  dragging.value = false
  if (!file || busy.value) return
  error.value = ''
  busy.value = true
  try {
    image.value = await readAppearanceImage(file, props.kind)
  } catch (reason) {
    error.value = (reason as Error).message
  } finally {
    busy.value = false
  }
}
function selectFile() {
  const input = picker.value!
  void choose(input.files?.[0])
  input.value = ''
}
</script>

<template>
  <section :aria-label="label" @dragover.prevent="dragging = true" @dragleave="dragging = false"
    @drop.prevent="choose($event.dataTransfer?.files[0])">
    <h2>{{ label }}</h2>
    <div class="image-row">
      <button type="button" class="thumbnail" :class="{ background: !isLogo, dragging }" :disabled="busy"
        :aria-label="'选择' + label + '图片'" @click="picker?.click()">
        <PlatformMark v-if="isLogo" :logo="image" />
        <LoginBackdrop v-else :image="image" />
      </button>
      <div class="image-controls">
        <input ref="picker" hidden type="file" :aria-label="label + ' 图片文件'"
          :accept="acceptedTypes" @change="selectFile" />
        <div class="buttons">
          <el-button :icon="Upload" :loading="busy" @click="picker?.click()">
            {{ image ? '更换' : '上传' }}{{ isLogo ? ' logo' : '背景' }}
          </el-button>
          <el-button v-if="image" link :disabled="busy" :aria-label="'恢复默认' + label"
            @click="image = ''; error = ''">恢复默认</el-button>
        </div>
        <p>{{ formatLabels }}，<span>最大 {{ imageLimits[kind] }} MB</span></p>
        <p>{{ isLogo ? '建议横版 4∶1，位图用 512 × 128 像素' : '建议使用 16∶9 横图，居中裁剪' }}</p>
      </div>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
h2 { margin: 0 0 12px; font-size: 15px; font-weight: 600; }
.image-row, .buttons { display: flex; align-items: center; gap: 16px; }
.buttons { gap: 12px; flex-wrap: wrap; margin-bottom: 6px; }
.buttons .el-button { margin: 0; font-size: 13px; }
.thumbnail {
  flex: none; position: relative; isolation: isolate; display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; overflow: hidden;
  width: 116px; height: 76px; background: var(--surface); border: 1px solid var(--admin-stroke);
  border-radius: 12px; padding: 0;
}
.thumbnail:not(.background) { padding: 8px; }
.thumbnail:hover { border-color: var(--line-strong); }
.dragging { border-color: var(--accent); }
.image-controls { min-width: 0; }
p { margin: 0; font-size: 12px; line-height: 1.65; color: var(--muted); }
p span { white-space: nowrap; }
p[role="alert"] { margin-top: 6px; color: var(--palette-red); }
@container (max-width: 345px) {
  .image-row, .buttons { gap: 8px; }
  .thumbnail { width: 90px; height: 64px; }
  .buttons .el-button { padding-inline: 8px; }
  .buttons .el-button.is-link { padding: 0; }
}
</style>
