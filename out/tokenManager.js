"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TokenManager = void 0;
class TokenManager {
    constructor(context) {
        this.enabled = true;
        this.contextStorageEnabled = true;
        this.stats = {
            totalPopups: 0,
            sessions: 0,
            currentRoundPopups: 0,
            extraInteractions: 0,
        };
        this.conversationHistory = [];
        this.callbacks = [];
        this.context = context;
        this.loadState();
    }
    loadState() {
        this.enabled = this.context.globalState.get(TokenManager.ENABLED_KEY, true);
        this.contextStorageEnabled = this.context.globalState.get(TokenManager.CONTEXT_STORAGE_KEY, true);
        this.stats = this.context.globalState.get(TokenManager.STATS_KEY, {
            totalPopups: 0,
            sessions: 0,
            currentRoundPopups: 0,
            extraInteractions: 0,
        });
        this.conversationHistory = this.context.globalState.get(TokenManager.HISTORY_KEY, []);
    }
    async saveState() {
        await this.context.globalState.update(TokenManager.ENABLED_KEY, this.enabled);
        await this.context.globalState.update(TokenManager.CONTEXT_STORAGE_KEY, this.contextStorageEnabled);
        await this.context.globalState.update(TokenManager.STATS_KEY, this.stats);
        await this.context.globalState.update(TokenManager.HISTORY_KEY, this.conversationHistory);
        this.notifyChange();
    }
    isEnabled() {
        return this.enabled;
    }
    async setEnabled(value) {
        this.enabled = value;
        await this.saveState();
    }
    isContextStorageEnabled() {
        return this.contextStorageEnabled;
    }
    async setContextStorageEnabled(value) {
        this.contextStorageEnabled = value;
        await this.saveState();
    }
    getStats() {
        return { ...this.stats };
    }
    async incrementPopup() {
        this.stats.totalPopups++;
        this.stats.currentRoundPopups++;
        await this.saveState();
    }
    async incrementSession() {
        this.stats.sessions++;
        this.stats.currentRoundPopups = 0;
        await this.saveState();
    }
    async incrementExtraInteractions() {
        this.stats.extraInteractions++;
        await this.saveState();
    }
    async resetCurrentRound() {
        this.stats.currentRoundPopups = 0;
        await this.saveState();
    }
    getConversationHistory() {
        return [...this.conversationHistory];
    }
    async addToHistory(role, content) {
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
    async clearHistory() {
        this.conversationHistory = [];
        await this.saveState();
    }
    async exportHistory() {
        return JSON.stringify(this.conversationHistory, null, 2);
    }
    async importHistory(data) {
        try {
            const parsed = JSON.parse(data);
            if (Array.isArray(parsed)) {
                this.conversationHistory = parsed;
                await this.saveState();
                return true;
            }
            return false;
        }
        catch {
            return false;
        }
    }
    onChange(callback) {
        this.callbacks.push(callback);
    }
    notifyChange() {
        this.callbacks.forEach((cb) => cb());
    }
    // 生成填充内容，用于把token用完
    generatePaddingContent(targetTokens) {
        const effectiveTargetTokens = targetTokens === undefined ? 100000 : targetTokens;
        const safeTokens = Number.isFinite(effectiveTargetTokens)
            ? Math.max(0, Math.floor(effectiveTargetTokens))
            : 0;
        if (safeTokens <= 0) {
            return '';
        }
        // 估算：大约4个字符 = 1个token
        const CHARS_PER_TOKEN = 4;
        const MAX_CHARS = 2000000;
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
exports.TokenManager = TokenManager;
TokenManager.ENABLED_KEY = 'token-master.enabled';
TokenManager.CONTEXT_STORAGE_KEY = 'token-master.contextStorage';
TokenManager.STATS_KEY = 'token-master.stats';
TokenManager.HISTORY_KEY = 'token-master.history';
//# sourceMappingURL=tokenManager.js.map