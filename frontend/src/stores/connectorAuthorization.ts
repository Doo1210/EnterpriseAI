import { defineStore } from 'pinia'
import { createApp, h, shallowReactive, watchEffect } from 'vue'
import { ElMessage } from 'element-plus'
import ConnectorAuthorizationPage from '@/views/ConnectorAuthorizationPage.vue'
import { useConnectorAccountsStore } from './connectorAccounts'
import { usePlatformStore } from './platform'

// 仅在用户点击时打开本地演示页。窗口与本次授权一一对应，不在地址或浏览器存储中传递账号数据。
export const useConnectorAuthorization = defineStore('connector-authorization', () => {
  const accounts = useConnectorAccountsStore()
  const platform = usePlatformStore()
  const pages = shallowReactive(new Map<string, { id: string; tab: Window; dispose: () => void }>())
  const blocked = shallowReactive(new Map<string, string>())

  watchEffect(() => {
    for (const [attemptId, page] of pages) {
      if (accounts.inspect(page.id)?.pending?.id !== attemptId) page.dispose()
    }
    for (const [id, attemptId] of blocked) {
      if (accounts.inspect(id)?.pending?.id !== attemptId) blocked.delete(id)
    }
  })

  function finish(id: string, attemptId: string, outcome: 'accept' | 'reject', alternate: boolean) {
    const view = accounts.inspect(id)
    if (!view || view.pending?.id !== attemptId) return
    if (accounts.complete(id, attemptId, outcome, alternate) && outcome === 'accept') {
      ElMessage.success(view.pending.operation === 'link' ? '已关联应用，请继续登录飞书' : view.connection.name + ' 已连接')
    }
  }

  function open(id: string) {
    const view = accounts.inspect(id)
    const attempt = view?.pending
    if (!view || !attempt || attempt.operation === 'check') return
    const previous = pages.get(attempt.id)
    if (previous && !previous.tab.closed) {
      previous.tab.focus()
      return
    }
    const tab = window.open('', '_blank')
    if (!tab) {
      blocked.set(id, attempt.id)
      return
    }
    blocked.delete(id)
    tab.opener = null
    const doc = tab.document
    doc.title = view.connection.name + ' · 模拟授权'
    doc.documentElement.lang = 'zh-CN'
    const viewport = doc.createElement('meta')
    viewport.name = 'viewport'
    viewport.content = 'width=device-width, initial-scale=1'
    doc.head.append(viewport)
    for (const css of document.querySelectorAll('link[rel="stylesheet"],style')) doc.head.append(css.cloneNode(true))
    const member = platform.currentUser.name
    const app = createApp({ render: () => h(ConnectorAuthorizationPage, {
      view, member, onFinish: (outcome, alternate) => finish(id, attempt.id, outcome, alternate),
    }) })
    app.mount(doc.body.appendChild(doc.createElement('div')))
    // 手动关闭授权页只离开页面，保留详情里的「打开页面」和「取消」。
    const release = () => {
      if (pages.get(attempt.id)?.tab !== tab) return
      pages.delete(attempt.id)
      app.unmount()
      window.removeEventListener('pagehide', dispose)
    }
    const dispose = () => {
      release()
      if (!tab.closed) tab.close()
    }
    pages.set(attempt.id, { id, tab, dispose })
    tab.addEventListener('pagehide', release, { once: true })
    window.addEventListener('pagehide', dispose, { once: true })
  }

  function begin(id: string, operation?: 'link' | 'login') {
    const view = accounts.inspect(id)
    if (!view) return
    const step = operation ?? (view.provider === 'feishu' && !view.app ? 'link' : 'login')
    if (accounts.begin(id, step)) open(id)
  }

  return { begin, open, finish, blocked }
})
