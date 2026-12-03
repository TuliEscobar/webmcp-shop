/**
 * Adaptador de Canal v1: Telegram (grammY).
 *
 * Nota para v2 (WhatsApp Cloud API):
 * Toda la lógica de negocio vive en `AgentOrchestrator` y `WebMCPBrowserBridge`.
 * Los títulos de los botones tienen <= 20 caracteres ("✅ Confirmar", "❌ Cancelar")
 * para ser 100% compatibles con los botones interactivos de WhatsApp en la v2.
 */
import { Bot, InlineKeyboard } from "grammy";

export function createTelegramAdapter({ botToken, orchestrator, browserBridge }) {
  const bot = new Bot(botToken);

  bot.command("start", async (ctx) => {
    await ctx.reply(
      [
        "🛒 *¡Bienvenido a FrescoMarket (WebMCP Bot)!*",
        "",
        "Pídeme cualquier receta o lista de supermercado (por texto o *nota de voz* 🎙️) y armaré tu carrito directamente sobre nuestra tienda web usando contratos *WebMCP*.",
        "",
        "*Ejemplos que puedes probar:*",
        "• _«Quiero hacer un tiramisú casero, busca los ingredientes y agrégalos al carrito»_",
        "• _«Ya tengo azúcar en casa, sácala del carrito»_",
        "• _«Compra todo a nombre de Tuli y mándame el recibo a mi@correo.com»_",
        "",
        "*Comandos rápidos:*",
        "/carrito — Ver tu carrito actual en la web",
        "/reset — Reiniciar sesión y carrito"
      ].join("\n"),
      { parse_mode: "Markdown" }
    );
  });

  bot.command("reset", async (ctx) => {
    await orchestrator.resetConversation(ctx.chat.id);
    await ctx.reply("🔄 Sesión y carrito reiniciados. ¡Listo para una nueva compra!");
  });

  bot.command("carrito", async (ctx) => {
    await ctx.replyWithChatAction("typing");
    const cart = await browserBridge.getCartSummary(ctx.chat.id);
    if (!cart.items || cart.items.length === 0) {
      await ctx.reply("🧺 Tu carrito está vacío en este momento.");
      return;
    }
    const lines = cart.items
      .map((i) => `• ${i.quantity}x ${i.name} (${i.sku}) — $${Number(i.lineTotalUSD).toFixed(2)}`)
      .join("\n");
    await ctx.reply(
      `🧺 *Tu Carrito Actual:*\n${lines}\n\n💰 *Subtotal:* $${Number(cart.totalUSD).toFixed(2)} USD`,
      { parse_mode: "Markdown" }
    );
  });

  // Botones inline Human-in-the-Loop (<= 20 chars para paridad con WhatsApp v2)
  bot.callbackQuery("confirm_checkout", async (ctx) => {
    await ctx.answerCallbackQuery({ text: "Procesando compra en FrescoMarket..." });
    await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {});
    await ctx.replyWithChatAction("typing");

    const outcome = await orchestrator.resolvePendingCheckout(ctx.chat.id, true);
    await ctx.reply(outcome.message, { parse_mode: "Markdown" }).catch(() => ctx.reply(outcome.message));
  });

  bot.callbackQuery("cancel_checkout", async (ctx) => {
    await ctx.answerCallbackQuery({ text: "Compra cancelada" });
    await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {});

    const outcome = await orchestrator.resolvePendingCheckout(ctx.chat.id, false);
    await ctx.reply(outcome.message);
  });

  // Mensajes de texto
  bot.on("message:text", async (ctx) => {
    if (ctx.message.text.startsWith("/")) return;
    await ctx.replyWithChatAction("typing");

    try {
      const { replyText, pendingApproval } = await orchestrator.handleUserTurn({
        userId: ctx.chat.id,
        text: ctx.message.text
      });

      if (pendingApproval) {
        const keyboard = new InlineKeyboard()
          .text("✅ Confirmar", "confirm_checkout")
          .text("❌ Cancelar", "cancel_checkout");

        await ctx
          .reply(replyText, { parse_mode: "Markdown", reply_markup: keyboard })
          .catch(() => ctx.reply(replyText, { reply_markup: keyboard }));
      } else {
        await ctx.reply(replyText, { parse_mode: "Markdown" }).catch(() => ctx.reply(replyText));
      }
    } catch (err) {
      console.error("[Telegram Text Error]:", err);
      await ctx.reply(`⚠️ Ocurrió un error procesando tu solicitud: ${err.message}`);
    }
  });

  // Notas de voz (Multimodal con Gemini)
  bot.on("message:voice", async (ctx) => {
    await ctx.replyWithChatAction("typing");

    try {
      const file = await ctx.getFile();
      const fileUrl = `https://api.telegram.org/file/bot${botToken}/${file.file_path}`;
      const audioResp = await fetch(fileUrl);
      if (!audioResp.ok) {
        throw new Error(`No se pudo descargar el audio de Telegram (${audioResp.status})`);
      }
      const arrayBuf = await audioResp.arrayBuffer();
      const audioBase64 = Buffer.from(arrayBuf).toString("base64");

      const { replyText, pendingApproval } = await orchestrator.handleUserTurn({
        userId: ctx.chat.id,
        audioBase64,
        audioMimeType: ctx.message.voice.mime_type || "audio/ogg"
      });

      if (pendingApproval) {
        const keyboard = new InlineKeyboard()
          .text("✅ Confirmar", "confirm_checkout")
          .text("❌ Cancelar", "cancel_checkout");

        await ctx
          .reply(replyText, { parse_mode: "Markdown", reply_markup: keyboard })
          .catch(() => ctx.reply(replyText, { reply_markup: keyboard }));
      } else {
        await ctx.reply(replyText, { parse_mode: "Markdown" }).catch(() => ctx.reply(replyText));
      }
    } catch (err) {
      console.error("[Telegram Voice Error]:", err);
      await ctx.reply(`⚠️ No pude procesar la nota de voz: ${err.message}`);
    }
  });

  return bot;
}
