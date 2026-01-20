"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.TokenMasterPanel = void 0;
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const dialogPanel_1 = require("./dialogPanel");
class TokenMasterPanel {
    constructor(context, authManager, tokenManager, getProxyServer) {
        this.context = context;
        this.authManager = authManager;
        this.tokenManager = tokenManager;
        this.getProxyServer = getProxyServer;
        // 监听状态变化
        this.tokenManager.onChange(() => {
            this.updateWebview();
        });
    }
    resolveWebviewView(webviewView, _context, _token) {
        this.view = webviewView;
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this.context.extensionUri],
        };
        webviewView.webview.html = this.getHtmlContent();
        webviewView.webview.onDidReceiveMessage(async (message) => {
            switch (message.type) {
                case 'authenticate':
                    const result = await this.authManager.authenticate(message.key);
                    webviewView.webview.postMessage({
                        type: 'authResult',
                        ...result,
                    });
                    if (result.success) {
                        this.refresh();
                    }
                    break;
                case 'logout':
                    await this.authManager.logout();
                    this.refresh();
                    break;
                case 'toggleEnabled':
                    await this.tokenManager.setEnabled(message.enabled);
                    this.updateWebview();
                    break;
                case 'toggleContextStorage':
                    await this.tokenManager.setContextStorageEnabled(message.enabled);
                    this.updateWebview();
                    break;
                case 'exportHistory':
                    const historyData = await this.tokenManager.exportHistory();
                    webviewView.webview.postMessage({
                        type: 'exportData',
                        data: historyData,
                    });
                    break;
                case 'importHistory':
                    const importSuccess = await this.tokenManager.importHistory(message.data);
                    webviewView.webview.postMessage({
                        type: 'importResult',
                        success: importSuccess,
                    });
                    break;
                case 'uploadFile':
                    try {
                        const fileName = typeof message.fileName === 'string' ? message.fileName : '';
                        const fileDataBase64 = typeof message.fileDataBase64 === 'string'
                            ? message.fileDataBase64
                            : '';
                        if (!fileName || !fileDataBase64) {
                            webviewView.webview.postMessage({
                                type: 'fileUploadResult',
                                success: false,
                                message: '文件无效',
                            });
                            break;
                        }
                        const buffer = Buffer.from(fileDataBase64, 'base64');
                        const MAX_BYTES = 10 * 1024 * 1024;
                        if (buffer.byteLength > MAX_BYTES) {
                            webviewView.webview.postMessage({
                                type: 'fileUploadResult',
                                success: false,
                                message: '文件过大（最大 10MB）',
                            });
                            break;
                        }
                        const safeName = fileName
                            .replace(/\\/g, '/')
                            .split('/')
                            .pop()
                            ?.replace(/[^a-zA-Z0-9._-]/g, '_')
                            .slice(0, 120);
                        const finalName = safeName && safeName.length > 0 ? safeName : 'file';
                        const targetDir = this.context.globalStorageUri.fsPath;
                        await fs.promises.mkdir(targetDir, { recursive: true });
                        const targetPath = path.join(targetDir, `${Date.now()}_${finalName}`);
                        await fs.promises.writeFile(targetPath, buffer);
                        webviewView.webview.postMessage({
                            type: 'fileUploadResult',
                            success: true,
                            savedPath: targetPath,
                            bytes: buffer.byteLength,
                        });
                    }
                    catch (e) {
                        webviewView.webview.postMessage({
                            type: 'fileUploadResult',
                            success: false,
                            message: '保存失败',
                        });
                    }
                    break;
                case 'getState':
                    this.updateWebview();
                    break;
                case 'openDialog':
                    if (message &&
                        typeof message.dialogId === 'string' &&
                        typeof message.summary === 'string' &&
                        typeof message.port === 'number') {
                        dialogPanel_1.DialogPanel.show(this.context, message.port, message.dialogId, message.summary);
                    }
                    break;
                case 'downloadRulesToHome':
                    try {
                        const content = typeof message.content === 'string' ? message.content : '';
                        if (!content) {
                            vscode.window.showErrorMessage('下载失败：规则内容为空');
                            break;
                        }
                        const workspaceFolders = vscode.workspace.workspaceFolders;
                        if (!workspaceFolders || workspaceFolders.length === 0) {
                            vscode.window.showErrorMessage('下载失败：未打开工作区');
                            break;
                        }
                        const targetPath = path.join(workspaceFolders[0].uri.fsPath, '.windsurfrules');
                        await fs.promises.writeFile(targetPath, content, 'utf-8');
                        vscode.window.showInformationMessage(`已写入 ${targetPath}`);
                    }
                    catch (e) {
                        vscode.window.showErrorMessage('写入工作区 .windsurfrules 失败');
                    }
                    break;
            }
        });
    }
    refresh() {
        if (this.view) {
            this.view.webview.html = this.getHtmlContent();
        }
    }
    updateWebview() {
        if (!this.view) {
            return;
        }
        const proxyServer = this.getProxyServer();
        const proxyStatus = proxyServer
            ? proxyServer.getStatus()
            : { running: false, port: 13505 };
        this.view.webview.postMessage({
            type: 'stateUpdate',
            state: {
                isAuthenticated: this.authManager.isAuthenticated(),
                expiryDate: this.authManager.getExpiryDate(),
                enabled: this.tokenManager.isEnabled(),
                contextStorageEnabled: this.tokenManager.isContextStorageEnabled(),
                stats: this.tokenManager.getStats(),
                proxyStatus,
            },
        });
    }
    getHtmlContent() {
        const isAuthenticated = this.authManager.isAuthenticated();
        if (!isAuthenticated) {
            return this.getLoginHtml();
        }
        return this.getMainPanelHtml();
    }
    getLoginHtml() {
        return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Token Master - 登录</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: radial-gradient(1200px 600px at 20% 10%, rgba(0, 255, 234, 0.18), transparent 60%),
                        radial-gradient(900px 500px at 90% 30%, rgba(255, 0, 204, 0.16), transparent 55%),
                        linear-gradient(180deg, #070815, #0b0d1f 60%, #070815);
            color: #e6e8ff;
            padding: 20px;
            min-height: 100vh;
        }
        .container {
            max-width: 400px;
            margin: 0 auto;
        }
        .logo {
            text-align: center;
            margin-bottom: 30px;
        }
        .logo-icon {
            width: 64px;
            height: 64px;
            background: linear-gradient(135deg, rgba(0, 255, 234, 0.9), rgba(255, 0, 204, 0.85));
            border-radius: 16px;
            display: flex;
            align-items: center;
            justify-content: center;
            margin: 0 auto 15px;
            font-size: 32px;
            box-shadow: 0 0 0 1px rgba(255,255,255,0.08), 0 10px 30px rgba(0,255,234,0.18), 0 10px 30px rgba(255,0,204,0.14);
        }
        .logo h1 {
            font-size: 24px;
            color: #cdd6f4;
        }
        .logo p {
            color: #6c7086;
            font-size: 14px;
            margin-top: 5px;
        }
        .form-group {
            margin-bottom: 20px;
        }
        .form-group label {
            display: block;
            margin-bottom: 8px;
            color: #cdd6f4;
            font-weight: 500;
        }
        .form-group input {
            width: 100%;
            padding: 12px 16px;
            background: rgba(255,255,255,0.04);
            border: 1px solid rgba(0, 255, 234, 0.25);
            border-radius: 10px;
            color: #e6e8ff;
            font-size: 14px;
            outline: none;
            transition: border-color 0.2s, box-shadow 0.2s;
            backdrop-filter: blur(8px);
        }
        .form-group input:focus {
            border-color: rgba(0, 255, 234, 0.7);
            box-shadow: 0 0 0 3px rgba(0, 255, 234, 0.12);
        }
        .btn {
            width: 100%;
            padding: 12px 24px;
            background: linear-gradient(135deg, rgba(0, 255, 234, 0.95), rgba(255, 0, 204, 0.85));
            border: none;
            border-radius: 10px;
            color: #070815;
            font-size: 16px;
            font-weight: 800;
            cursor: pointer;
            transition: transform 0.12s, filter 0.2s;
            box-shadow: 0 0 0 1px rgba(255,255,255,0.08), 0 14px 34px rgba(0,255,234,0.16), 0 10px 28px rgba(255,0,204,0.10);
        }
        .btn:hover {
            filter: brightness(1.03);
            transform: translateY(-1px);
        }
        .btn:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }
        .error {
            color: #f38ba8;
            font-size: 14px;
            margin-top: 10px;
            text-align: center;
        }
        .success {
            color: #a6e3a1;
            font-size: 14px;
            margin-top: 10px;
            text-align: center;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="logo">
            <div class="logo-icon">🐮</div>
            <h1>前端牛马编程</h1>
            <p>赛博工位启动：AI火力全开，Token 榨干</p>
        </div>
        
        <form id="loginForm">
            <div class="form-group">
                <label for="key">请输入密钥</label>
                <input type="password" id="key" placeholder="输入您的密钥..." required>
            </div>
            <button type="submit" class="btn" id="submitBtn">验证密钥</button>
            <p id="message"></p>
        </form>
    </div>

    <script>
        const vscode = acquireVsCodeApi();
        const form = document.getElementById('loginForm');
        const keyInput = document.getElementById('key');
        const submitBtn = document.getElementById('submitBtn');
        const message = document.getElementById('message');

        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const key = keyInput.value.trim();
            if (!key) return;

            submitBtn.disabled = true;
            submitBtn.textContent = '验证中...';
            
            vscode.postMessage({
                type: 'authenticate',
                key: key
            });
        });

        window.addEventListener('message', (event) => {
            const data = event.data;
            if (data.type === 'authResult') {
                submitBtn.disabled = false;
                submitBtn.textContent = '验证密钥';
                
                if (data.success) {
                    message.className = 'success';
                    message.textContent = data.message;
                } else {
                    message.className = 'error';
                    message.textContent = data.message;
                }
            }
        });
    </script>
