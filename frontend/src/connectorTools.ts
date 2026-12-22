export type ConnectorTool = [name: string, description: string, parameters?: string]

export const mcpOperations: Record<string, [name: string, description: string, parameters: string][]> = {
  'mcp-files': [['list_files', '列出工作目录中可访问的文件', '目录路径'], ['read_file', '读取单个文件内容', '相对路径']],
  'demo-mcp-project-search': [['search_project_docs', '按项目检索获授权的资料', '项目编号、关键词'], ['read_doc_summary', '读取单份文档的摘要与引用', '文档标识']],
  'demo-mcp-document-versions': [['list_versions', '查询已登记的文档版本', '文档标识'], ['get_change_summary', '读取指定版本的变更记录', '文档标识、版本号']],
  'demo-mcp-procurement-ledger': [['get_purchase_order', '查询订单信息及到货状态', '订单号'], ['search_suppliers', '按受权范围查询供应商', '供应商名称、品类']],
  'demo-mine-assigned-mcp': [['list_delivery_documents', '按项目列出交付材料', '项目编号、交付阶段'], ['read_delivery_manifest', '读取交付清单和签收状态', '清单编号']],
  'demo-mine-assigned-mcp-collaboration': [['list_team_milestones', '按团队和日期范围读取里程碑', '团队、起止日期'], ['read_plan_summary', '读取团队计划的负责人和待确认节点', '计划编号']],
  'demo-mine-assigned-mcp-documents': [['search_internal_policy', '检索获授权的企业制度', '关键词、业务分类'], ['read_policy_section', '读取制度规定和引用位置', '制度编号、章节']],
  'demo-mcp-quality-records': [['search_quality_lots', '按物料和日期查找质检批次', '物料编号、日期范围'], ['get_quality_issue', '读取检验异常和复核结果', '异常编号']],
}

export const connectorOperations: Record<string, ConnectorTool[]> = {
  'connection-demo-erp-material': [['查询物料', '按物料编码读取规格、单位及启停状态', '物料编码']],
  'connection-demo-quality-results': [['查询质检结果', '按批次读取检验结论、异常项目和复核进度', '批次']],
  'connection-demo-project-notifications': [['订阅项目通知', '订阅获授权的项目里程碑与交付提醒']],
  'connection-demo-supplier-directory': [['查询供应商档案', '查询已授权供应商的档案和资质有效期']],
  'connection-demo-material-lookup': [['查询物料编码', '按物料编码查询规格、计量单位及替代料', '物料编码']],
  'connection-demo-department-bulletins': [['查看部门公告', '查看本部门已发布的公告']],
  'connection-demo-contract-archive': [['查询合同档案', '查询合同编号对应的版本、归档状态和日期', '合同编号']],
  'connection-demo-production-progress': [['查询生产进度', '按批次查询工序排期和完成进度', '批次']],
  'connection-demo-ticket-alerts': [['接收工单通知', '接收服务工单派发、待复核和结案提醒']],
  'connection-demo-erp-procurement': [
    ['查询采购订单', '读取采购明细、供应商交期和收货进度', '采购订单号'],
    ['查询可用库存', '读取物料的可用数量和预留数量', '物料编码、工厂'],
  ],
  'connection-demo-mes-production': [
    ['查询工单进度', '读取工序报工、合格数量和当前进度', '生产工单号'],
    ['查询产线异常', '列出待处理的停机或生产异常记录', '产线、日期'],
  ],
  'connection-demo-qms-quality': [
    ['读取检验报告', '查询批次检验项目和判定结论', '批次号'],
    ['跟踪质量整改', '核对不合格项的处置结果和复核状态', '不合格单号'],
  ],
}
