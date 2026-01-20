import * as vscode from 'vscode';

type AuthCallback = (isAuthenticated: boolean) => void;

export class AuthManager {
  private context: vscode.ExtensionContext;
  private callbacks: AuthCallback[] = [];
  private static readonly AUTH_KEY = 'token-master.authKey';
  private static readonly EXPIRY_KEY = 'token-master.expiryDate';

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
  }

  isAuthenticated(): boolean {
    const key = this.context.globalState.get<string>(AuthManager.AUTH_KEY);
    const expiry = this.context.globalState.get<string>(AuthManager.EXPIRY_KEY);

    if (!key || !expiry) {
      return false;
    }

    const expiryDate = new Date(expiry);
    return expiryDate > new Date();
  }

  async authenticate(
    key: string,
  ): Promise<{ success: boolean; message: string; expiry?: string }> {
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
      await this.context.globalState.update(
        AuthManager.EXPIRY_KEY,
        expiryDate.toISOString(),
      );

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

  async logout(): Promise<void> {
    await this.context.globalState.update(AuthManager.AUTH_KEY, undefined);
    await this.context.globalState.update(AuthManager.EXPIRY_KEY, undefined);
    this.notifyAuthStateChanged(false);
  }

  getExpiryDate(): string | null {
    const expiry = this.context.globalState.get<string>(AuthManager.EXPIRY_KEY);
    if (!expiry) {
      return null;
    }
    const date = new Date(expiry);
    return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`;
  }

  onAuthStateChanged(callback: AuthCallback): void {
    this.callbacks.push(callback);
  }

  private notifyAuthStateChanged(isAuthenticated: boolean): void {
    this.callbacks.forEach((cb) => cb(isAuthenticated));
  }
}