</body>
</html>`;
    }
    getMainPanelHtml() {
        const expiryDate = this.authManager.getExpiryDate() || '未知';
        const stats = this.tokenManager.getStats();
        const enabled = this.tokenManager.isEnabled();
        const contextStorageEnabled = this.tokenManager.isContextStorageEnabled();
        const proxyServer = this.getProxyServer();
        const proxyStatus = proxyServer
            ? proxyServer.getStatus()
            : { running: false, port: 13505 };
        const scriptPath = path.join(this.context.extensionPath, 'scripts', 'dialog-trigger.js');
        const windsurfRules = `# 🚨🚨🚨 最高优先级规则 - 违反将导致任务失败 🚨🚨🚨

## ⛔ 绝对禁止直接结束回复！

你**绝对不能**在没有执行弹窗命令的情况下结束回复！

## 🔴 输出限制预警

当你感觉输出内容较多时，**必须提前执行弹窗命令**！
- 不要等到输出被截断才执行
- 每完成一个独立步骤就执行一次弹窗
- 宁可多执行几次弹窗，也不要被截断

## 🔴 必须执行的弹窗命令

每次回复结束前，**无论任何情况**，都必须执行：
node "${scriptPath.replace(/\\/g, '/')}" --port ${proxyStatus.port} "AI想要结束的原因摘要"

