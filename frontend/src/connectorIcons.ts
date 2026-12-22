// 图标来自 DeepSeek Harness 的 packages/connector/<key>/icon.svg。多个产品共用 OAuth，按连接器 ID 匹配。
const connectorIcons = new Map<string, string>(
  ['feishu', 'wecom', 'dingtalk', 'tencent-meeting', 'notion', 'tencent-docs', 'linear']
    .map(key => [`connection-demo-${key}`, `${import.meta.env.BASE_URL}connector-icons/${key}.svg`]),
)

export function connectorIconUrl(id: string) {
  return connectorIcons.get(id)
}
