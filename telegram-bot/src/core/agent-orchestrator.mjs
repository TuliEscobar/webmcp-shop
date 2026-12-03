/**
 * Orquestador Agéntico Agnóstico del Canal (sirve igual para Telegram v1 y WhatsApp v2).
 *
 * Conecta Gemini API (texto + audio multimodal) con las herramientas WebMCP reales
 * descubiertas en la tienda mediante Playwright, e intercepta `checkout_order` para
 * solicitar confirmación Human-in-the-Loop con botones nativos en el chat.
 */
import { GoogleGenAI } from "@google/genai";

const FALLBACK_MODELS = ["gemini-2.5-flash", "gemini-3.6-flash", "gemini-2.0-flash"];

export class AgentOrchestrator {
  constructor({ apiKey, preferredModel = "gemini-2.5-flash", browserBridge }) {
    this.ai = new GoogleGenAI({ apiKey });
    this.preferredModel = preferredModel;
    this.bridge = browserBridge;
    /** @type {Map<string, Array<any>>} */
    this.histories = new Map();
  }

  getHistory(userId) {
    const key = String(userId);
    if (!this.histories.has(key)) {
      this.histories.set(key, []);
    }
    return this.histories.get(key);
  }

  async resetConversation(userId) {
    this.histories.delete(String(userId));
    await this.bridge.resetUserSession(userId);
  }

  async generateWithModelFallback(requestConfig) {
    const candidates = [
      this.preferredModel,
      ...FALLBACK_MODELS.filter((m) => m !== this.preferredModel)
    ];

    let lastErr;
    for (const modelName of candidates) {
      try {
        const res = await this.ai.models.generateContent({
          ...requestConfig,
          model: modelName
        });
        this.preferredModel = modelName;
        return res;
      } catch (err) {
        lastErr = err;
        const msg = String(err?.message || err);
        // Solo reintentar con otro alias si el modelo no existe (404 / NOT_FOUND)
        if (!msg.includes("404") && !msg.includes("NOT_FOUND") && !msg.includes("not found")) {
          throw err;
        }
      }
    }
    throw lastErr;
  }

