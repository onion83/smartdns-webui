# SmartDNS WebUI

[SmartDNS Pro Max](https://github.com/onion83/smartdns)（基于 [pymumu/smartdns](https://github.com/pymumu/smartdns) 的增强分支）的配套 WebUI 前端源码仓。

主要特性：

- 仪表盘 / 查询日志 / 上游服务器 / 终端等完整管理界面
- **Geosite 维护**（边栏独立页面）：文本列表浏览与在线编辑；配置 `geosite-db` 后额外提供 `geosite.dat*` 入口，用于按 diff 检查更新二进制数据库并查看最后更新时间、原始/加载记录与分组、文件大小和进程 RSS（见 smartdns 主仓 [Geosite 配置说明](https://github.com/onion83/smartdns/blob/feature/geosite/doc/geosite-config.md)、[geosite-db 与域名匹配设计备忘](https://github.com/onion83/smartdns/blob/feature/geosite/doc/geosite-db-design-memo.md)）
- **规则检查器**（边栏独立页面）：输入域名即可查看完整规则匹配链与各上游服务器的真实查询结果
- **配置在线编辑**：主配置与子配置多文件切换编辑

基于 Next.js + MUI 构建，开发与构建：

```shell
npm install
npm run dev      # 开发
npm run build    # 构建
```

## License

MIT
