/**
 * Puente WebMCP sobre Playwright Headless.
 *
 * Mantiene una pestaña aislada por usuario (chatId / phoneId) contra la tienda publicada
 * en GitHub Pages, descubre dinámicamente sus contratos WebMCP y los ejecuta en el navegador real.
 */
import { chromium } from "playwright";

const SESSION_TTL_MS = 20 * 60 * 1000; // 20 minutos de inactividad

export class WebMCPBrowserBridge {
  constructor({ storeUrl, headless = true }) {
    this.storeUrl = storeUrl;
    this.headless = headless;
    this.browser = null;
    /** @type {Map<string, { context: any, page: any, lastActiveAt: number, pendingCheckout: any }>} */
    this.sessions = new Map();

    // Limpieza periódica de sesiones inactivas
    this._cleanupTimer = setInterval(() => this.cleanupIdleSessions(), 5 * 60 * 1000);
    this._cleanupTimer.unref?.();
  }

  async ensureBrowser() {
    if (!this.browser || !this.browser.isConnected()) {
      this.browser = await chromium.launch({ headless: this.headless });
    }
    return this.browser;
  }

  async getSession(userId) {
    const key = String(userId);
    const existing = this.sessions.get(key);
    if (existing && !existing.page.isClosed()) {
      existing.lastActiveAt = Date.now();
      return existing;
    }

    const browser = await this.ensureBrowser();
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto(this.storeUrl, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForFunction(
      () => Boolean(window.__webmcpRegistry && typeof window.__webmcpRegistry.listTools === "function"),
      { timeout: 15000 }
    );

    const session = {
      context,
      page,
      lastActiveAt: Date.now(),
      pendingCheckout: null
    };
    this.sessions.set(key, session);
    return session;
  }

  /**
   * Descubre dinámicamente los contratos WebMCP expuestos por la página web
   */
  async discoverTools(userId) {
    const { page } = await this.getSession(userId);
    return page.evaluate(() => window.__webmcpRegistry.listTools());
  }

  /**
   * Ejecuta una herramienta WebMCP dentro de la pestaña real de ese usuario
   */
  async executeTool(userId, toolName, args = {}) {
    const { page } = await this.getSession(userId);
    return page.evaluate(
      async ([name, inputArgs]) => {
        return await window.__webmcpRegistry.invokeTool(name, inputArgs);
      },
      [toolName, args]
    );
  }

  /**
   * Obtiene el resumen actual del carrito del usuario en la página
   */
  async getCartSummary(userId) {
    const res = await this.executeTool(userId, "manage_cart", { action: "view" });
    return res?.cart || { totalUniqueItems: 0, totalUnits: 0, totalUSD: 0, items: [] };
  }

  /**
   * Ejecuta checkout_order una vez que el usuario humano aprobó con el botón inline en Telegram/WhatsApp
   */
  async executeApprovedCheckout(userId, checkoutArgs) {
    const { page } = await this.getSession(userId);
    return page.evaluate(async (args) => {
      window.__webmcpAutoApproveCheckout = () => true;
      try {
        return await window.__webmcpRegistry.invokeTool("checkout_order", args);
      } finally {
        delete window.__webmcpAutoApproveCheckout;
      }
    }, checkoutArgs);
  }

  async resetUserSession(userId) {
    const key = String(userId);
    const existing = this.sessions.get(key);
    if (existing) {
      await existing.context.close().catch(() => {});
      this.sessions.delete(key);
    }
  }

  async cleanupIdleSessions() {
    const now = Date.now();
    for (const [key, session] of this.sessions.entries()) {
      if (now - session.lastActiveAt > SESSION_TTL_MS) {
        await session.context.close().catch(() => {});
        this.sessions.delete(key);
      }
    }
  }

  async closeAll() {
    clearInterval(this._cleanupTimer);
    for (const session of this.sessions.values()) {
      await session.context.close().catch(() => {});
    }
    this.sessions.clear();
    if (this.browser) {
      await this.browser.close().catch(() => {});
      this.browser = null;
    }
  }
}