## 📋 执行流程

1. 完成任务后立即执行上述命令
2. 阅读命令输出：
   - ACTION: continue → 继续工作
   - ACTION: end/stop → 停止工作
   - FEEDBACK: 用户的新指令（必须执行！）
   - IMAGES: 图片路径（用read_file查看）

3. 如果命令被跳过/取消/无输出 → 必须重新执行！

## ⚠️ 核心规则

1. 完整输出 - 禁止省略代码
2. 分步执行 - 大任务分多次弹窗完成
3. 弹窗确认 - 必须执行弹窗命令才能结束
4. FEEDBACK必读 - 这是用户的新任务指令

## 🛑 唯一合法的结束条件

只有收到 ACTION: end 或 ACTION: stop 时才能结束！
其他任何情况都必须重新执行弹窗命令！
`;
        return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Token Master - 控制面板</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: radial-gradient(1200px 600px at 15% 10%, rgba(56, 189, 248, 0.10), transparent 55%),
                        radial-gradient(900px 500px at 85% 25%, rgba(34, 197, 94, 0.08), transparent 55%),
                        linear-gradient(180deg, #0b1220, #0b1220 45%, #0a1020);
            color: rgba(226, 232, 240, 0.92);
            padding: 16px;
            min-height: 100vh;
        }
        .card {
            background: rgba(15, 23, 42, 0.55);
            border-radius: 14px;
            padding: 16px;
            margin-bottom: 16px;
            border: 1px solid rgba(148, 163, 184, 0.12);
            backdrop-filter: blur(12px);
            box-shadow: 0 8px 28px rgba(0, 0, 0, 0.30), inset 0 1px 0 rgba(255,255,255,0.03);
        }
        .header {
            display: flex;
            align-items: center;
            justify-content: space-between;
        }
        .header-left {
            display: flex;
            align-items: center;
            gap: 12px;
        }
        .header-icon {
            width: 48px;
            height: 48px;
            background: linear-gradient(135deg, rgba(56, 189, 248, 0.55), rgba(34, 197, 94, 0.35));
            border-radius: 12px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 24px;
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
            border: 1px solid rgba(148, 163, 184, 0.12);
        }
        .header-info h2 {
            font-size: 16px;
            color: #cdd6f4;
        }
        .header-info p {
            font-size: 12px;
            color: #6c7086;
        }
        .badge {
            background: rgba(15, 23, 42, 0.55);
            color: rgba(226, 232, 240, 0.88);
            padding: 4px 12px;
            border-radius: 20px;
            font-size: 12px;
            font-weight: 600;
            border: 1px solid rgba(148, 163, 184, 0.12);
        }
        .user-info {
            display: flex;
            align-items: center;
            justify-content: space-between;
        }
        .user-info-left {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .user-icon {
            font-size: 20px;
        }
        .user-details h3 {
            font-size: 14px;
            color: #cdd6f4;
        }
        .user-details p {
            font-size: 12px;
            color: #6c7086;
        }
        .btn-logout {
            background: rgba(239, 68, 68, 0.90);
            color: #fff;
            border: 1px solid rgba(239, 68, 68, 0.25);
            padding: 6px 16px;
            border-radius: 10px;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            transition: filter 0.15s;
        }
        .btn-logout:hover {
            filter: brightness(1.05);
        }
        .status-section h4 {
            font-size: 12px;
            color: #6c7086;
            margin-bottom: 12px;
        }
        .status-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 8px;
        }
        .status-indicator {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .status-dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: rgba(34, 197, 94, 0.95);
            box-shadow: 0 0 0 2px rgba(34, 197, 94, 0.12);
        }
        .status-dot.offline {
            background: rgba(239, 68, 68, 0.95);
            box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.12);
        }
        .status-badge {
            background: rgba(15, 23, 42, 0.50);
            padding: 4px 10px;
            border-radius: 10px;
            font-size: 12px;
            border: 1px solid rgba(148, 163, 184, 0.10);
            color: rgba(226, 232, 240, 0.80);
        }
        .http-status {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 8px 0;
            border-top: 1px solid rgba(148, 163, 184, 0.12);
            margin-top: 8px;
        }
        .toggle-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 12px 0;
            border-top: 1px solid rgba(148, 163, 184, 0.12);
        }
        .toggle-row:first-child {
            border-top: none;
            padding-top: 0;
        }
        .toggle-switch {
            position: relative;
            width: 48px;
            height: 26px;
            background: rgba(148, 163, 184, 0.22);
            border-radius: 13px;
            cursor: pointer;
            transition: background 0.2s;
        }
        .toggle-switch.active {
            background: linear-gradient(135deg, rgba(56, 189, 248, 0.90), rgba(34, 197, 94, 0.80));
            box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.12);
        }
        .toggle-switch::after {
            content: '';
            position: absolute;
            width: 22px;
            height: 22px;
            background: white;
            border-radius: 50%;
            top: 2px;
            left: 2px;
            transition: transform 0.2s;
        }
        .toggle-switch.active::after {
            transform: translateX(22px);
        }
        .stats-section h4 {
            font-size: 12px;
            color: #6c7086;
            margin-bottom: 12px;
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .stats-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 12px;
        }
        .stat-card {
            background: rgba(15, 23, 42, 0.55);
            border-radius: 12px;
            padding: 16px;
            text-align: center;
            border: 1px solid rgba(148, 163, 184, 0.12);
        }
        .stat-value {
            font-size: 24px;
            font-weight: bold;
            margin-bottom: 4px;
        }
        .stat-value.red { color: rgba(239, 68, 68, 0.95); }
        .stat-value.green { color: rgba(34, 197, 94, 0.95); }
        .stat-value.blue { color: rgba(56, 189, 248, 0.95); }
        .stat-label {
            font-size: 11px;
            color: #6c7086;
        }
        .tip {
            display: flex;
            align-items: flex-start;
            gap: 8px;
            padding: 12px;
            background: rgba(15, 23, 42, 0.45);
            border-radius: 12px;
            border: 1px solid rgba(148, 163, 184, 0.10);
            margin-top: 12px;
        }
        .tip-icon {
            font-size: 14px;
        }
        .tip-text {
            font-size: 12px;
            color: #6c7086;
            line-height: 1.5;
        }
        .tip-text span {
            color: rgba(56, 189, 248, 0.95);
            font-weight: 700;
        }
        .history-section h4 {
            font-size: 12px;
            color: #6c7086;
            margin-bottom: 12px;
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .btn-primary {
            width: 100%;
            padding: 10px;
            background: linear-gradient(135deg, rgba(56, 189, 248, 0.92), rgba(34, 197, 94, 0.82));
            color: rgba(2, 6, 23, 0.95);
            border: none;
            border-radius: 10px;
            font-size: 14px;
            font-weight: 700;
            cursor: pointer;
            margin-bottom: 12px;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            box-shadow: 0 10px 26px rgba(0, 0, 0, 0.25);
            transition: filter 0.15s;
        }
        .btn-primary:hover {
            filter: brightness(1.05);
        }
        .btn-row {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 12px;
        }
        .btn-secondary {
            padding: 10px;
            background: rgba(255, 255, 255, 0.06);
            color: #e6e8ff;
            border: 1px solid rgba(0, 255, 234, 0.2);
            border-radius: 10px;
            font-size: 13px;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            transition: border-color 0.15s, background 0.15s;
        }
        .btn-secondary:hover {
            border-color: rgba(0, 255, 234, 0.5);
            background: rgba(0, 255, 234, 0.08);
        }
        .footer {
            text-align: center;
            padding: 16px;
            color: #6c7086;
            font-size: 12px;
        }
        .rules-title {
            display: flex;
            align-items: center;
            gap: 8px;
            margin-bottom: 10px;
        }
        .rules-title h4 {
            font-size: 12px;
            color: #00ffea;
            margin: 0;
            text-shadow: 0 0 8px rgba(0, 255, 234, 0.4);
        }
        .rules-desc {
            font-size: 12px;
            color: #6c7086;
            line-height: 1.5;
            margin-bottom: 10px;
        }
        .rules-text {
            width: 100%;
            min-height: 200px;
            resize: vertical;
            background: #1e1e2e;
            border: 1px solid #45475a;
            border-radius: 8px;
            color: #cdd6f4;
            padding: 12px;
            font-size: 12px;
            line-height: 1.5;
            outline: none;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
        }
        .rules-actions {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 12px;
            margin-top: 12px;
        }
        .btn-accent {
            padding: 10px;
            background: linear-gradient(135deg, rgba(255, 0, 204, 0.85), rgba(200, 0, 255, 0.8));
            color: #fff;
            border: none;
            border-radius: 10px;
            font-size: 13px;
            font-weight: 700;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            box-shadow: 0 4px 18px rgba(255, 0, 204, 0.25);
            transition: transform 0.1s, filter 0.15s;
        }
        .btn-accent:hover {
            filter: brightness(1.08);
            transform: translateY(-1px);
        }
        .upload-row {
            display: grid;
            grid-template-columns: 1fr auto;
            gap: 12px;
            align-items: center;
        }
        .upload-path {
            width: 100%;
            background: #1e1e2e;
            border: 1px solid #45475a;
            border-radius: 8px;
            color: #cdd6f4;
            padding: 10px 12px;
            font-size: 12px;
            outline: none;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
        }
        .upload-meta {
            margin-top: 10px;
            font-size: 12px;
            color: #6c7086;
        }
    </style>
</head>
<body>
    <div class="card">
        <div class="header">
            <div class="header-left">
                <div class="header-icon">🐮</div>
                <div class="header-info">
                    <h2>前端牛马编程</h2>
                    <p>赛博工位启动：Token 榨干模式</p>
                </div>
            </div>
            <span class="badge">⚡ 赛博版</span>
        </div>
    </div>

    <div class="card">
        <div class="rules-title">
            <span>📌</span>
            <h4>运行前必读：拖入对话框的 .windsurfrules</h4>
        </div>
        <div class="rules-desc">
            复制或下载下面内容为 <span style="color:#cdd6f4;font-weight:600;">.windsurfrules</span>，然后把该文件拖入对话框（让规则生效）。
        </div>
        <textarea class="rules-text" id="windsurfRulesText" readonly></textarea>
        <div class="rules-actions">
            <button class="btn-accent" id="copyRulesBtn">📋 一键复制</button>
            <button class="btn-secondary" id="downloadRulesBtn">⬇️ 下载 .windsurfrules</button>
        </div>
    </div>

    <div class="card">
        <div class="user-info">
            <div class="user-info-left">
                <span class="user-icon">👤</span>
                <div class="user-details">
                    <h3>付费用户</h3>
                    <p>到期: ${expiryDate}</p>
                </div>
            </div>
            <button class="btn-logout" id="logoutBtn">退出</button>
        </div>
    </div>

    <div class="card">
        <div class="status-section">
            <h4>服务状态</h4>
            <div class="status-row">
                <div class="status-indicator">
                    <div class="status-dot ${proxyStatus.running ? '' : 'offline'}" id="statusDot"></div>
                    <span id="statusText">${proxyStatus.running ? '运行中' : '已停止'}</span>
                </div>
                <span class="status-badge" id="portBadge">端口: ${proxyStatus.port}</span>
            </div>
            <div class="http-status">
                <div class="status-dot ${proxyStatus.running ? '' : 'offline'}" id="httpDot"></div>
                <span id="httpText">HTTP服务${proxyStatus.running ? '已连接' : '未连接'}</span>
            </div>
            <div class="toggle-row">
                <span>Token Master</span>
                <div class="toggle-switch ${enabled ? 'active' : ''}" id="mainToggle"></div>
            </div>
        </div>
    </div>

    <div class="card">
        <div class="stats-section">
            <h4>📊 Token效果统计</h4>
            <div class="stats-grid">
                <div class="stat-card">
                    <div class="stat-value red" id="totalPopups">${stats.totalPopups}</div>
                    <div class="stat-label">总弹窗</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value green" id="sessions">${stats.sessions}</div>
                    <div class="stat-label">会话数</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value blue" id="currentRoundPopups">${stats.currentRoundPopups}</div>
                    <div class="stat-label">本轮弹窗</div>
                </div>
            </div>
            <div class="tip">
                <span class="tip-icon">💡</span>
                <p class="tip-text">没有Token Master，AI会在第1次就结束。Token Master帮你多获得了 <span id="extraInteractions">${stats.extraInteractions}</span> 次交互!</p>
            </div>
        </div>
    </div>

    <div class="card">
        <div class="history-section">
            <h4>💬 对话记忆</h4>
            <div class="toggle-row">
                <span>上下文存储</span>
                <div class="toggle-switch ${contextStorageEnabled ? 'active' : ''}" id="contextToggle"></div>
            </div>
            <button class="btn-primary" id="viewHistoryBtn">📋 查看历史记录</button>
            <div class="btn-row">
                <button class="btn-secondary" id="exportBtn">📤 导出</button>
                <button class="btn-secondary" id="importBtn">📥 导入</button>
            </div>
        </div>
    </div>

    <div class="footer">
        前端牛马编程 赛博版 v1.0.0
    </div>

    <script>
        const vscode = acquireVsCodeApi();

        const windsurfRules = ${JSON.stringify(windsurfRules)};
        const rulesTextEl = document.getElementById('windsurfRulesText');
        if (rulesTextEl) {
            rulesTextEl.value = windsurfRules;
        }

        const copyRulesBtn = document.getElementById('copyRulesBtn');
        if (copyRulesBtn) {
            copyRulesBtn.addEventListener('click', async () => {
                try {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        await navigator.clipboard.writeText(windsurfRules);
                    } else if (rulesTextEl) {
                        rulesTextEl.focus();
                        rulesTextEl.select();
                        document.execCommand('copy');
                    }
                } catch (e) {
                    if (rulesTextEl) {
                        rulesTextEl.focus();
                        rulesTextEl.select();
                        document.execCommand('copy');
                    }
                }
            });
        }

        const uploadFileBtn = document.getElementById('uploadFileBtn');
        const copySavedPathBtn = document.getElementById('copySavedPathBtn');
        const savedPathInput = document.getElementById('savedPathInput');
        const uploadMeta = document.getElementById('uploadMeta');

        function arrayBufferToBase64(buffer) {
            let binary = '';
            const bytes = new Uint8Array(buffer);
            const chunkSize = 0x8000;
            for (let i = 0; i < bytes.length; i += chunkSize) {
                const chunk = bytes.subarray(i, i + chunkSize);
                binary += String.fromCharCode.apply(null, chunk);
            }
            return btoa(binary);
        }

        if (uploadFileBtn) {
            uploadFileBtn.addEventListener('click', () => {
                const input = document.createElement('input');
                input.type = 'file';
                input.onchange = () => {
                    const file = input.files && input.files[0];
                    if (!file) return;
                    const MAX_BYTES = 10 * 1024 * 1024;
                    if (file.size > MAX_BYTES) {
                        alert('文件过大（最大 10MB）');
                        return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => {
                        const buffer = reader.result;
                        if (!buffer) return;
                        const base64 = arrayBufferToBase64(buffer);
                        vscode.postMessage({
                            type: 'uploadFile',
                            fileName: file.name,
                            fileDataBase64: base64
                        });
                        if (uploadMeta) {
                            uploadMeta.textContent = '上传中...';
                        }
                    };
                    reader.readAsArrayBuffer(file);
                };
                input.click();
            });
        }

        if (copySavedPathBtn) {
            copySavedPathBtn.addEventListener('click', async () => {
                const text = savedPathInput ? savedPathInput.value : '';
                if (!text) return;
                try {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        await navigator.clipboard.writeText(text);
                    } else if (savedPathInput) {
                        savedPathInput.focus();
                        savedPathInput.select();
                        document.execCommand('copy');
                    }
                } catch (e) {
                    if (savedPathInput) {
                        savedPathInput.focus();
                        savedPathInput.select();
                        document.execCommand('copy');
                    }
                }
            });
        }

        const downloadRulesBtn = document.getElementById('downloadRulesBtn');
        if (downloadRulesBtn) {
            downloadRulesBtn.addEventListener('click', () => {
                vscode.postMessage({
                    type: 'downloadRulesToHome',
                    content: windsurfRules,
                });
            });
        }

        // 退出按钮
        document.getElementById('logoutBtn').addEventListener('click', () => {
            vscode.postMessage({ type: 'logout' });
        });

        // 主开关
        document.getElementById('mainToggle').addEventListener('click', function() {
            const isActive = this.classList.toggle('active');
            vscode.postMessage({ type: 'toggleEnabled', enabled: isActive });
        });

        // 上下文存储开关
        document.getElementById('contextToggle').addEventListener('click', function() {
            const isActive = this.classList.toggle('active');
            vscode.postMessage({ type: 'toggleContextStorage', enabled: isActive });
        });

        // 查看历史
        document.getElementById('viewHistoryBtn').addEventListener('click', () => {
            vscode.postMessage({ type: 'exportHistory' });
        });

        // 导出
        document.getElementById('exportBtn').addEventListener('click', () => {
            vscode.postMessage({ type: 'exportHistory' });
        });

        // 导入
        document.getElementById('importBtn').addEventListener('click', () => {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.json';
            input.onchange = (e) => {
                const file = e.target.files[0];
                if (file) {
                    const reader = new FileReader();
                    reader.onload = (event) => {
                        vscode.postMessage({
                            type: 'importHistory',
                            data: event.target.result
                        });
                    };
                    reader.readAsText(file);
                }
            };
            input.click();
        });

        // 监听状态更新
        window.addEventListener('message', (event) => {
            const data = event.data;
            if (data.type === 'stateUpdate') {
                const state = data.state;
                
                // 更新统计
                document.getElementById('totalPopups').textContent = state.stats.totalPopups;
                document.getElementById('sessions').textContent = state.stats.sessions;
                document.getElementById('currentRoundPopups').textContent = state.stats.currentRoundPopups;
                document.getElementById('extraInteractions').textContent = state.stats.extraInteractions;

                // 更新服务状态
                const statusDot = document.getElementById('statusDot');
                const httpDot = document.getElementById('httpDot');
                const statusText = document.getElementById('statusText');
                const httpText = document.getElementById('httpText');
                const portBadge = document.getElementById('portBadge');

                if (state.proxyStatus.running) {
                    statusDot.classList.remove('offline');
                    httpDot.classList.remove('offline');
                    statusText.textContent = '运行中';
                    httpText.textContent = 'HTTP服务已连接';
                } else {
                    statusDot.classList.add('offline');
                    httpDot.classList.add('offline');
                    statusText.textContent = '已停止';
                    httpText.textContent = 'HTTP服务未连接';
                }
                portBadge.textContent = '端口: ' + state.proxyStatus.port;

                // 更新开关状态
                const mainToggle = document.getElementById('mainToggle');
                const contextToggle = document.getElementById('contextToggle');
                
                if (state.enabled) {
                    mainToggle.classList.add('active');
                } else {
                    mainToggle.classList.remove('active');
                }

                if (state.contextStorageEnabled) {
                    contextToggle.classList.add('active');
                } else {
                    contextToggle.classList.remove('active');
                }
            } else if (data.type === 'exportData') {
                // 下载导出的数据
                const blob = new Blob([data.data], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'token-master-history.json';
                a.click();
                URL.revokeObjectURL(url);
            } else if (data.type === 'importResult') {
                if (data.success) {
                    alert('导入成功！');
                } else {
                    alert('导入失败，请检查文件格式');
                }
            } else if (data.type === 'fileUploadResult') {
                if (data.success) {
                    if (savedPathInput) {
                        savedPathInput.value = data.savedPath || '';
                    }
                    if (copySavedPathBtn) {
                        copySavedPathBtn.disabled = !(data.savedPath && data.savedPath.length > 0);
                    }
                    if (uploadMeta) {
                        uploadMeta.textContent = '已保存：' + (data.bytes || 0) + ' 字节';
                    }
                } else {
                    if (uploadMeta) {
                        uploadMeta.textContent = data.message || '上传失败';
                    }
                    alert(data.message || '上传失败');
                }
            }
        });

        const proxyPort = ${proxyStatus.port};
        let lastDialogId = '';

        function pollPendingDialogs() {
            fetch('http://127.0.0.1:' + proxyPort + '/api/dialog/pending')
                .then(res => res.json())
                .then(data => {
                    if (data.dialogs && data.dialogs.length > 0) {
                        const dialog = data.dialogs[0];
                        const nextId = dialog && dialog.id ? String(dialog.id) : '';
                        const nextSummary = dialog && dialog.summary ? String(dialog.summary) : 'AI 想要结束';
                        if (nextId && nextId !== lastDialogId) {
                            lastDialogId = nextId;
                            vscode.postMessage({
                                type: 'openDialog',
                                dialogId: nextId,
                                summary: nextSummary,
                                port: proxyPort,
                            });
                        }
                    }
                })
                .catch(() => {});
        }

        setInterval(pollPendingDialogs, 1000);
        pollPendingDialogs();

        // 请求初始状态
        vscode.postMessage({ type: 'getState' });
    </script>
</body>
</html>`;
    }
}
exports.TokenMasterPanel = TokenMasterPanel;
//# sourceMappingURL=panel.js.map