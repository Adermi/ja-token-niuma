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
exports.ProxyServer = void 0;
const http = __importStar(require("http"));
class ProxyServer {
    constructor(tokenManager, onDialogRequested) {
        this.server = null;
        this.port = 13505;
        this.isRunning = false;
        this.callbacks = [];
        this.pendingDialogs = new Map();
        this.dialogCounter = 0;
        this.tokenManager = tokenManager;
        this.onDialogRequested = onDialogRequested;
    }
    start() {
        if (this.isRunning) {
            return;
        }
        this.server = http.createServer((req, res) => {
            this.handleRequest(req, res);
        });
        this.server.on('error', (err) => {
            if (err.code === 'EADDRINUSE') {
                console.log(`端口 ${this.port} 被占用，尝试下一个端口`);
                this.port++;
                this.start();
            }
            else {
                console.error('服务器错误:', err);
            }
        });
        this.server.listen(this.port, '127.0.0.1', () => {
            this.isRunning = true;
            console.log(`Token Master 代理服务器运行在端口 ${this.port}`);
            this.notifyStatusChange();
        });
    }
    stop() {
        if (this.server) {
            this.server.close();
            this.server = null;
            this.isRunning = false;
            this.notifyStatusChange();
        }
    }
    getStatus() {
        return {
            running: this.isRunning,
            port: this.port,
        };
    }
    onStatusChange(callback) {
        this.callbacks.push(callback);
    }
    notifyStatusChange() {
        const status = this.getStatus();
        this.callbacks.forEach((cb) => cb(status));
    }
    handleRequest(req, res) {
        // 设置CORS头
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        if (req.method === 'OPTIONS') {
            res.writeHead(200);
            res.end();
            return;
        }
        const url = req.url || '/';
        // API端点
        if (url === '/api/status') {
            this.handleStatusRequest(res);
        }
        else if (url === '/api/stats') {
            this.handleStatsRequest(res);
        }
        else if (url === '/api/process' && req.method === 'POST') {
            this.handleProcessRequest(req, res);
        }
        else if (url === '/api/toggle' && req.method === 'POST') {
            this.handleToggleRequest(req, res);
        }
        else if (url === '/api/dialog' && req.method === 'POST') {
            this.handleDialogRequest(req, res);
        }
        else if (url === '/api/dialog/respond' && req.method === 'POST') {
            this.handleDialogResponse(req, res);
        }
        else if (url === '/api/dialog/pending' && req.method === 'GET') {
            this.handlePendingDialogs(res);
        }
        else {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Not found' }));
        }
    }
    handleStatusRequest(res) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
            enabled: this.tokenManager.isEnabled(),
            running: this.isRunning,
            port: this.port,
        }));
    }
    handleStatsRequest(res) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(this.tokenManager.getStats()));
    }
    handleProcessRequest(req, res) {
        let body = '';
        req.on('data', (chunk) => {
            body += chunk.toString();
        });
        req.on('end', async () => {
            try {
                const data = JSON.parse(body);
                const { message, targetTokens } = data;
                if (!this.tokenManager.isEnabled()) {
                    // 如果功能未启用，直接返回原始消息
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({
                        processed: false,
                        message,
                    }));
                    return;
                }
                // 记录到历史
                await this.tokenManager.addToHistory('user', message);
                await this.tokenManager.incrementPopup();
                // 生成填充内容以使用更多token
                const safeTargetTokens = Number.isFinite(targetTokens)
                    ? Math.max(0, Math.floor(Number(targetTokens)))
                    : undefined;
                const padding = this.tokenManager.generatePaddingContent(safeTargetTokens);
                const enhancedMessage = `${message}\n\n${padding}`;
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    processed: true,
                    message: enhancedMessage,
                    stats: this.tokenManager.getStats(),
                }));
            }
            catch (error) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Invalid request' }));
            }
        });
    }
    handleToggleRequest(req, res) {
        let body = '';
        req.on('data', (chunk) => {
            body += chunk.toString();
        });
        req.on('end', async () => {
            try {
                const data = JSON.parse(body);
                const { enabled } = data;
                await this.tokenManager.setEnabled(enabled);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    success: true,
                    enabled: this.tokenManager.isEnabled(),
                }));
            }
            catch (error) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Invalid request' }));
            }
        });
    }
    handleDialogRequest(req, res) {
        let body = '';
        req.on('data', (chunk) => {
            body += chunk.toString();
        });
        req.on('end', async () => {
            try {
                const data = JSON.parse(body);
                const { summary } = data;
                const dialogId = `dialog_${++this.dialogCounter}_${Date.now()}`;
                // 通知扩展：收到 dialog 请求，立即弹出窗口（不依赖主面板轮询）
                try {
                    this.onDialogRequested?.({
                        dialogId,
                        summary: summary || 'AI 想要结束',
                    });
                }
                catch {
                    // ignore
                }
                await this.tokenManager.incrementPopup();
                const result = await new Promise((resolve) => {
                    this.pendingDialogs.set(dialogId, {
                        summary: summary || 'AI 想要结束',
                        resolve,
                    });
                    this.notifyStatusChange();
                    setTimeout(() => {
                        if (this.pendingDialogs.has(dialogId)) {
                            this.pendingDialogs.delete(dialogId);
                            resolve({ action: 'end', feedback: '等待超时' });
                        }
                    }, 300000);
                });
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(result));
            }
            catch (error) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Invalid request' }));
            }
        });
    }
    handleDialogResponse(req, res) {
        let body = '';
        req.on('data', (chunk) => {
            body += chunk.toString();
        });
        req.on('end', async () => {
            try {
                const data = JSON.parse(body);
                const { dialogId, action, feedback, images } = data;
                const pending = this.pendingDialogs.get(dialogId);
                if (pending) {
                    this.pendingDialogs.delete(dialogId);
                    pending.resolve({ action: action || 'continue', feedback, images });
                    if (action === 'continue' && feedback) {
                        await this.tokenManager.incrementExtraInteractions();
                    }
                }
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: true }));
            }
            catch (error) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Invalid request' }));
            }
        });
    }
    handlePendingDialogs(res) {
        const dialogs = Array.from(this.pendingDialogs.entries()).map(([id, { summary }]) => ({ id, summary }));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ dialogs }));
    }
}
exports.ProxyServer = ProxyServer;
//# sourceMappingURL=proxy.js.map