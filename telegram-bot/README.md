# 🤖 FrescoMarket Telegram Bot (WebMCP Bridge)

Bot conversacional (texto + notas de voz) que conecta **Telegram (v1)** —y deja preparada la arquitectura desacoplada para **WhatsApp Cloud API (v2)**— directamente con los contratos **WebMCP** publicados en `https://tuliescobar.github.io/webmcp-shop/`.

## Cómo arrancarlo en 1 minuto

1. Crea un bot en Telegram hablando con `@BotFather` (`/newbot`) y copia tu `TELEGRAM_BOT_TOKEN`.
2. Configura tus variables en `telegram-bot/.env` (este archivo está en `.gitignore` y **nunca** se sube a GitHub):
   ```bash
   cp .env.example .env
   ```
   Completa `TELEGRAM_BOT_TOKEN` y `GEMINI_API_KEY`.
3. Arranca el bot:
   ```bash
   npm start
   ```
4. Abre tu bot en Telegram y envíale un texto o una **nota de voz**:
   > *"Quiero hacer brownies con nueces, busca los ingredientes en la tienda, agrégalos al carrito y compra todo a nombre de Tuli enviando el recibo a tuliescobarr@gmail.com"*
5. Pulsa **`✅ Confirmar`** en los botones que aparecerán en Telegram para autorizar el *Human-in-the-Loop*, descontar stock en Google Sheets y recibir el correo.
