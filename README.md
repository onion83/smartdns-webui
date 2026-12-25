# SmartDNS WebUI

[SmartDNS Pro Max](https://github.com/onion83/smartdns-pro-max)（基于 [pymumu/smartdns](https://github.com/pymumu/smartdns) 的增强分支）的配套 WebUI 前端源码仓。

## 主要特性

- **可拖拽仪表盘**：基于 `react-grid-layout` 的响应式网格布局（`localStorage` 持久化），含每小时查询（对比昨日）、每日查询、服务器组查询延时气泡图、应答结果分布堆叠柱图、记录类型分布横向柱图、域名组占比与 Top 客户端/域名
- **查询日志与缓存管理**：多维筛选查询日志、上游服务器状态、客户端管理、缓存域名弹窗（搜索/重置、qtype 类型映射、点击复制、单条与批量删除）
- **数据库维护**（边栏独立页面）：适配设置库与查询日志库分离，支持在线双库备份/删除、按保留天数清理、完整性检查（`quick_check`）、统计重算与 `VACUUM` 压缩
- **Geosite 维护**（边栏独立页面）：`geosite-dat` 文本列表浏览、在线编辑与错误定位；配置 `geosite-db` 后额外提供 `geosite.dat*` 入口，按 diff 检查更新二进制数据库并查看最后更新时间、原始/加载记录与分组、文件大小及进程 RSS（见主仓 [Geosite 配置说明](https://github.com/onion83/smartdns-pro-max/blob/feature/geosite/doc/geosite-config.md)、[GeoSite 数据库与核心域名选择器](https://github.com/onion83/smartdns-pro-max/blob/feature/geosite/doc/geosite-db.md)）
- **规则检查器**（边栏独立页面）：共用后端真实查询管线，展示规则匹配链、SOA TTL、各上游服务器真实结果与 DAG 执行链
- **配置在线编辑**：主配置与子配置多文件切换、CodeMirror 语法高亮（含 `geosite-db`），保存前经后端完整上下文预校验并原子写入
- **多语言与主题**：支持 `en` / `zh-CN` / `de-DE` 与浅色/深色主题切换

## 技术栈

Next.js `16`（App Router / 静态导出）· React `19` · MUI `9` · TanStack Query `5` · TypeScript `6` + `tsrs` · ESLint `10` · Vitest `5` · CodeMirror `6` · xterm `6` · ApexCharts / Chart.js

## 开发与构建

```shell
npm install
npm run dev        # 开发服务器（:3000，代理 /api/* -> http://127.0.0.1:6080）
npm run lint       # ESLint 检查
npm run typecheck  # tsrs --noEmit 类型检查
npm test           # Vitest 单元测试
npm run build      # 自动执行 lint + typecheck 后静态导出至 out/
```

同步静态产物到后端主仓构建发布镜像：

```shell
rsync -a out/ /Users/onion/C/smartdns/www-out/
```

接口契约见 [docs/geosite-api.md](docs/geosite-api.md)，回归与轮询测试说明见 [docs/regression-tests.md](docs/regression-tests.md)。

## License

MIT
