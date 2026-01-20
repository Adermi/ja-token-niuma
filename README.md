# Token Master - VSCode 插件

> AI火力全开，每次提问都把Token用完

## 功能特点

- 🔐 **密钥验证** - 首次使用需要输入密钥进行验证
- 🚀 **Token优化** - 自动在每次提问时最大化Token使用
- 📊 **效果统计** - 实时显示弹窗次数、会话数等统计数据
- 💬 **对话记忆** - 支持上下文存储和历史记录导入/导出
- 🔄 **HTTP服务** - 内置代理服务器，实时监控连接状态

## 安装

### 从源码安装

1. 克隆或下载本项目
2. 在项目目录运行:
   ```bash
   npm install
   npm run compile
   ```
3. 在VSCode中按 `F5` 启动调试，或者打包安装:
   ```bash
   npm install -g @vscode/vsce
   vsce package
   ```
4. 安装生成的 `.vsix` 文件

## 使用方法

### 1. 激活插件

安装后，点击左侧活动栏的 Token Master 图标打开控制面板。

### 2. 密钥验证

首次使用需要输入密钥（至少8位字符）进行验证。

### 3. 控制面板

验证成功后，您将看到完整的控制面板，包括：

- **服务状态** - 显示HTTP服务运行状态和端口
- **主开关** - 开启/关闭Token Master功能
- **效果统计** - 查看使用统计数据
- **对话记忆** - 管理上下文存储和历史记录

### 4. 功能开关

- **Token Master开关** - 控制是否启用Token优化功能
- **上下文存储** - 控制是否保存对话历史

## 技术架构

- **前端**: VSCode Webview + 原生HTML/CSS/JS
- **后端**: Node.js HTTP服务器
- **存储**: VSCode GlobalState 持久化存储

## 项目结构

```
token-master-vscode/
├── src/
│   ├── extension.ts    # 插件入口
│   ├── panel.ts        # Webview面板
│   ├── auth.ts         # 认证管理
│   ├── proxy.ts        # HTTP代理服务
│   └── tokenManager.ts # Token管理
├── resources/
│   └── icon.svg        # 插件图标
├── package.json
├── tsconfig.json
└── README.md
```

## 开发

```bash
# 安装依赖
npm install

# 编译
npm run compile

# 监听模式
npm run watch

# 调试
# 在VSCode中按F5
```

## 许可证

MIT License

## 版本历史

### v1.0.0

- 初始版本
- 密钥验证功能
- Token优化功能
- 统计面板
- 对话记忆功能
