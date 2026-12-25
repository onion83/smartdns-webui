# SmartDNS Config & Geosite REST API 接口文档

本文档与后端 Rust 插件（`plugin/smartdns-ui/src/http_server_api.rs`）及前端 API 客户端（`src/lib/backend/server.ts`）保持严格同步。

## 概述

- **配置文件接口**：管理主配置文件及 `conf-file` 引入的子配置（仅允许访问主配置目录内的普通文件，支持保存前完整上下文校验与原子替换）。
- **Geosite 接口**：管理 `geosite-dat` 文本域名列表（在线读写与远程强制下载），并通过 `geosite.dat*` 保留标签触发 `geosite-db` 二进制数据库的 diff 检查与热更新。

## 认证约定

- 本文档列出的全部 `/api/config/*` 接口均为 `auth = true`，前端通过 `credentials: 'include'` 携带登录会话 Cookie 访问。
- 收到 HTTP `401` 时，前端 `DataServer.fetch()` 自动触发登出并跳转 `/auth/sign-in`。
- 错误响应体通常为纯文本或后端返回的错误消息（`400` / `401` / `404` / `413` / `500`）。

---

## 数据模型（对应 `src/lib/backend/server.ts`）

```typescript
export interface ConfFileInfo {
	name: string; // 配置文件显示名称
	path: string; // 文件路径
	type: "main" | "sub"; // 主配置或子配置
}

export interface ConfFilesResponse {
	conf_files: ConfFileInfo[];
}

export interface ConfigFileData {
	path: string;
	content: string;
}

export interface ConfigValidateResult {
	valid: boolean;
	message: string;
}

export interface GeositeFileInfo {
	name: string; // geosite-dat 数据源名称（tag）
	path: string; // 本地文件路径或远程 URL
	source: "local" | "remote";
	url?: string; // 远程源原始 URL
	cache_path?: string; // 远程源本地缓存路径
}

export interface GeositeFileContent {
	tag: string;
	path: string;
	content: string;
	file_info?: {
		path: string; // 磁盘解析后的绝对路径
		size: number; // 文件大小（字节）
		modified: string; // 最后修改时间（YYYY-mm-dd HH:MM:SS）
	};
}

export interface GeositeDbInfo {
	configured: boolean;
	path: string;
	url?: string;
	is_url: number;
	modified: string; // 文件 mtime（UTC）
	size: number; // 文件大小（字节）
	group_count: number; // 当前活跃 selective runtime 加载分组数
	rule_count: number; // 当前活跃 selective runtime 加载记录数
	total_groups: number; // 顶层 protobuf 扫描得到的原始分组数
	total_rules: number; // 顶层 protobuf 扫描得到的原始记录数
	memory_rss: number; // 进程 VmRSS（字节，非数据库独占内存）
	diff_algo: string; // mtime | crc32 | md5
}

export interface GeositeListResponse {
	geosite_files: GeositeFileInfo[];
	geosite_db?: GeositeDbInfo | null;
}

export interface GeositeDownloadResponse {
	message: string;
	updated?: boolean; // 仅 tag=geosite.dat* 时返回
	file?: GeositeFileInfo;
}
```

---

## 一、配置文件管理

### 1. 获取配置文件列表

- **端点**: `GET /api/config/conf-files`
- **认证**: 需要

#### 响应示例（`200 OK`）

```json
{
	"conf_files": [
		{
			"name": "smartdns.conf",
			"path": "/smartdns/conf/smartdns.conf",
			"type": "main"
		},
		{
			"name": "geosite-db.conf",
			"path": "/smartdns/conf/geosite-db.conf",
			"type": "sub"
		}
	]
}
```

---

### 2. 读取配置文件内容

- **端点**: `GET /api/config/file?path=<path>`
- **认证**: 需要

| 参数 | 位置 | 必填 | 说明 |
| --- | --- | --- | --- |
| `path` | Query | 是 | 配置文件路径（须位于主配置目录内） |

#### 响应示例（`200 OK`）