  /**
   * Procesa un turno de texto o nota de voz del usuario.
   * Devuelve `{ replyText, pendingApproval? }`.
   */
  async handleUserTurn({ userId, text = "", audioBase64 = null, audioMimeType = "audio/ogg" }) {
    const session = await this.bridge.getSession(userId);
    const webmcpTools = await this.bridge.discoverTools(userId);

    const functionDeclarations = webmcpTools.map((t) => ({
      name: t.name,
      description: t.description || "",
      parametersJsonSchema:
        t.inputSchema && typeof t.inputSchema === "object"
          ? t.inputSchema
          : { type: "object", properties: {} }
    }));

    const history = this.getHistory(userId);
    const userParts = [];
    if (audioBase64) {
      userParts.push({
        inlineData: {
          mimeType: audioMimeType,
          data: audioBase64
        }
      });
      userParts.push({
        text:
          text ||
          "Escucha este mensaje de voz del cliente y ayúdalo con su compra o receta usando las herramientas WebMCP de FrescoMarket."
      });
    } else {
      userParts.push({ text });
    }

    history.push({ role: "user", parts: userParts });

    const systemInstruction = [
      "Eres el asistente oficial de compras de FrescoMarket conectado a la tienda web mediante WebMCP.",
      "Reglas clave:",
      "1. Cuando el usuario pida una receta, comida o productos, consulta primero los productos reales disponibles con `get_store_catalog` o `search_products`.",
      "2. Usa siempre códigos SKU reales del catálogo al llamar `add_items_to_cart` (jamás inventes SKUs).",
      "3. Si el usuario quiere finalizar la compra pero aún NO te dio su correo electrónico (`customerEmail`), pídeselo amablemente antes de llamar `checkout_order`.",
      "4. Cuando tengas el correo y el carrito listo para comprar, invoca `checkout_order`.",
      "5. Responde siempre en español claro, cálido y conciso (ideal para leer en Telegram o WhatsApp)."
    ].join("\n");

    for (let step = 0; step < 8; step++) {
      const response = await this.generateWithModelFallback({
        contents: history,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations }]
        }
      });

      const modelContent = response.candidates?.[0]?.content;
      if (!modelContent || !Array.isArray(modelContent.parts)) {
        return { replyText: "No pude generar una respuesta en este momento. Intenta de nuevo." };
      }

      // Preservar partes exactas del modelo (incluyendo firmas de pensamiento de Gemini)
      history.push(modelContent);

      const functionCalls = modelContent.parts
        .filter((p) => p.functionCall)
        .map((p) => p.functionCall);

      if (functionCalls.length === 0) {
        const replyText =
          modelContent.parts
            .map((p) => p.text || "")
            .join("")
            .trim() || "Listo.";
        return { replyText };
      }

      const responseParts = [];
      let interceptedCheckout = null;

      for (const call of functionCalls) {
        // Interceptar checkout_order para exigir confirmación Human-in-the-Loop en Telegram/WhatsApp
        if (call.name === "checkout_order") {
          const cart = await this.bridge.getCartSummary(userId);
          if (!cart.items || cart.items.length === 0) {
            responseParts.push({
              functionResponse: {
                name: call.name,
                response: {
                  success: false,
                  error: "El carrito está vacío. Agrega productos antes de ejecutar checkout_order."
                }
              }
            });
            continue;
          }

          const checkoutArgs = {
            customerName: call.args?.customerName || "Cliente Telegram",
            customerEmail: String(call.args?.customerEmail || "").trim(),
            recipeOrNotes: call.args?.recipeOrNotes || ""
          };

          session.pendingCheckout = {
            args: checkoutArgs,
            cart
          };
          interceptedCheckout = session.pendingCheckout;

          responseParts.push({
            functionResponse: {
              name: call.name,
              response: {
                status: "AWAITING_HUMAN_CONFIRMATION",
                message:
                  "Se enviaron botones de confirmación al usuario en su chat para autorizar el pago y el envío del correo."
              }
            }
          });
          continue;
        }

        try {
          const toolResult = await this.bridge.executeTool(userId, call.name, call.args || {});
          responseParts.push({
            functionResponse: {
              name: call.name,
              response:
                typeof toolResult === "object" && toolResult !== null
                  ? toolResult
                  : { result: toolResult }
            }
          });
        } catch (err) {
          responseParts.push({
            functionResponse: {
              name: call.name,
              response: { success: false, error: err.message || String(err) }
            }
          });
        }
      }

      history.push({ role: "user", parts: responseParts });

      // Si interceptamos checkout_order, cortamos el loop y mostramos los botones al humano en Telegram/WhatsApp
      if (interceptedCheckout) {
        const lines = interceptedCheckout.cart.items
          .map(
            (it) =>
              `• ${it.quantity}x ${it.name} (${it.sku}) — $${Number(it.lineTotalUSD).toFixed(2)}`
          )
          .join("\n");

        const summaryText = [
          "🛡️ *Confirmación de Compra (WebMCP)*",
          "",
          `👤 *Cliente:* ${interceptedCheckout.args.customerName}`,
          `📧 *Correo recibo:* ${interceptedCheckout.args.customerEmail}`,
          interceptedCheckout.args.recipeOrNotes
            ? `🍽️ *Nota/Receta:* ${interceptedCheckout.args.recipeOrNotes}`
            : null,
          "",
          "*Productos en el carrito:*",
          lines,
          "",
          `💰 *Total a confirmar:* $${Number(interceptedCheckout.cart.totalUSD).toFixed(2)} USD`,
          "",
          "¿Autorizas ejecutar la compra en la tienda y enviar el recibo a tu correo?"
        ]
          .filter((v) => v !== null)
          .join("\n");

        return {
          replyText: summaryText,
          pendingApproval: interceptedCheckout
        };
      }
    }

    return {
      replyText: "Se alcanzó el límite de pasos en esta consulta. Escribe 'ver carrito' para revisar tu pedido."
    };
  }

  /**
   * Confirma o rechaza la orden pendiente cuando el usuario pulsa los botones en el chat
   */
  async resolvePendingCheckout(userId, approved) {
    const session = await this.bridge.getSession(userId);
    const pending = session.pendingCheckout;
    if (!pending) {
      return {
        ok: false,
        message: "No tienes ninguna compra pendiente de confirmación en este momento."
      };
    }

    session.pendingCheckout = null;

    if (!approved) {
      return {
        ok: true,
        message: "❌ Compra cancelada. Tus ingredientes siguen guardados en el carrito por si quieres hacer algún cambio."
      };
    }

    const result = await this.bridge.executeApprovedCheckout(userId, pending.args);
    if (!result?.success) {
      return {
        ok: false,
        message: `⚠️ No se pudo completar la orden: ${result?.error || "Error desconocido"}`
      };
    }

    return {
      ok: true,
      message: [
        `✅ *¡Compra completada con éxito!*`,
        `🧾 *Orden:* \`${result.orderId}\``,
        `💰 *Total:* $${Number(result.totalUSD).toFixed(2)} USD`,
        `📧 *Recibo enviado a:* ${result.customerEmail}`,
        "",
        "El stock ya fue actualizado en Google Sheets a través de WebMCP."
      ].join("\n")
    };
  }
}
