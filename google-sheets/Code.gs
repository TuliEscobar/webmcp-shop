/**
 * FrescoMarket — Backend Serverless en Google Sheets (Google Apps Script)
 *
 * INSTRUCCIONES RÁPIDAS (2 MINUTOS):
 * 1. Crea un nuevo Google Sheet en blanco (https://sheets.new).
 * 2. Ve a Extensiones -> Apps Script, borra todo y pega este archivo completo.
 * 3. Arriba, elige la función `inicializarSupermercado` y pulsa "Ejecutar" (acepta los permisos).
 *    -> ¡Eso creará automáticamente las pestañas `Productos` (con los 28 ingredientes) y `Pedidos`!
 * 4. Haz clic arriba a la derecha en "Implementar" -> "Nueva implementación":
 *    - Tipo: "Aplicación web"
 *    - Ejecutar como: "Yo"
 *    - Quién tiene acceso: "Cualquier persona" (necesario para que GitHub Pages consulte el catálogo sin login)
 * 5. Copia la URL de la aplicación web (termina en `/exec`) y pégala en tu tienda (botón "⚙️ Google Sheets" o en `config.js`).
 */

const SHEET_PRODUCTS = "Productos";
const SHEET_ORDERS = "Pedidos";

/**
 * GET: Devuelve el catálogo vivo desde la pestaña `Productos`
 */
function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(SHEET_PRODUCTS);
    if (!sheet) {
      inicializarSupermercado();
      sheet = ss.getSheetByName(SHEET_PRODUCTS);
    }

    const rows = sheet.getDataRange().getValues();
    const headers = rows[0].map((h) => String(h).trim());
    const products = [];

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row[0]) continue;
      const obj = {};
      headers.forEach((key, idx) => {
        obj[key] = row[idx];
      });
      obj.price = Number(obj.price) || 0;
      obj.stock = Number(obj.stock) || 0;
      products.push(obj);
    }

    return jsonOutput({
      success: true,
      updatedAt: new Date().toISOString(),
      products: products
    });
  } catch (err) {
    return jsonOutput({ success: false, error: String(err) });
  }
}

/**
 * POST: Descuenta stock, guarda la orden en `Pedidos` y envía recibo real por correo
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    const body = JSON.parse(raw);

    if (body.action !== "checkout") {
      return jsonOutput({ success: false, error: "Acción desconocida." });
    }

    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      return jsonOutput({ success: false, error: "La orden no contiene productos." });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const prodSheet = ss.getSheetByName(SHEET_PRODUCTS);
    let orderSheet = ss.getSheetByName(SHEET_ORDERS);
    if (!orderSheet) {
      orderSheet = ss.insertSheet(SHEET_ORDERS);
      orderSheet.appendRow([
        "order_id",
        "fecha_iso",
        "cliente",
        "email",
        "receta_o_nota",
        "origen",
        "total_usd",
        "resumen_items"
      ]);
    }

    // Mapear filas de productos para validar y descontar stock
    const prodData = prodSheet.getDataRange().getValues();
    const headers = prodData[0];
    const skuCol = headers.indexOf("sku");
    const stockCol = headers.indexOf("stock");
    const nameCol = headers.indexOf("name");

    const rowMap = {};
    for (let r = 1; r < prodData.length; r++) {
      const sku = String(prodData[r][skuCol] || "").trim().toUpperCase();
      if (sku) rowMap[sku] = r;
    }

    // Verificar stock disponible
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const sku = String(item.sku || "").trim().toUpperCase();
      const qty = Math.max(1, Number(item.quantity) || 1);
      const rIdx = rowMap[sku];
      if (rIdx === undefined) {
        return jsonOutput({ success: false, error: "SKU no encontrado en Google Sheets: " + sku });
      }
      const currentStock = Number(prodData[rIdx][stockCol]) || 0;
      if (currentStock < qty) {
        return jsonOutput({
          success: false,
          error:
            "Stock insuficiente para " +
            prodData[rIdx][nameCol] +
            " (disponible: " +
            currentStock +
            ", solicitado: " +
            qty +
            ")"
        });
      }
    }

    // Descontar stock en la hoja `Productos`
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const sku = String(item.sku || "").trim().toUpperCase();
      const qty = Math.max(1, Number(item.quantity) || 1);
      const rIdx = rowMap[sku];
      const newStock = Math.max(0, (Number(prodData[rIdx][stockCol]) || 0) - qty);
      prodData[rIdx][stockCol] = newStock;
      prodSheet.getRange(rIdx + 1, stockCol + 1).setValue(newStock);
    }

    const orderId = body.orderId || "FM-" + new Date().getTime();
    const customerName = body.customerName || "Cliente FrescoMarket";
    const customerEmail = String(body.customerEmail || "").trim();
    const recipeOrNotes = String(body.recipeOrNotes || "").trim();
    const totalUSD = Number(body.totalUSD) || 0;

    const itemsSummaryText = items
      .map((it) => it.quantity + "x " + it.name + " (" + it.sku + ") = $" + Number(it.lineTotalUSD).toFixed(2))
      .join(" | ");

    // Registrar fila en `Pedidos`
    orderSheet.appendRow([
      orderId,
      new Date().toISOString(),
      customerName,
      customerEmail,
      recipeOrNotes,
      body.source || "webmcp_agent",
      totalUSD,
      itemsSummaryText
    ]);

    // Enviar correo con el detalle de compra
    let emailSent = false;
    if (customerEmail) {
      sendOrderReceiptEmail({
        orderId: orderId,
        customerName: customerName,
        customerEmail: customerEmail,
        recipeOrNotes: recipeOrNotes,
        totalUSD: totalUSD,
        items: items
      });
      emailSent = true;
    }

    return jsonOutput({
      success: true,
      orderId: orderId,
      emailSent: emailSent
    });
  } catch (err) {
    return jsonOutput({ success: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Envía correo HTML con el detalle de la compra
 */
