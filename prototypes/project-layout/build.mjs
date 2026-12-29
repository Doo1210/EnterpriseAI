import {writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {build} from '../../frontend/node_modules/vite/dist/node/index.js'
import vue from '../../frontend/node_modules/@vitejs/plugin-vue/dist/index.mjs'
const here = fileURLToPath(new URL('.',import.meta.url))
const root = fileURLToPath(new URL('../../frontend/',import.meta.url))
const [{output}] = await build({
  root, configFile:false, plugins:[vue()], logLevel:'warn',
  resolve:{alias:{'@':root+'src'},dedupe:['vue','lucide-vue-next','vue-router','pinia','element-plus']},
  define:{'process.env.NODE_ENV':'"production"'},
  build:{write:false,cssCodeSplit:false,lib:{entry:here+'main.js',name:'ProjectLayout',formats:['iife'],fileName:'studio'}}
})
const css=output.find(o=>o.fileName.endsWith('.css')).source
const js=output.find(o=>o.type==='chunk').code.replaceAll('</script','<\\/script')
await writeFile(here+'项目开发.html',`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';img-src data:;form-action 'none'">
<title>项目开发 · 企业 AI 应用中台</title><style>${css}</style></head><body><div id="app"></div><script>${js}</script></body></html>`)
