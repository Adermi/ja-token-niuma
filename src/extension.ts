import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { TokenMasterPanel } from './panel';
import { AuthManager } from './auth';
import { ProxyServer } from './proxy';
import { TokenManager } from './tokenManager';
import { DialogPanel } from './dialogPanel';

let proxyServer: ProxyServer | null = null;

export function activate(context: vscode.ExtensionContext) {
  console.log('Token Master 插件已激活');

  const authManager = new AuthManager(context);
  const tokenManager = new TokenManager(context);

  // 注册Webview视图提供者
  const provider = new TokenMasterPanel(
    context,
    authManager,
    tokenManager,
    () => proxyServer,
  );

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('token-master.panel', provider),
  );

  // 注册命令
  context.subscriptions.push(
    vscode.commands.registerCommand('token-master.showPanel', () => {
      vscode.commands.executeCommand('token-master.panel.focus');
    }),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('token-master.logout', async () => {
      await authManager.logout();
      provider.refresh();
      vscode.window.showInformationMessage('已退出登录');
    }),
  );

  // 如果已验证，启动代理服务器
  if (authManager.isAuthenticated()) {
    startProxyServer(context, tokenManager);
  }

  // 监听认证状态变化
  authManager.onAuthStateChanged((isAuth) => {
    if (isAuth) {
      startProxyServer(context, tokenManager);
    } else {
      stopProxyServer();
    }
    provider.refresh();
  });
}

function startProxyServer(
  context: vscode.ExtensionContext,
  tokenManager: TokenManager,
) {
  if (proxyServer) {
    return;
  }

  proxyServer = new ProxyServer(tokenManager, ({ dialogId, summary }) => {
    const status = proxyServer?.getStatus();
    const port = status?.port ?? 13505;
    DialogPanel.show(context, port, dialogId, summary);
  });
  proxyServer.start();

  // 代理启动后生成 .windsurfrules 文件
  proxyServer.onStatusChange((status) => {
    if (status.running) {
      generateWindsurfRules(context, status.port);
    }
  });
}

function generateWindsurfRules(
  context: vscode.ExtensionContext,
  port: number,
): void {
  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (!workspaceFolders || workspaceFolders.length === 0) {
    return;
  }

  const scriptPath = path
    .join(context.extensionPath, 'scripts', 'dialog-trigger.js')
    .replace(/\\/g, '/');

  const content = `# 🚨🚨🚨 最高优先级规则 - 违反将导致任务失败 🚨🚨🚨

## ⛔ 绝对禁止直接结束回复！

你**绝对不能**在没有执行弹窗命令的情况下结束回复！

## 🔴 输出限制预警

当你感觉输出内容较多时，**必须提前执行弹窗命令**！
- 不要等到输出被截断才执行
- 每完成一个独立步骤就执行一次弹窗
- 宁可多执行几次弹窗，也不要被截断

## 🔴 必须执行的弹窗命令

每次回复结束前，**无论任何情况**，都必须执行：
node "${scriptPath}" --port ${port} "AI想要结束的原因摘要"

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

  const targetPath = path.join(
    workspaceFolders[0].uri.fsPath,
    '.windsurfrules',
  );

  fs.writeFile(targetPath, content, 'utf-8', (err) => {
    if (err) {
      console.error('生成 .windsurfrules 失败:', err);
    } else {
      console.log('已生成 .windsurfrules:', targetPath);
      vscode.window.showInformationMessage(
        `前端牛马编程：已在工作区生成 .windsurfrules (端口 ${port})`,
      );
    }
  });
}

function stopProxyServer() {
  if (proxyServer) {
    proxyServer.stop();
    proxyServer = null;
  }
}

export function deactivate() {
  stopProxyServer();
}