function sendOrderReceiptEmail(order) {
  const rowsHtml = order.items
    .map(
      (it) =>
        `<tr>
          <td style="padding:8px;border-bottom:1px solid #e5ebe7;">${it.quantity}x <strong>${it.name}</strong><br/><small style="color:#666;">${it.sku} · ${it.unit || ""}</small></td>
          <td style="padding:8px;border-bottom:1px solid #e5ebe7;text-align:right;">$${Number(it.lineTotalUSD).toFixed(2)}</td>
        </tr>`
    )
    .join("");

  const recipeBanner = order.recipeOrNotes
    ? `<p style="background:#eef7f1;padding:10px 12px;border-radius:8px;color:#145a38;"><strong>🍽️ Receta / Nota:</strong> ${order.recipeOrNotes}</p>`
    : "";

  const htmlBody = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #dce5df;border-radius:12px;overflow:hidden;">
      <div style="background:#157347;color:#ffffff;padding:18px 22px;">
        <h2 style="margin:0;">🛒 FrescoMarket · Confirmación de Compra</h2>
        <p style="margin:4px 0 0;font-size:13px;opacity:0.9;">Orden #${order.orderId} · Procesada vía WebMCP</p>
      </div>
      <div style="padding:20px 22px;color:#1d2922;">
        <p>Hola <strong>${order.customerName}</strong>, ¡gracias por tu compra! Aquí tienes el detalle de tus ingredientes:</p>
        ${recipeBanner}
        <table style="width:100%;border-collapse:collapse;margin:14px 0;">
          <thead>
            <tr style="background:#f5f8f6;">
              <th style="padding:8px;text-align:left;">Producto</th>
              <th style="padding:8px;text-align:right;">Subtotal</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <p style="text-align:right;font-size:18px;font-weight:bold;margin-top:12px;">
          Total pagado: $${Number(order.totalUSD).toFixed(2)} USD
        </p>
      </div>
    </div>
  `;

  MailApp.sendEmail({
    to: order.customerEmail,
    subject: "✅ Detalle de tu compra en FrescoMarket (" + order.orderId + ")",
    htmlBody: htmlBody
  });
}

function jsonOutput(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

/**
 * Ejecuta esta función UNA VEZ desde el editor de Apps Script para poblar el supermercado automáticamente
 */
function inicializarSupermercado() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let prodSheet = ss.getSheetByName(SHEET_PRODUCTS);
  if (!prodSheet) {
    prodSheet = ss.insertSheet(SHEET_PRODUCTS);
  } else {
    prodSheet.clear();
  }

  const seed = [
    ["sku", "name", "category", "categoryLabel", "unit", "price", "stock", "emoji", "description", "tags"],
    ["LAC-001", "Queso Mascarpone Italiano", "lacteos_huevos", "Lácteos y Huevos", "Pote 250g", 5.90, 18, "🧀", "Queso cremoso tradicional italiano ideal para tiramisú y postres gourmet.", "tiramisu postres queso crema italiano mascarpone"],
    ["LAC-002", "Queso Crema Clásico", "lacteos_huevos", "Lácteos y Huevos", "Barra 225g", 3.40, 25, "🧈", "Queso crema suave para cheesecake, frostings y salsas.", "cheesecake postres frosting queso crema"],
    ["LAC-003", "Huevos Camperos Frescos (Docena)", "lacteos_huevos", "Lácteos y Huevos", "12 unidades", 4.20, 30, "🥚", "Huevos grandes grado A de gallinas libres, esenciales para repostería y pastas.", "huevos tiramisu brownies cheesecake pancakes carbonara desayuno"],
    ["LAC-004", "Mantequilla sin Sal", "lacteos_huevos", "Lácteos y Huevos", "Barra 200g", 3.10, 22, "🧈", "Mantequilla pura de crema de leche sin sal añadida para repostería y cocina.", "mantequilla brownies cheesecake pancakes galletas reposteria"],
    ["LAC-005", "Crema de Leche para Batir (Nata 35%)", "lacteos_huevos", "Lácteos y Huevos", "Envase 500ml", 4.50, 20, "🥛", "Crema de leche entera especial para montar chantilly, ganaches y cheesecake.", "crema nata batir chantilly cheesecake tiramisu salsas"],
    ["LAC-006", "Leche Entera Fresca", "lacteos_huevos", "Lácteos y Huevos", "Botella 1L", 1.85, 40, "🥛", "Leche entera pasteurizada ideal para pancakes, bechamel y arroz con leche.", "leche pancakes arroz con leche lasana desayuno"],
    ["LAC-007", "Queso Parmesano Reggiano", "lacteos_huevos", "Lácteos y Huevos", "Cuña 200g", 6.80, 15, "🧀", "Queso curado italiano de sabor intenso para carbonara, lasaña y pastas.", "parmesano pecorino queso carbonara pasta lasana italiano"],
    ["LAC-008", "Queso Mozzarella Rallado", "lacteos_huevos", "Lácteos y Huevos", "Bolsa 250g", 3.95, 24, "🧀", "Mozzarella especial para gratinar lasañas, pizzas y quesadillas.", "mozzarella queso gratinar lasana pizza tacos"],
    ["REP-001", "Bizcochos Savoiardi (Soletillas)", "reposteria", "Repostería", "Paquete 200g", 3.60, 16, "🥖", "Bizcochos esponjosos italianos tipo vainilla/soletilla para armar tiramisú.", "savoiardi vainillas soletillas bizcochos tiramisu postres"],
    ["REP-002", "Cacao Puro en Polvo sin Azúcar", "reposteria", "Repostería", "Lata 200g", 4.75, 19, "🍫", "Cacao alcalinizado 100% puro para espolvorear tiramisú y hornear brownies.", "cacao chocolate polvo tiramisu brownies reposteria"],
    ["REP-003", "Chocolate Negro 70% Repostería", "reposteria", "Repostería", "Tableta 200g", 4.90, 25, "🍫", "Chocolate amargo de cobertura fácil de fundir para brownies, volcán y ganache.", "chocolate negro cobertura brownies volcan postres"],
    ["REP-004", "Harina de Trigo Todo Uso", "reposteria", "Repostería", "Paquete 1kg", 1.70, 35, "🌾", "Harina de trigo refinada sin polvo de hornear para pasteles, brownies y masas.", "harina trigo brownies pancakes pasteles bechamel"],
    ["REP-005", "Azúcar Blanca Refinada", "reposteria", "Repostería", "Paquete 1kg", 1.60, 40, "🧂", "Azúcar blanca de grano fino para merengues, cremas y postres.", "azucar tiramisu brownies cheesecake pancakes arroz con leche"],
    ["REP-006", "Extracto Natural de Vainilla", "reposteria", "Repostería", "Frasco 60ml", 5.20, 14, "🌼", "Esencia pura de vainilla en vaina para realzar postres, cremas y batidos.", "vainilla esencia extracto brownies cheesecake pancakes arroz con leche"],
    ["REP-007", "Galletas María / Digestive Triturables", "reposteria", "Repostería", "Tubo 250g", 2.10, 28, "🍪", "Galletas crujientes ideales para base de cheesecake y tartas frías.", "galletas maria digestive base cheesecake tarta postres"],
    ["REP-008", "Polvo de Hornear y Canela Molida (Pack)", "reposteria", "Repostería", "Dúo 100g", 2.80, 20, "✨", "Impulsor químico para esponjar pancakes/bizcochos más canela aromática.", "polvo hornear levadura canela pancakes arroz con leche bizcocho"],
    ["REP-009", "Nueces Peladas en Mitades", "reposteria", "Repostería", "Bolsa 150g", 4.40, 17, "🥜", "Nueces crujientes seleccionadas para brownies, ensaladas y repostería.", "nueces frutos secos brownies postres"],
    ["CAF-001", "Café Molido Espresso Intenso", "bebidas_cafe", "Bebidas y Café", "Paquete 250g", 5.60, 22, "☕", "Tueste oscuro 100% arábica ideal para preparar espresso y bañar tiramisú.", "cafe espresso molido tiramisu desayuno"],
    ["FRU-001", "Frutos Rojos Frescos (Fresas y Arándanos)", "frutas_verduras", "Frutas y Verduras", "Bandeja 300g", 4.80, 16, "🍓", "Mezcla fresca de fresas y arándanos para coulis de cheesecake y pancakes.", "fresas frutillas arandanos frutos rojos cheesecake pancakes postres"],
    ["FRU-002", "Aguacate Hass Maduro (Pack x3)", "frutas_verduras", "Frutas y Verduras", "Bolsa 3 unidades", 4.30, 20, "🥑", "Aguacates cremosos listos para guacamole, tacos y tostadas.", "aguacate palta guacamole tacos mexicano"],
    ["FRU-003", "Tomates, Cebolla Blanca, Cilantro y Limas (Kit Fresco)", "frutas_verduras", "Frutas y Verduras", "Bandeja 650g", 3.75, 24, "🍅", "Vegetales frescos esenciales para pico de gallo, guacamole y sofritos.", "tomate cebolla cilantro lima limon guacamole tacos sofrito lasana"],
    ["PAS-001", "Spaghetti de Sémola Italiana Bronce", "despensa_pastas", "Despensa y Pastas", "Paquete 500g", 2.40, 35, "🍝", "Pasta larga al bronce de cocción perfecta al dente para carbonara o boloñesa.", "spaghetti espagueti pasta fideos carbonara italiano"],
    ["PAS-002", "Láminas de Lasaña Precocidas", "despensa_pastas", "Despensa y Pastas", "Caja 250g", 2.95, 18, "🍝", "Placas de pasta listas para hornear lasaña sin hervir previamente.", "lasana placas pasta italiano horno"],
    ["PAS-003", "Salsa Passata de Tomate Italiano", "despensa_pastas", "Despensa y Pastas", "Botella 680g", 3.20, 26, "🥫", "Puré rústico de tomates madurados al sol para salsa boloñesa y lasaña.", "tomate salsa passata lasana bolonesa pasta"],
    ["PAS-004", "Tortillas de Maíz Artesanales (12 uds)", "despensa_pastas", "Despensa y Pastas", "Paquete 300g", 2.60, 25, "🌮", "Tortillas suaves de maíz nixtamalizado ideales para tacos y quesadillas.", "tortillas maiz tacos quesadillas mexicano"],
    ["PAS-005", "Arroz Blanco Grano Corto Especial", "despensa_pastas", "Despensa y Pastas", "Paquete 1kg", 2.20, 30, "🍚", "Arroz cremoso ideal para arroz con leche, guarniciones y risottos caseros.", "arroz arroz con leche postres despensa"],
    ["CAR-001", "Panceta / Guanciale Curado en Dados", "carnes_charcuteria", "Carnes y Charcutería", "Bandeja 200g", 5.40, 14, "🥓", "Panceta curada italiana cortada en bastones lista para dorar en pasta carbonara.", "panceta guanciale tocino bacon carbonara pasta"],
    ["CAR-002", "Carne Molida de Res Premium", "carnes_charcuteria", "Carnes y Charcutería", "Bandeja 500g", 6.50, 18, "🥩", "Carne vacuna magra recién molida ideal para lasaña boloñesa y tacos.", "carne molida picada res vacuno lasana bolonesa tacos"]
  ];

  prodSheet.getRange(1, 1, seed.length, seed[0].length).setValues(seed);
  prodSheet.getRange(1, 1, 1, seed[0].length).setFontWeight("bold").setBackground("#dff3e8");

  let orderSheet = ss.getSheetByName(SHEET_ORDERS);
  if (!orderSheet) {
    orderSheet = ss.insertSheet(SHEET_ORDERS);
    orderSheet.appendRow([
      "order_id",
      "fecha_iso",
      "cliente",
      "email",
      "receta_o_nota",
      "origen",
      "total_usd",
      "resumen_items"
    ]);
    orderSheet.getRange(1, 1, 1, 8).setFontWeight("bold").setBackground("#dff3e8");
  }
}
