// 在独立示例中复用前端原型的 Vue 组件，打包为可离线打开的单个文件。
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from '../../frontend/node_modules/vite/dist/node/index.js'
import vue from '../../frontend/node_modules/@vitejs/plugin-vue/dist/index.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const root = fileURLToPath(new URL('../../frontend/', import.meta.url))
const [{ output }] = await build({
  configFile: false, root, logLevel: 'warn', plugins: [vue()],
  resolve: {
    alias: [
      // 分页逻辑只需要演示账号，无需引入整个应用的路由和数据。
      { find: '@/stores/platform', replacement: here + 'session.js' },
      { find: 'vue-router', replacement: here + 'session.js' },
      { find: '@', replacement: root + 'src' },
    ],
    dedupe: ['vue', 'lucide-vue-next'],
  },
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    write: false, cssCodeSplit: false,
    lib: { entry: here + 'main.js', formats: ['iife'], name: 'ModelAccess', fileName: 'preview', cssFileName: 'preview' },
  },
})
const css = output.find(o => o.fileName.endsWith('.css')).source
const js = output.find(o => o.type === 'chunk').code.replaceAll('</script', '<\\/script')
await writeFile(here + '模型接入预览.html', `<!DOCTYPE html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:; form-action 'none'">
<title>接入模型 · 企业 AI 应用中台</title>
<style>${css}</style></head>
<body><div id="app"></div><script>${js}</script></body></html>\n`)