```json
{
	"path": "/smartdns/conf/smartdns.conf",
	"content": "bind [::]:53\nlog-level info\n..."
}
```

#### 错误响应

- `400 Bad Request` — 缺少 `path` 参数
- `500 Internal Server Error` — 路径越界、拒绝符号链接逃逸或读取失败

---

### 3. 保存配置文件内容（预校验 + 原子写入）

- **端点**: `PUT /api/config/file?path=<path>`
- **认证**: 需要

| 参数 | 位置 | 必填 | 说明 |
| --- | --- | --- | --- |
| `path` | Query | 是 | 配置文件路径（须位于主配置目录内且被主配置实际引用） |
| `content` | JSON Body | 是 | 完整配置文件文本内容 |

#### 后端执行语义

1. 规范化路径并限制在主配置目录边界内，拒绝 `..` 与逃逸符号链接。
2. 写入配置目录外的私有临时文件，避免被 `conf-file` 通配符误匹配。
3. 以 `SMARTDNS_INTERNAL_CONFIG_CHECK=1` 调用当前运行的 `smartdns` 可执行文件执行 `-t --internal-check-config-file <原文件> --internal-check-config-content <候选文件>`，在完整主配置上下文中校验候选内容（超时 30 秒）。
4. 校验通过后在目标目录写临时文件、保留原权限、`fsync` 后原子 `rename` 并同步目录；校验失败、超时或单文件 bind mount 无法原子替换时直接报错并保留旧文件。
5. **升级要求**：SmartDNS 主程序与 Rust UI 插件必须同步升级。

#### 请求体示例

```json
{
	"content": "bind [::]:53\nlog-level info\n..."
}
```

#### 响应示例（`200 OK`）

```json
{}
```

#### 错误响应

- `400 Bad Request` — 缺少 `path` / `content` 或 JSON 格式非法
- `500 Internal Server Error` — 校验未通过、路径非法、单文件 bind mount 或写入失败

---

### 4. 校验当前主配置

- **端点**: `POST /api/config/validate`
- **认证**: 需要

对当前磁盘上的主配置执行 `smartdns -t -c <main_config>`（递归覆盖所有 `conf-file` 子配置）。

#### 响应示例（`200 OK`）

```json
{
	"valid": true,
	"message": "Configuration test is successful"
}
```

---

## 二、Geosite 文件与二进制数据库维护

### 5. 获取 Geosite 列表与 `geosite-db` 状态

- **端点**: `GET /api/config/geosite/list`
- **认证**: 需要

数据源列表直接由 C 核心哈希表 `geosite_dat_table` 经 FFI 导出，覆盖主配置及所有子配置中的 `geosite-dat`；`geosite_db` 来自 C 核心 `geosite_db_info_to_json()`。

#### 响应示例（`200 OK`）

```json
{
	"geosite_files": [
		{
			"name": "tencent",
			"path": "/smartdns/geosite/tencent.list",
			"source": "local"
		},
		{
			"name": "gfw",
			"path": "https://raw.githubusercontent.com/.../gfw.list",
			"source": "remote",
			"url": "https://raw.githubusercontent.com/.../gfw.list",
			"cache_path": "/smartdns/geosite/raw.githubusercontent.com-gfw.list"
		}
	],
	"geosite_db": {
		"configured": true,
		"path": "/smartdns/geosite/geosite-db.dat",
		"url": "https://cdn.jsdelivr.net/gh/Loyalsoldier/v2ray-rules-dat@release/geosite.dat",
		"is_url": 1,
		"modified": "2026-12-24 12:00:00",
		"size": 11886736,
		"group_count": 5,
		"rule_count": 12345,
		"total_groups": 1570,
		"total_rules": 549058,
		"memory_rss": 45088768,
		"diff_algo": "crc32"
	}
}
```

> 若未配置 `geosite-db` 或读取失败，`geosite_db` 为 `null`（读取失败时后端会记录 `ERROR` 日志）。

---

### 6. 读取 Geosite 文本文件内容

