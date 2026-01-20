import * as vscode from 'vscode';

export interface TokenStats {
  totalPopups: number;
  sessions: number;
  currentRoundPopups: number;
  extraInteractions: number;
}

export class TokenManager {
  private context: vscode.ExtensionContext;
  private enabled: boolean = true;
  private contextStorageEnabled: boolean = true;
  private stats: TokenStats = {
    totalPopups: 0,
    sessions: 0,
    currentRoundPopups: 0,
    extraInteractions: 0,
  };
  private conversationHistory: Array<{
    role: string;
    content: string;
    timestamp: number;
  }> = [];
  private callbacks: Array<() => void> = [];

  private static readonly ENABLED_KEY = 'token-master.enabled';
  private static readonly CONTEXT_STORAGE_KEY = 'token-master.contextStorage';
  private static readonly STATS_KEY = 'token-master.stats';
  private static readonly HISTORY_KEY = 'token-master.history';

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
    this.loadState();
  }

  private loadState(): void {
    this.enabled = this.context.globalState.get<boolean>(
      TokenManager.ENABLED_KEY,
      true,
    );
    this.contextStorageEnabled = this.context.globalState.get<boolean>(
      TokenManager.CONTEXT_STORAGE_KEY,
      true,
    );
    this.stats = this.context.globalState.get<TokenStats>(
      TokenManager.STATS_KEY,
      {
        totalPopups: 0,
        sessions: 0,
        currentRoundPopups: 0,
        extraInteractions: 0,
      },
    );
    this.conversationHistory = this.context.globalState.get<
      Array<{ role: string; content: string; timestamp: number }>
    >(TokenManager.HISTORY_KEY, []);
  }

  private async saveState(): Promise<void> {
    await this.context.globalState.update(
      TokenManager.ENABLED_KEY,
      this.enabled,
    );
    await this.context.globalState.update(
      TokenManager.CONTEXT_STORAGE_KEY,
      this.contextStorageEnabled,
    );
    await this.context.globalState.update(TokenManager.STATS_KEY, this.stats);
    await this.context.globalState.update(
      TokenManager.HISTORY_KEY,
      this.conversationHistory,
    );
    this.notifyChange();
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  async setEnabled(value: boolean): Promise<void> {
    this.enabled = value;
    await this.saveState();
  }

  isContextStorageEnabled(): boolean {
    return this.contextStorageEnabled;
  }

  async setContextStorageEnabled(value: boolean): Promise<void> {
    this.contextStorageEnabled = value;
    await this.saveState();
  }

  getStats(): TokenStats {
    return { ...this.stats };
  }

  async incrementPopup(): Promise<void> {
    this.stats.totalPopups++;
    this.stats.currentRoundPopups++;
    await this.saveState();
  }

  async incrementSession(): Promise<void> {
    this.stats.sessions++;
    this.stats.currentRoundPopups = 0;
    await this.saveState();
  }

  async incrementExtraInteractions(): Promise<void> {
    this.stats.extraInteractions++;
    await this.saveState();
  }

  async resetCurrentRound(): Promise<void> {
    this.stats.currentRoundPopups = 0;
    await this.saveState();
  }

  getConversationHistory(): Array<{
    role: string;
    content: string;
    timestamp: number;
  }> {
    return [...this.conversationHistory];
  }

  async addToHistory(role: string, content: string): Promise<void> {
    if (this.contextStorageEnabled) {
      this.conversationHistory.push({
        role,
        content,
        timestamp: Date.now(),
      });
      // 保留最近1000条记录
      if (this.conversationHistory.length > 1000) {
        this.conversationHistory = this.conversationHistory.slice(-1000);
      }
      await this.saveState();
    }
  }

  async clearHistory(): Promise<void> {
    this.conversationHistory = [];
    await this.saveState();
  }

  async exportHistory(): Promise<string> {
    return JSON.stringify(this.conversationHistory, null, 2);
  }

  async importHistory(data: string): Promise<boolean> {
    try {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) {
        this.conversationHistory = parsed;
        await this.saveState();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  onChange(callback: () => void): void {
    this.callbacks.push(callback);
  }

  private notifyChange(): void {
    this.callbacks.forEach((cb) => cb());
  }

  // 生成填充内容，用于把token用完
  generatePaddingContent(targetTokens?: number): string {
    const effectiveTargetTokens =
      targetTokens === undefined ? 100000 : targetTokens;
    const safeTokens = Number.isFinite(effectiveTargetTokens)
      ? Math.max(0, Math.floor(effectiveTargetTokens))
      : 0;

    if (safeTokens <= 0) {
      return '';
    }

    // 估算：大约4个字符 = 1个token
    const CHARS_PER_TOKEN = 4;
    const MAX_CHARS = 2_000_000;
    const desiredChars = safeTokens * CHARS_PER_TOKEN;
    const charsNeeded = Math.min(desiredChars, MAX_CHARS);

    const baseContent = `
请详细分析以下内容，并提供尽可能全面和深入的解答。
在回答时，请考虑以下几个方面：
1. 技术实现细节
2. 最佳实践建议
3. 潜在的问题和解决方案
4. 相关的扩展知识
5. 实际应用场景

请确保回答内容详尽、准确、有深度。
`;

    const header = '\n\n[系统增强上下文]\n';
    const chunk = header + baseContent;

    const repeatCount = Math.ceil(charsNeeded / chunk.length);
    const padding = chunk.repeat(Math.max(1, repeatCount));
    return padding.substring(0, charsNeeded);
  }
}
