import * as http from 'http';
import { TokenManager } from './tokenManager';

export class ProxyServer {
  private server: http.Server | null = null;
  private tokenManager: TokenManager;
  private onDialogRequested?: (args: {
    dialogId: string;
    summary: string;
  }) => void;
  private port: number = 13505;
  private isRunning: boolean = false;
  private callbacks: Array<
    (status: { running: boolean; port: number }) => void
  > = [];
  private pendingDialogs: Map<
    string,
    {
      summary: string;
      resolve: (result: {
        action: string;
        feedback?: string;
        images?: string[];
      }) => void;
    }
  > = new Map();
  private dialogCounter: number = 0;

  constructor(
    tokenManager: TokenManager,
    onDialogRequested?: (args: { dialogId: string; summary: string }) => void,
  ) {
    this.tokenManager = tokenManager;
    this.onDialogRequested = onDialogRequested;
  }

  start(): void {
    if (this.isRunning) {
      return;
    }

    this.server = http.createServer((req, res) => {
      this.handleRequest(req, res);
    });

    this.server.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        console.log(`端口 ${this.port} 被占用，尝试下一个端口`);
        this.port++;
        this.start();
      } else {
        console.error('服务器错误:', err);
      }
    });

    this.server.listen(this.port, '127.0.0.1', () => {
      this.isRunning = true;
      console.log(`Token Master 代理服务器运行在端口 ${this.port}`);
      this.notifyStatusChange();
    });
  }

  stop(): void {
    if (this.server) {
      this.server.close();
      this.server = null;
      this.isRunning = false;
      this.notifyStatusChange();
    }
  }

  getStatus(): { running: boolean; port: number } {
    return {
      running: this.isRunning,
      port: this.port,
    };
  }

  onStatusChange(
    callback: (status: { running: boolean; port: number }) => void,
  ): void {
    this.callbacks.push(callback);
  }

  private notifyStatusChange(): void {
    const status = this.getStatus();
    this.callbacks.forEach((cb) => cb(status));
  }

  private handleRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): void {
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
    } else if (url === '/api/stats') {
      this.handleStatsRequest(res);
    } else if (url === '/api/process' && req.method === 'POST') {
      this.handleProcessRequest(req, res);
    } else if (url === '/api/toggle' && req.method === 'POST') {
      this.handleToggleRequest(req, res);
    } else if (url === '/api/dialog' && req.method === 'POST') {
      this.handleDialogRequest(req, res);
    } else if (url === '/api/dialog/respond' && req.method === 'POST') {
      this.handleDialogResponse(req, res);
    } else if (url === '/api/dialog/pending' && req.method === 'GET') {
      this.handlePendingDialogs(res);
    } else {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found' }));
    }
  }

  private handleStatusRequest(res: http.ServerResponse): void {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        enabled: this.tokenManager.isEnabled(),
        running: this.isRunning,
        port: this.port,
      }),
    );
  }

  private handleStatsRequest(res: http.ServerResponse): void {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(this.tokenManager.getStats()));
  }

  private handleProcessRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): void {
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
          res.end(
            JSON.stringify({
              processed: false,
              message,
            }),
          );
          return;
        }

        // 记录到历史
        await this.tokenManager.addToHistory('user', message);
        await this.tokenManager.incrementPopup();

        // 生成填充内容以使用更多token
        const safeTargetTokens = Number.isFinite(targetTokens)
          ? Math.max(0, Math.floor(Number(targetTokens)))
          : undefined;
        const padding =
          this.tokenManager.generatePaddingContent(safeTargetTokens);
        const enhancedMessage = `${message}\n\n${padding}`;

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            processed: true,
            message: enhancedMessage,
            stats: this.tokenManager.getStats(),
          }),
        );
      } catch (error) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid request' }));
      }
    });
  }

  private handleToggleRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): void {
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
        res.end(
          JSON.stringify({
            success: true,
            enabled: this.tokenManager.isEnabled(),
          }),
        );
      } catch (error) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid request' }));
      }
    });
  }

  private handleDialogRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): void {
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
        } catch {
          // ignore
        }

        await this.tokenManager.incrementPopup();

        const result = await new Promise<{
          action: string;
          feedback?: string;
          images?: string[];
        }>((resolve) => {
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
      } catch (error) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid request' }));
      }
    });
  }

  private handleDialogResponse(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): void {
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
      } catch (error) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid request' }));
      }
    });
  }

  private handlePendingDialogs(res: http.ServerResponse): void {
    const dialogs = Array.from(this.pendingDialogs.entries()).map(
      ([id, { summary }]) => ({ id, summary }),
    );
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ dialogs }));
  }
}
