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
exports.DialogPanel = void 0;
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
class DialogPanel {
    static show(context, proxyPort, dialogId, summary) {
        // 增加计数
        DialogPanel.dialogCount++;
        const count = DialogPanel.dialogCount;
        // 显示 VSCode 通知
        vscode.window
            .showInformationMessage(`🔔 AI 请求继续 (第 ${count} 次) - 点击查看`, '打开对话窗口', '继续工作', '结束')
            .then((selection) => {
            if (selection === '打开对话窗口') {
                DialogPanel.currentPanel?.panel.reveal(vscode.ViewColumn.Active, false);
            }
            else if (selection === '继续工作') {
                DialogPanel.quickRespond(proxyPort, dialogId, 'continue');
            }
            else if (selection === '结束') {
                DialogPanel.quickRespond(proxyPort, dialogId, 'end');
            }
        });
        if (DialogPanel.currentPanel) {
            DialogPanel.currentPanel.proxyPort = proxyPort;
            DialogPanel.currentPanel.dialogId = dialogId;
            DialogPanel.currentPanel.summary = summary;
            DialogPanel.currentPanel.currentCount = count;
            DialogPanel.currentPanel.panel.title = `🔔 AI 请求继续 (${count})`;
            DialogPanel.currentPanel.panel.webview.html =
                DialogPanel.currentPanel.getHtml();
            // 强制置前显示（用户无需手动点通知按钮）
            DialogPanel.currentPanel.panel.reveal(vscode.ViewColumn.Active, false);
            return;
        }
        const panel = vscode.window.createWebviewPanel('token-master.dialog', `🔔 AI 请求继续 (${count})`, vscode.ViewColumn.Active, {
            enableScripts: true,
            localResourceRoots: [context.extensionUri],
            retainContextWhenHidden: true,
        });
        // 强制置前显示（用户无需手动点通知按钮）
        panel.reveal(vscode.ViewColumn.Active, false);
        DialogPanel.currentPanel = new DialogPanel(panel, context, proxyPort, dialogId, summary, count);
    }
    static quickRespond(port, dialogId, action) {
        const http = require('http');
        const postData = JSON.stringify({ dialogId, action });
        const req = http.request({
            hostname: '127.0.0.1',
            port,
            path: '/api/dialog/respond',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData),
            },
        }, () => { });
        req.write(postData);
        req.end();
    }
    constructor(panel, context, proxyPort, dialogId, summary, count) {
        this.panel = panel;
        this.context = context;
        this.proxyPort = proxyPort;
        this.dialogId = dialogId;
        this.summary = summary;
        this.currentCount = count;
        this.panel.webview.html = this.getHtml();
        this.panel.onDidDispose(() => {
            DialogPanel.currentPanel = undefined;
        });
        this.panel.webview.onDidReceiveMessage(async (message) => {
            switch (message?.type) {
                case 'uploadDialogFile':
                    await this.handleUploadDialogFile(message);
                    break;
                case 'uploadLocalPath':
                    await this.handleUploadLocalPath(message);
                    break;
                case 'closePanel':
                    this.panel.dispose();
                    break;
                case 'notifyHeight':
                    break;
            }
        });
    }
    async handleUploadDialogFile(message) {
        try {
            const fileName = typeof message.fileName === 'string' ? message.fileName : '';
            const fileDataBase64 = typeof message.fileDataBase64 === 'string'
                ? message.fileDataBase64
                : '';
            if (!fileName || !fileDataBase64) {
                this.panel.webview.postMessage({
                    type: 'dialogFileUploadResult',
                    success: false,
                    message: '文件无效',
                });
                return;
            }
            const buffer = Buffer.from(fileDataBase64, 'base64');
            const MAX_BYTES = 10 * 1024 * 1024;
            if (buffer.byteLength > MAX_BYTES) {
                this.panel.webview.postMessage({
                    type: 'dialogFileUploadResult',
                    success: false,
                    message: '文件过大（最大 10MB）',
                });
                return;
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
            this.panel.webview.postMessage({
                type: 'dialogFileUploadResult',
                success: true,
                savedPath: targetPath,
                bytes: buffer.byteLength,
            });
        }
        catch {
            this.panel.webview.postMessage({
                type: 'dialogFileUploadResult',
                success: false,
                message: '保存失败',
            });
        }
    }
    async handleUploadLocalPath(message) {
        try {
            const filePath = typeof message.filePath === 'string' ? message.filePath : '';
            if (!filePath) {
                this.panel.webview.postMessage({
                    type: 'dialogFileUploadResult',
                    success: false,
                    message: '文件路径无效',
                });
                return;
            }
            const MAX_BYTES = 10 * 1024 * 1024;
            const uploadSingleFile = async (absPath) => {
                // 检查文件是否存在
                try {
                    await fs.promises.access(absPath, fs.constants.R_OK);
                }
                catch {
                    this.panel.webview.postMessage({
                        type: 'dialogFileUploadResult',
                        success: false,
                        message: '文件不存在或无法读取',
                    });
                    return;
                }
                const buffer = await fs.promises.readFile(absPath);
                if (buffer.byteLength > MAX_BYTES) {
                    this.panel.webview.postMessage({
                        type: 'dialogFileUploadResult',
                        success: false,
                        message: '文件过大（最大 10MB）',
                    });
                    return;
                }
                const fileName = path.basename(absPath);
                const targetDir = this.context.globalStorageUri.fsPath;
                await fs.promises.mkdir(targetDir, { recursive: true });
                const targetPath = path.join(targetDir, `${Date.now()}_${fileName}`);
                await fs.promises.writeFile(targetPath, buffer);
                const ext = path.extname(fileName).toLowerCase().slice(1);
                const isImage = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'].includes(ext);
                let previewDataUrl;
                if (isImage) {
                    const mimeTypes = {
                        png: 'image/png',
                        jpg: 'image/jpeg',
                        jpeg: 'image/jpeg',
                        gif: 'image/gif',
                        webp: 'image/webp',
                        bmp: 'image/bmp',
                    };
                    const mimeType = mimeTypes[ext] || 'image/png';
                    previewDataUrl = `data:${mimeType};base64,${buffer.toString('base64')}`;
                }
                this.panel.webview.postMessage({
                    type: 'dialogFileUploadResult',
                    success: true,
                    savedPath: targetPath,
                    bytes: buffer.byteLength,
                    fileName: fileName,
                    previewDataUrl: previewDataUrl,
                });
            };
            const stat = await fs.promises.stat(filePath);
            if (stat.isDirectory()) {
                const walk = async (dir) => {
                    const entries = await fs.promises.readdir(dir, {
                        withFileTypes: true,
                    });
                    for (const ent of entries) {
                        const abs = path.join(dir, ent.name);
                        if (ent.isDirectory()) {
                            await walk(abs);
                        }
                        else if (ent.isFile()) {
                            await uploadSingleFile(abs);
                        }
                    }
                };
                await walk(filePath);
                return;
            }
            await uploadSingleFile(filePath);
        }
        catch (e) {
            this.panel.webview.postMessage({
                type: 'dialogFileUploadResult',
                success: false,
                message: '处理文件失败: ' + (e instanceof Error ? e.message : '未知错误'),
            });
        }
    }
    getHtml() {
        const safeSummary = JSON.stringify(this.summary || 'AI 想要结束');
        const safeDialogId = JSON.stringify(this.dialogId);
        const safePort = JSON.stringify(this.proxyPort);
        const safeCount = this.currentCount;
        return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AI 请求继续</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      padding: 0;
      color: rgba(226, 232, 240, 0.92);
      background: radial-gradient(1200px 600px at 15% 10%, rgba(56, 189, 248, 0.10), transparent 55%),
                  radial-gradient(900px 500px at 85% 25%, rgba(34, 197, 94, 0.08), transparent 55%),
                  linear-gradient(180deg, #0b1220, #0b1220 45%, #0a1020);
      min-height: 100vh;
    }
    .wrap {
      max-width: 860px;
      margin: 24px auto 0;
      padding: 0 18px 24px;
    }
    .card {
      background: rgba(15, 23, 42, 0.55);
      border: 1px solid rgba(148, 163, 184, 0.12);
      border-radius: 14px;
      padding: 16px;
      box-shadow: 0 18px 42px rgba(0, 0, 0, 0.32);
      backdrop-filter: blur(12px);
      min-height: calc(100vh - 48px);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    body.dragging { filter: saturate(0.92) brightness(1.04); }
    body.dragging::after {
      content: '📁 释放以上传文件';
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      padding: 10px 14px;
      border: 1px solid rgba(56, 189, 248, 0.25);
      background: rgba(15, 23, 42, 0.80);
      border-radius: 10px;
      font-size: 14px;
      color: rgba(226, 232, 240, 0.95);
      backdrop-filter: blur(10px);
      pointer-events: none;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 10px;
      padding-bottom: 8px;
      border-bottom: 1px solid rgba(148, 163, 184, 0.18);
    }
    .header-title {
      font-size: 14px;
      font-weight: 600;
      color: rgba(226, 232, 240, 0.92);
    }
    .header-count {
      font-size: 12px;
      color: rgba(148, 163, 184, 0.95);
      background: rgba(15, 23, 42, 0.55);
      border: 1px solid rgba(148, 163, 184, 0.12);
      padding: 4px 10px;
      border-radius: 12px;
    }
    .summary {
      background: rgba(15, 23, 42, 0.60);
      border-left: 3px solid rgba(56, 189, 248, 0.70);
      border: 1px solid rgba(148, 163, 184, 0.12);
      padding: 10px 12px;
      margin-bottom: 12px;
      font-size: 13px;
      line-height: 1.5;
      border-radius: 10px;
    }
    .content {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .composer {
      margin-top: auto;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    textarea {
      width: 100%;
      min-height: 44px;
      max-height: 140px;
      padding: 10px;
      border: 1px solid rgba(148, 163, 184, 0.14);
      border-radius: 10px;
      background: rgba(15, 23, 42, 0.55);
      color: rgba(226, 232, 240, 0.92);
      font-size: 13px;
      resize: vertical;
      outline: none;
      margin-bottom: 12px;
    }
    textarea:focus { border-color: rgba(56, 189, 248, 0.55); box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.10); }
    textarea::placeholder { color: rgba(148, 163, 184, 0.55); }
    .previews {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 10px;
      background: rgba(15, 23, 42, 0.40);
      border: 1px dashed rgba(148, 163, 184, 0.18);
      border-radius: 12px;
      min-height: 72px;
      align-items: center;
    }
    .previews:empty {
      padding: 0;
      border: none;
      background: transparent;
      min-height: 0;
      margin: 0;
    }
    .files { margin: 0; }
    .file {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 10px;
      background: rgba(15, 23, 42, 0.55);
      border: 1px solid rgba(148, 163, 184, 0.10);
      border-radius: 10px;
      margin-bottom: 6px;
      font-size: 12px;
    }
    .file-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: rgba(226, 232, 240, 0.72); }
    .file-remove {
      width: 18px;
      height: 18px;
      border: none;
      background: rgba(239, 68, 68, 0.90);
      color: #fff;
      border-radius: 50%;
      cursor: pointer;
      font-size: 12px;
      line-height: 1;
    }
    .file-remove:hover { background: rgba(239, 68, 68, 1); }
    .preview {
      position: relative;
      width: 50px;
      height: 50px;
      border-radius: 10px;
      overflow: hidden;
      border: 1px solid rgba(148, 163, 184, 0.14);
      background: rgba(15, 23, 42, 0.55);
    }
    .preview img { width: 100%; height: 100%; object-fit: cover; }
    .preview .rm {
      position: absolute;
      top: 2px;
      right: 2px;
      width: 14px;
      height: 14px;
      background: rgba(255,71,87,0.9);
      border: none;
      border-radius: 50%;
      color: #fff;
      font-size: 10px;
      cursor: pointer;
    }
    .actions {
      display: flex;
      gap: 10px;
    }
    .btn {
      flex: 1;
      padding: 12px;
      border: none;
      border-radius: 12px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: opacity 0.15s;
    }
    .btn:hover { opacity: 0.9; }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-ok { background: linear-gradient(135deg, rgba(56, 189, 248, 0.95), rgba(34, 197, 94, 0.85)); color: rgba(2, 6, 23, 0.95); }
    .btn-no { background: linear-gradient(135deg, rgba(239, 68, 68, 0.92), rgba(244, 63, 94, 0.82)); color: #fff; }
    .meta {
      margin-top: 8px;
      padding: 8px;
      font-size: 11px;
      text-align: center;
      color: rgba(148, 163, 184, 0.85);
      border-radius: 10px;
      border: 1px solid rgba(148, 163, 184, 0.10);
      background: rgba(15, 23, 42, 0.35);
    }
    .meta.ok { background: rgba(34, 197, 94, 0.10); color: rgba(34, 197, 94, 0.95); border-color: rgba(34, 197, 94, 0.18); }
    .meta.err { background: rgba(239, 68, 68, 0.10); color: rgba(239, 68, 68, 0.95); border-color: rgba(239, 68, 68, 0.18); }
    .tip {
      margin-top: 8px;
      font-size: 11px;
      color: rgba(148, 163, 184, 0.65);
      text-align: center;
    }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <div class="header">
        <span class="header-title">🔔 AI 请求继续</span>
        <span class="header-count">第 ${safeCount} 次</span>
      </div>

      <div class="content">
        <div class="summary" id="summary"></div>
      </div>

      <div class="composer">
        <div class="previews" id="previews"></div>
        <div class="files" id="files"></div>
        <textarea id="feedback" placeholder="反馈或新指令（可选）... Ctrl+V 粘贴图片，拖拽文件到页面任意位置上传"></textarea>
        <div class="actions">
          <button class="btn btn-ok" id="continueBtn">继续</button>
          <button class="btn btn-no" id="endBtn">结束</button>
        </div>
        <div class="meta" id="meta"></div>
        <div class="tip">Ctrl+Enter 继续 · Esc 结束 · 拖拽/粘贴上传文件</div>
      </div>
    </div>
  </div>

  <script>
    const vscode = acquireVsCodeApi();

    const summaryText = ${safeSummary};
    const dialogId = ${safeDialogId};
    const proxyPort = ${safePort};

    const summaryEl = document.getElementById('summary');
    const feedbackEl = document.getElementById('feedback');
    const filesEl = document.getElementById('files');
    const previewsEl = document.getElementById('previews');
    const metaEl = document.getElementById('meta');

    if (summaryEl) summaryEl.textContent = summaryText;

    const savedPaths = [];
    const previews = [];
    const uploading = new Set();

    function getFileIcon(fileName) {
      const ext = (fileName || '').split('.').pop().toLowerCase();
      const icons = {
        'png': '🖼️', 'jpg': '🖼️', 'jpeg': '🖼️', 'gif': '🖼️', 'webp': '🖼️', 'svg': '🖼️',
        'pdf': '📄', 'doc': '📝', 'docx': '📝', 'txt': '📝', 'md': '📝',
        'js': '📜', 'ts': '📜', 'py': '📜', 'java': '📜', 'cpp': '📜', 'c': '📜',
        'json': '📋', 'xml': '📋', 'yaml': '📋', 'yml': '📋',
        'zip': '📦', 'rar': '📦', 'tar': '📦', 'gz': '📦',
        'mp3': '🎵', 'wav': '🎵', 'mp4': '🎬', 'avi': '🎬', 'mov': '🎬',
      };
      return icons[ext] || '📎';
    }

    function isImageFile(fileName) {
      const ext = (fileName || '').split('.').pop().toLowerCase();
      return ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'].includes(ext);
    }

    function renderFiles() {
      if (!filesEl) return;
      filesEl.innerHTML = '';
      for (let i = 0; i < savedPaths.length; i++) {
        const p = savedPaths[i];
        const fileName = p.split('/').pop() || p;
        const div = document.createElement('div');
        div.className = 'file';
        div.innerHTML = '<span>' + getFileIcon(fileName) + '</span><span class="file-name" title="' + p + '">' + fileName + '</span><button class="file-remove" data-index="' + i + '">×</button>';
        const removeBtn = div.querySelector('.file-remove');
        if (removeBtn) {
          removeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const idx = parseInt(removeBtn.getAttribute('data-index'), 10);
            savedPaths.splice(idx, 1);
            if (previews[idx]) {
              previews.splice(idx, 1);
              renderPreviews();
            }
            renderFiles();
          });
        }
        filesEl.appendChild(div);
      }
    }

    function renderPreviews() {
      if (!previewsEl) return;
      previewsEl.innerHTML = '';
      for (let i = 0; i < previews.length; i++) {
        const item = previews[i];
        if (item.dataUrl) {
          const div = document.createElement('div');
          div.className = 'preview';
          div.innerHTML = '<img src="' + item.dataUrl + '" alt="" /><button class="rm" data-index="' + i + '">×</button>';
          div.querySelector('.rm').addEventListener('click', (e) => {
            e.stopPropagation();
            previews.splice(i, 1);
            renderPreviews();
          });
          previewsEl.appendChild(div);
        }
      }
    }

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

    async function uploadFile(file) {
      if (!file) return;
      const MAX_BYTES = 10 * 1024 * 1024;
      if (file.size > MAX_BYTES) {
        setMeta('文件过大（最大 10MB）', 'error');
        return;
      }

      const key = file.name + ':' + file.size + ':' + (file.lastModified || Date.now());
      if (uploading.has(key)) return;
      uploading.add(key);

      setMeta('⏳ 上传中: ' + file.name, '');

      const buffer = await file.arrayBuffer();
      const base64 = arrayBufferToBase64(buffer);

      if (isImageFile(file.name)) {
        const reader = new FileReader();
        reader.onload = () => {
          previews.push({ name: file.name, dataUrl: reader.result });
          renderPreviews();
        };
        reader.readAsDataURL(file);
      }

      vscode.postMessage({
        type: 'uploadDialogFile',
        fileName: file.name,
        fileDataBase64: base64,
      });
    }

    function setMeta(text, type) {
      if (!metaEl) return;
      metaEl.textContent = text;
      const cls = type === 'success' ? 'ok' : type === 'error' ? 'err' : '';
      metaEl.className = 'meta' + (cls ? ' ' + cls : '');
    }

    // 全页面拖拽上传（支持文件夹）
    let dragCounter = 0;

    document.body.addEventListener('dragenter', (e) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounter++;
      document.body.classList.add('dragging');
    });

    document.body.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'copy';
    });

    document.body.addEventListener('dragleave', (e) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounter--;
      if (dragCounter === 0) {
        document.body.classList.remove('dragging');
      }
    });

    document.body.addEventListener('drop', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounter = 0;
      document.body.classList.remove('dragging');
      
      const dt = e.dataTransfer;
      if (!dt) return;
      
      // 处理普通文件/文件夹拖拽（系统拖拽可能携带目录 entry）
      const items = dt.items ? Array.from(dt.items) : [];
      if (items.length > 0) {
        const toEntry = (it) => (it && it.webkitGetAsEntry ? it.webkitGetAsEntry() : null);

        const traverseEntry = async (entry) => {
          if (!entry) return;
          if (entry.isFile) {
            await new Promise((resolve) => {
              entry.file(async (file) => {
                await uploadFile(file);
                resolve(undefined);
              });
            });
            return;
          }
          if (entry.isDirectory) {
            const reader = entry.createReader();
            const readBatch = () =>
              new Promise((resolve) => reader.readEntries((ents) => resolve(ents || [])));

            while (true) {
              const ents = await readBatch();
              if (!ents || ents.length === 0) break;
              for (const ent of ents) {
                await traverseEntry(ent);
              }
            }
          }
        };

        let handled = false;
        for (const it of items) {
          const entry = toEntry(it);
          if (entry) {
            handled = true;
            await traverseEntry(entry);
          }
        }
        if (handled) return;
      }

      // fallback：处理普通文件拖拽
      const files = dt.files;
      if (files && files.length > 0) {
        for (let i = 0; i < files.length; i++) {
          await uploadFile(files[i]);
        }
        return;
      }
      
      // 处理 VSCode 工作区拖拽的文件路径 (text/uri-list 或 text/plain)
      const uriList = dt.getData('text/uri-list') || dt.getData('text/plain') || '';
      if (uriList) {
        const lines = uriList.split('\\n').filter(l => l.trim() && !l.startsWith('#'));
        for (const line of lines) {
          let filePath = line.trim();
          // 处理 file:// 协议
          if (filePath.startsWith('file://')) {
            filePath = decodeURIComponent(filePath.replace('file://', ''));
          }
          if (filePath) {
            // 通知扩展处理本地文件路径
            vscode.postMessage({
              type: 'uploadLocalPath',
              filePath: filePath,
            });
          }
        }
      }
    });

    // 粘贴上传（全局监听）
    document.addEventListener('paste', async (e) => {
      const items = e.clipboardData && e.clipboardData.items ? e.clipboardData.items : [];
      for (const item of items) {
        if (item.kind === 'file') {
          e.preventDefault();
          const file = item.getAsFile();
          if (file) {
            await uploadFile(file);
          }
        }
      }
    });

    function respond(action) {
      const feedback = feedbackEl ? feedbackEl.value.trim() : '';
      
      const continueBtn = document.getElementById('continueBtn');
      const endBtn = document.getElementById('endBtn');
      if (continueBtn) continueBtn.disabled = true;
      if (endBtn) endBtn.disabled = true;
      
      setMeta('⏳ 提交中...', '');

      fetch('http://127.0.0.1:' + proxyPort + '/api/dialog/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dialogId,
          action,
          feedback: feedback || undefined,
          images: savedPaths.length > 0 ? savedPaths : undefined,
        })
      }).then(() => {
        setMeta('✅ 已提交 - ' + (action === 'continue' ? '继续工作' : '结束任务'), 'success');
        // 通知扩展关闭窗口
        setTimeout(() => {
          vscode.postMessage({ type: 'closePanel' });
        }, 500);
      }).catch((e) => {
        setMeta('❌ 提交失败: ' + (e && e.message ? e.message : 'unknown'), 'error');
        if (continueBtn) continueBtn.disabled = false;
        if (endBtn) endBtn.disabled = false;
      });
    }

    document.getElementById('continueBtn').addEventListener('click', () => respond('continue'));
    document.getElementById('endBtn').addEventListener('click', () => respond('end'));

    window.addEventListener('message', (event) => {
      const data = event.data;
      if (!data) return;
      if (data.type === 'dialogFileUploadResult') {
        if (data.success) {
          if (data.savedPath && !savedPaths.includes(data.savedPath)) {
            savedPaths.push(data.savedPath);
          }
          // 处理图片预览（来自服务端的 previewDataUrl）
          if (data.previewDataUrl) {
            const fileName = data.fileName || data.savedPath.split('/').pop() || 'image';
            previews.push({ name: fileName, dataUrl: data.previewDataUrl });
            renderPreviews();
          }
          renderFiles();
          const size = data.bytes || 0;
          const sizeStr = size > 1024 * 1024 
            ? (size / 1024 / 1024).toFixed(2) + ' MB' 
            : size > 1024 
              ? (size / 1024).toFixed(1) + ' KB' 
              : size + ' B';
          setMeta('✅ 已保存: ' + sizeStr, 'success');
        } else {
          setMeta('❌ ' + (data.message || '上传失败'), 'error');
        }
      }
    });

    // 键盘快捷键
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        respond('continue');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        respond('end');
      }
    });
  </script>
</body>
</html>`;
    }
}
exports.DialogPanel = DialogPanel;
DialogPanel.dialogCount = 0;
//# sourceMappingURL=dialogPanel.js.map