- **端点**: `GET /api/config/geosite/file?tag=<tag>`
- **认证**: 需要

| 参数 | 位置 | 必填 | 说明 |
| --- | --- | --- | --- |
| `tag` | Query | 是 | `geosite-dat` 数据源名称（不包含二进制源 `geosite.dat*`） |

对于 `source: "remote"` 的数据源，后端读取其 `cache_path`；尚未下载时返回 `404 Not Found`。

#### 响应示例（`200 OK`）

```json
{
	"tag": "tencent",
	"path": "/smartdns/geosite/tencent.list",
	"content": "qq.com\n+.weixin.qq.com\n",
	"file_info": {
		"path": "/smartdns/geosite/tencent.list",
		"size": 24,
		"modified": "2026-12-24 12:00:00"
	}
}
```

#### 错误响应

- `400 Bad Request` — 缺少 `tag` 参数
- `404 Not Found` — 配置中不存在该 `tag`、远程源尚无 `cache_path` 或读取失败

---

### 7. 保存 Geosite 文本文件内容（立即热重载）

- **端点**: `PUT /api/config/geosite/file?tag=<tag>`
- **认证**: 需要

| 参数 | 位置 | 必填 | 说明 |
| --- | --- | --- | --- |
| `tag` | Query | 是 | `geosite-dat` 数据源名称 |
| `content` | JSON Body | 是 | 完整文本域名列表（请求体上限 `64 MiB + 64 KiB`） |

#### 关键行为

- **允许手动保存空列表**：用户输入即生效（自动下载与外部空文件仍不会清空旧规则）。
- **严格校验与原子写入**：经私有临时文件 + 共享解析器校验（64 MiB / 单行 4096 字节 / 最多 1,048,576 条）后原子替换；成功后调用 `geosite_dat_mark_updated()` 绕过 `interval` 门控立即热重载。
- **结构化错误码**：错误消息以 `[geosite-save:<stage>]` 为前缀：
  - 返回 `400 Bad Request`：`invalid_content`、`empty_replacement`、`path`、`size`、`not_found`
  - 返回 `413 Payload Too Large`：请求体超过 `64 MiB + 64 KiB`
  - 返回 `500 Internal Server Error`：其余发布/内部错误
- **前端行号偏移**：Geosite 编辑器顶部带 3 行元数据头，前端展示错误时将 C 层行号 `+3` 换算为编辑器行号。

#### 响应示例（`200 OK`）

```json
{}
```

---

### 8. 下载远程 Geosite 文件 / 更新 `geosite-db`

- **端点**: `POST /api/config/geosite/download[?tag=<tag>]`
- **认证**: 需要

| 参数 | 位置 | 必填 | 说明 |
| --- | --- | --- | --- |
| `tag` | Query | 否 | 省略：强制下载全部远程文本源；指定文本 `tag`：强制下载单个远程文本源；指定 `geosite.dat*`：同步检查并更新 `geosite-db` |

#### 三种模式

1. **无 `tag`（全量远程文本源）**：调用 `geosite_download_url_files_sync_force()`，忽略 ETag 强制重新下载并重载规则。
   ```json
   { "message": "Geosite download completed successfully" }
   ```
2. **`tag=<text-tag>`（单个远程文本源）**：本地源返回错误；远程源调用 `geosite_download_single_url_file_sync(tag, true)` 强制下载并重载。
   ```json
   { "message": "Geosite 'gfw' download completed successfully" }
   ```
3. **`tag=geosite.dat*`（二进制 `geosite-db`）**：调用 `geosite_db_update_sync(true)`，按 `geosite-updater` 的 `diff_algo`（`mtime` / `crc32` / `md5`）判断是否变化；URL 源的 `force` 仅清 ETag 强制重下，不绕过 diff。
   ```json
   {
   	"message": "Geosite database updated successfully",
   	"updated": true
   }
   ```
   无内容变化时 `updated` 为 `false`，`message` 为 `"Geosite database is up to date"`。
