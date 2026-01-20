"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthManager = void 0;
class AuthManager {
    constructor(context) {
        this.callbacks = [];
        this.context = context;
    }
    isAuthenticated() {
        const key = this.context.globalState.get(AuthManager.AUTH_KEY);
        const expiry = this.context.globalState.get(AuthManager.EXPIRY_KEY);
        if (!key || !expiry) {
            return false;
        }
        const expiryDate = new Date(expiry);
        return expiryDate > new Date();
    }
    async authenticate(key) {
        // 简单的密钥验证逻辑
        // 实际项目中应该调用后端API验证
        if (key && key.length >= 8) {
            // 模拟验证成功，设置100年有效期
            const expiryDate = new Date();
            expiryDate.setFullYear(expiryDate.getFullYear() + 100);
            const expiryStr = expiryDate
                .toISOString()
                .split('T')[0]
                .replace(/-/g, '/');
            await this.context.globalState.update(AuthManager.AUTH_KEY, key);
            await this.context.globalState.update(AuthManager.EXPIRY_KEY, expiryDate.toISOString());
            this.notifyAuthStateChanged(true);
            return {
                success: true,
                message: '验证成功',
                expiry: expiryStr,
            };
        }
        return {
            success: false,
            message: '密钥无效，请输入至少8位的密钥',
        };
    }
    async logout() {
        await this.context.globalState.update(AuthManager.AUTH_KEY, undefined);
        await this.context.globalState.update(AuthManager.EXPIRY_KEY, undefined);
        this.notifyAuthStateChanged(false);
    }
    getExpiryDate() {
        const expiry = this.context.globalState.get(AuthManager.EXPIRY_KEY);
        if (!expiry) {
            return null;
        }
        const date = new Date(expiry);
        return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`;
    }
    onAuthStateChanged(callback) {
        this.callbacks.push(callback);
    }
    notifyAuthStateChanged(isAuthenticated) {
        this.callbacks.forEach((cb) => cb(isAuthenticated));
    }
}
exports.AuthManager = AuthManager;
AuthManager.AUTH_KEY = 'token-master.authKey';
AuthManager.EXPIRY_KEY = 'token-master.expiryDate';
//# sourceMappingURL=auth.js.map