# 🛒 FrescoMarket (`webmcp-shop`)

PoC de supermercado online diseñado bajo el estándar **WebMCP (Agent Experience / AX)** para que agentes de IA como **Gemini en Chrome** —y en la siguiente fase un bot de **Telegram / WhatsApp**— puedan pasar de una **receta de comida o postre** a comprar todos los ingredientes directamente en la página y enviar el recibo por correo electrónico.

---

## 🛠️ Herramientas WebMCP Expuestas

| Tool | Tipo | Descripción |
| :--- | :--- | :--- |
| `search_products` | Declarativa HTML (`<form toolname>`) | Filtra ingredientes por palabra clave, plato/receta, categoría y precio máximo (`e.respondWith`). |
| `get_store_catalog` | Imperativa (`modelContext.registerTool`) | Consulta el catálogo completo y stock real desde Google Sheets. |
| `add_items_to_cart` | Imperativa (`modelContext.registerTool`) | Agrega múltiples ingredientes en lote por `sku` (ideal para cargar una receta entera de una vez). |
| `manage_cart` | Imperativa (`modelContext.registerTool`) | Permite ver el carrito, ajustar cantidades, quitar ingredientes que el usuario ya tiene en casa o vaciarlo. |
| `checkout_order` | Imperativa (`modelContext.registerTool`) | Solicita autorización **Human-in-the-Loop**, descuenta stock en Google Sheets, registra la orden y envía el correo con el detalle de compra. |

---

## 📊 Conectar Google Sheets + Correo Real (2 minutos, sin servidores ni claves expuestas)

1. Crea una hoja nueva entrando a `https://sheets.new`.
2. En el menú superior, abre **Extensiones → Apps Script**.
3. Reemplaza el código por el contenido íntegro de [`google-sheets/Code.gs`](./google-sheets/Code.gs) y guarda (`Ctrl + S`).
4. En el selector de funciones superior elige **`inicializarSupermercado`** y pulsa **Ejecutar** (acepta los permisos de Sheets y envío de correo de tu cuenta).
   * Esto creará automáticamente las pestañas **`Productos`** (con los 28 ingredientes de supermercado) y **`Pedidos`**.
5. Haz clic arriba a la derecha en **Implementar → Nueva implementación**:
   * **Selecciona el tipo:** `Aplicación web`
   * **Ejecutar como:** `Yo`
   * **Quién tiene acceso:** `Cualquier persona`
6. Copia la **URL de la aplicación web** (termina en `/exec`) y conéctala de cualquiera de estas dos maneras:
   * **Al instante desde el navegador:** Pulsa el botón **`⚙️ Google Sheets`** en la barra superior de la tienda y pega la URL.
   * **Permanente en el repositorio:** Pégala en [`config.js`](./config.js) dentro de `APPS_SCRIPT_URL` y haz `git push`.

---

## 🧪 Cómo probar WebMCP con Gemini en Chrome

1. En Google Chrome (versión moderna / Canary / Dev), abre `chrome://flags/#enable-webmcp-testing`, actívalo (`Enabled`) y reinicia Chrome.
2. Abre la URL pública de GitHub Pages de este repositorio.
3. Abre el panel lateral de **Gemini en Chrome** (o la extensión oficial **WebMCP Tool Inspector** de `GoogleChromeLabs/webmcp-tools`) y prueba prompts como:
   * *"Dame una receta de tiramisú italiano casero, revisa qué ingredientes venden en esta tienda y agrégalos todos al carrito."*
   * *"Ya tengo azúcar y huevos en casa, quítalos del carrito y dime en cuánto queda."*
   * *"Finaliza la compra a nombre de Tuli y envía el recibo a `tu-correo@gmail.com`."*
4. Pulsa el botón **`🤖 Monitor WebMCP`** en la esquina superior derecha de la tienda para ver en vivo cada llamada y respuesta JSON del agente.
