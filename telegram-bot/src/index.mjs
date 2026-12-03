import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebMCPBrowserBridge } from "./core/webmcp-browser-bridge.mjs";
import { AgentOrchestrator } from "./core/agent-orchestrator.mjs";
import { createTelegramAdapter } from "./channels/telegram-adapter.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN?.trim();
const GEMINI_API_KEY = process.env.GEMINI_API_KEY?.trim();
const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
const STORE_URL =
  process.env.STORE_URL?.trim() || "https://tuliescobar.github.io/webmcp-shop/";

if (!TELEGRAM_BOT_TOKEN || !GEMINI_API_KEY) {
  console.error(
    [
      "❌ Faltan credenciales en `telegram-bot/.env`.",
      !TELEGRAM_BOT_TOKEN ? "  - Falta TELEGRAM_BOT_TOKEN (créalo en @BotFather en Telegram)" : null,
      !GEMINI_API_KEY ? "  - Falta GEMINI_API_KEY (obtenla en https://aistudio.google.com/apikey)" : null
    ]
      .filter(Boolean)
      .join("\n")
  );
  process.exit(1);
}

const browserBridge = new WebMCPBrowserBridge({
  storeUrl: STORE_URL,
  headless: process.env.HEADLESS !== "false"
});

const orchestrator = new AgentOrchestrator({
  apiKey: GEMINI_API_KEY,
  preferredModel: GEMINI_MODEL,
  browserBridge
});

const bot = createTelegramAdapter({
  botToken: TELEGRAM_BOT_TOKEN,
  orchestrator,
  browserBridge
});

process.once("SIGINT", async () => {
  console.log("\n🛑 Cerrando bot y navegador Playwright...");
  bot.stop();
  await browserBridge.closeAll();
  process.exit(0);
});

process.once("SIGTERM", async () => {
  bot.stop();
  await browserBridge.closeAll();
  process.exit(0);
});

console.log(`🌐 Conectando puente Playwright WebMCP hacia: ${STORE_URL}`);
await browserBridge.ensureBrowser();

bot.start({
  onStart: (botInfo) => {
    console.log(`🤖 Bot de Telegram activo como @${botInfo.username}`);
    console.log("✅ Escríbele por texto o mándale un audio en Telegram para comprar vía WebMCP.");
  }
});
