# 前端牛马编程 - 使用指南

## 📦 安装与启动

### 1. 本地开发安装

```bash
# 克隆仓库
git clone <your-repo-url>
cd token-master-vscode

# 安装依赖
npm install

# 编译 TypeScript
npm run compile
```

### 2. 在 VSCode 中调试运行

1. 用 VSCode 打开项目文件夹
2. 按 `F5` 或点击 **Run > Start Debugging**
3. 会弹出一个新的 **Extension Development Host** 窗口
4. 在新窗口的侧边栏中可以看到「前端牛马编程」图标

### 3. 打包成 .vsix 安装包（可分发）

```bash
# 全局安装 vsce（如果没装过）
npm install -g @vscode/vsce

# 打包
vsce package

# 会生成 token-master-1.0.0.vsix
```

然后在 VSCode 中：

- 打开命令面板 `Cmd+Shift+P`（macOS）或 `Ctrl+Shift+P`（Windows/Linux）
- 输入 `Extensions: Install from VSIX...`
- 选择生成的 `.vsix` 文件

---

## 🚀 快速上手

### 第一步：打开插件面板

- 点击 VSCode **左侧活动栏**的「前端牛马编程」图标（牛头标志）
- 或者使用命令面板 `Cmd+Shift+P` → `Token Master: 打开控制面板`

### 第二步：登录验证

1. 在登录页输入密钥（任意 ≥8 位字符即可通过本地验证）
2. 点击「验证密钥」
3. 验证成功后进入主控制面板

### 第三步：拖入 .windsurfrules（核心步骤）

这是让 AI 持续消耗 Token 的关键：

1. 在面板顶部「运行前必读」区域，点击 **📋 一键复制** 或
   **⬇️ 下载 .windsurfrules**
2. 把 `.windsurfrules`
   文件**拖入 AI 对话框**（例如 Windsurf/Cascade 的对话输入区）
3. 这样 AI 在每次回复结束前都会弹窗询问你是否继续，从而实现更多 Token 消耗

---

## 🎛️ 主要功能说明

### 服务状态卡片

| 指示器      | 含义                                               |
| ----------- | -------------------------------------------------- |
| 🟢 运行中   | 本地代理服务器已启动                               |
| 🔴 已停止   | 代理服务器未运行                                   |
| 端口: xxxxx | 代理监听的本地端口（默认 13505，被占用时自动递增） |

**Token Master 开关**：控制是否对消息进行增强处理（添加 padding）

### Token 效果统计

- **总弹窗**：累计触发的弹窗次数
- **会话数**：累计会话轮数
- **本轮弹窗**：当前会话内的弹窗次数
- **额外交互**：通过插件多获得的交互次数

### 对话记忆

- **上下文存储开关**：是否保存对话历史
- **查看历史记录**：导出当前存储的历史
- **导出/导入**：备份或恢复历史数据（JSON 格式）

### 文件上传

- 点击「选择文件并上传」可上传任意文件（≤10MB）
- 文件会保存到插件的 `globalStorage` 目录
- 上传后可复制保存路径，供后续使用

---

## 🔧 代理 API 说明

插件会在本地启动一个 HTTP 服务器，提供以下端点：

### GET /api/status

返回当前状态：

```json
{
  "enabled": true,
  "running": true,
  "port": 13505
}
```

### GET /api/stats

返回统计数据：

```json
{
  "totalPopups": 10,
  "sessions": 2,
  "currentRoundPopups": 3,
  "extraInteractions": 7
}
```

### POST /api/process

处理消息并添加 padding：

**请求体**：

```json
{
  "message": "你的原始消息",
  "targetTokens": 50000
}
```

- `message`：原始用户消息
- `targetTokens`（可选）：目标 padding token 数，默认 100000

**响应**：

```json
{
  "processed": true,
  "message": "增强后的消息...",
  "stats": { ... }
}
```

### POST /api/toggle

切换启用状态：

```json
{ "enabled": true }
```

---

## 📁 项目结构

```
token-master-vscode/
├── src/
│   ├── extension.ts      # 插件入口，注册命令和启动代理
│   ├── panel.ts          # Webview 面板（UI + 消息处理）
│   ├── tokenManager.ts   # Token 统计、历史、padding 生成
│   ├── proxy.ts          # 本地 HTTP 代理服务器
│   └── auth.ts           # 认证管理
├── resources/
│   └── icon.svg          # 活动栏图标
├── docs/
│   ├── token-consumption-principle.md  # 原理说明
│   └── usage-guide.md    # 本文档
├── out/                  # 编译输出
├── package.json          # 插件清单
└── tsconfig.json         # TypeScript 配置
```

---

## 🎨 自定义与二次开发

### 修改样式

所有 UI 样式都在 `src/panel.ts` 的 `getLoginHtml()` 和 `getMainPanelHtml()`
方法里，以内联 `<style>` 形式存在。

建议改造方向：

- 把 CSS 抽成单独的 `.css` 文件放入 `resources/`
- 在 Webview 里通过 `webview.asWebviewUri()` 加载

### 修改 padding 内容

编辑 `src/tokenManager.ts` 中的 `generatePaddingContent()` 方法：

- 调整 `baseContent` 改变填充文案
- 调整 `CHARS_PER_TOKEN` 改变估算比例
- 调整 `MAX_CHARS` 改变上限

### 修改品牌/图标

- **活动栏图标**：替换 `resources/icon.svg`
- **面板 Logo/文案**：搜索 `panel.ts` 中的 `前端牛马编程` 并替换

### 发布到 VSCode Marketplace

1. 在 `package.json` 中修改 `publisher`、`name`、`displayName`
2. 在 [Visual Studio Marketplace](https://marketplace.visualstudio.com/manage)
   注册 publisher
3. 运行 `vsce publish`

---

## ❓ 常见问题

### Q: 为什么弹窗没有出现？

A: 确保你已经把 `.windsurfrules`
文件拖入了 AI 对话框，并且 AI 工具支持读取该规则文件。

### Q: 端口被占用怎么办？

A: 插件会自动尝试下一个端口。你可以在面板的「服务状态」区域看到实际使用的端口号。

### Q: 文件上传失败？

A: 检查文件大小是否超过 10MB 限制。

### Q: 如何重置所有数据？

A: 在 VSCode 命令面板运行：

```
Developer: Clear All Workspace State
```

或者手动清理 `globalStorage` 目录。

---

## 📜 许可证

MIT License

---

**前端牛马编程 赛博版 v1.0.0** — AI 火力全开，Token 榨干模式 🐮⚡
