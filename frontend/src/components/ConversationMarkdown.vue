<script lang="ts">
import { Marked } from 'marked'

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!)
}

function makeMarkdown(resolveFile?: (href: string) => string | undefined, copyCode = false) {
  return new Marked({
    breaks: true,
    renderer: {
      ...(copyCode ? {
        code: ({ text }: { text: string }) => '<div class="code-sample"><button type="button" data-copy-code>复制代码</button><pre><code>'
          + escapeHtml(text) + '</code></pre></div>',
      } : {}),
      html: ({ text }) => escapeHtml(text),
      image: ({ text }) => escapeHtml(text),
      link({ href, tokens }) {
        const label = this.parser.parseInline(tokens)
        const file = resolveFile?.(href)
        if (file) return `<a href="#" data-package-file="${escapeHtml(file)}">${label}</a>`
        if (!/^https?:\/\//i.test(href)) return label
        return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`
      },
    },
  })
}
const markdown = makeMarkdown()
const chatMarkdown = makeMarkdown(undefined, true)
</script>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ text: string; resolveFile?: (href: string) => string | undefined; copyCode?: boolean }>()
const emit = defineEmits<{ file: [path: string]; copy: [code: string] }>()
const rendered = computed(() => (props.resolveFile ? makeMarkdown(props.resolveFile, props.copyCode) : props.copyCode ? chatMarkdown : markdown).parse(props.text, { async: false }))
function followFile(event: MouseEvent) {
  if (!(event.target instanceof Element)) return
  if (props.copyCode && event.target.matches('button[data-copy-code]')) {
    emit('copy', event.target.nextElementSibling?.textContent || '')
    return
  }
  if (!props.resolveFile) return
  const path = event.target.closest<HTMLElement>('[data-package-file]')?.dataset.packageFile
  if (path) {
    event.preventDefault()
    emit('file', path)
  }
}
</script>

<template>
  <div class="conversation-markdown" v-html="rendered" @click="followFile"></div>
</template>

<style scoped>
.conversation-markdown { min-width: 0; overflow-wrap: anywhere; line-height: 1.75; }
.conversation-markdown > :deep(:first-child) { margin-top: 0; }
.conversation-markdown > :deep(:last-child) { margin-bottom: 0; }
.conversation-markdown :deep(p) { margin: 0 0 10px; }
.conversation-markdown :deep(:is(h1, h2, h3, h4, h5, h6)) { margin: 16px 0 6px; font-size: 1.12em; line-height: 1.45; }
.conversation-markdown :deep(:is(ol, ul)) { margin: 6px 0 12px; padding-inline-start: 1.45em; }
.conversation-markdown :deep(blockquote) { margin: 8px 0; padding: 2px 10px; border-inline-start: 2px solid var(--line); color: var(--muted); }
.conversation-markdown :deep(a) { color: var(--link); text-decoration: underline; }
.conversation-markdown :deep(pre) { overflow: auto; margin: 10px 0; padding: 12px; border: 1px solid var(--line); border-radius: var(--radius-surface); background: var(--surface-muted); }
.conversation-markdown :deep(code) { padding: 2px 4px; border-radius: 3px; background: var(--surface-muted); font-size: .92em; }
.conversation-markdown :deep(.code-sample) { display:grid; justify-items:end; min-width:0; grid-template-columns:minmax(0,1fr); margin:10px 0; }
.conversation-markdown :deep(.code-sample pre) { width:100%; margin:0; }
.conversation-markdown :deep(.code-sample button) { color:var(--muted); border:0; background:none; padding:3px; font-size:12px; }
.conversation-markdown :deep(.code-sample button:hover) { color:var(--accent); }
.conversation-markdown :deep(pre code) { padding: 0; background: transparent; }
.conversation-markdown :deep(table) { display: block; overflow: auto; margin: 10px 0; border-collapse: collapse; }
.conversation-markdown :deep(:is(th, td)) { padding: 6px 10px; border: 1px solid var(--line); text-align: start; }
.conversation-markdown :deep(th) { background: var(--surface-muted); }
</style>
