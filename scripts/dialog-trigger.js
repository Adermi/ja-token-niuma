#!/usr/bin/env node
/**
 * 前端牛马编程 - 弹窗触发脚本
 * 用于 AI 结束前调用，等待用户反馈后返回
 */

const http = require('http');

const args = process.argv.slice(2);
let port = 13505; // 默认端口，与 proxy.ts 一致
let summary = 'AI 想要结束对话';

// 解析参数
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--port' && args[i + 1]) {
    port = parseInt(args[i + 1], 10);
    i++;
  } else if (!args[i].startsWith('--')) {
    summary = args[i];
  }
}

console.log('[前端牛马编程] 正在连接扩展服务...');

const postData = JSON.stringify({ summary });

const options = {
  hostname: '127.0.0.1',
  port: port,
  path: '/api/dialog',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(postData),
  },
  timeout: 300000, // 5 分钟超时
};

const req = http.request(options, (res) => {
  let data = '';
  res.on('data', (chunk) => {
    data += chunk;
  });
  res.on('end', () => {
    try {
      const result = JSON.parse(data);

      // 输出 ACTION
      if (result.action) {
        console.log(`ACTION: ${result.action}`);
      }

      // 输出 FEEDBACK
      if (result.feedback) {
        const feedbackBase64 = Buffer.from(result.feedback, 'utf-8').toString(
          'base64',
        );
        console.log(`FEEDBACK_BASE64: ${feedbackBase64}`);
        console.log(`FEEDBACK_DECODED: ${result.feedback}`);
      }

      // 输出 IMAGES
      if (result.images && result.images.length > 0) {
        console.log(`IMAGES: ${result.images.join(', ')}`);
      }
    } catch (e) {
      console.log('ACTION: continue');
      console.log('FEEDBACK: 解析响应失败，请继续');
    }
  });
});

req.on('error', (e) => {
  console.error(`[前端牛马编程] 连接失败: ${e.message}`);
  console.log('ACTION: continue');
  console.log('FEEDBACK: 服务未运行，请确保插件已启动');
});

req.on('timeout', () => {
  req.destroy();
  console.log('ACTION: end');
  console.log('FEEDBACK: 等待超时');
});

req.write(postData);
req.end();
