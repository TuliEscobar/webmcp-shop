/**
 * FrescoMarket — Lógica de Tienda + Contratos WebMCP (Declarativos e Imperativos)
 * Compatible con:
 *  - navigator.modelContext (Estándar W3C WebMCP)
 *  - document.modelContext (Chrome 149+ experimental WebMCP)
 *  - window.__webmcpRegistry (Puente universal para Playwright / Bot de Telegram & Inspector)
 */

(function () {
  const STORAGE_CART_KEY = "frescomarket_cart_v1";
  const STORAGE_URL_KEY = "frescomarket_apps_script_url";

  // Estado principal
  const state = {
    products: [...(window.FALLBACK_PRODUCTS || [])],
    filteredProducts: [...(window.FALLBACK_PRODUCTS || [])],
    cart: loadSavedCart(),
    usingLiveSheets: false,
    lastSyncAt: null
  };

  // Registro local de herramientas WebMCP (útil para el monitor y puente Playwright/Telegram)
  const webmcpRegistry = {
    tools: new Map(),
    logs: [],
    listTools() {
      return Array.from(this.tools.values()).map(({ name, type, description, inputSchema }) => ({
        name,
        type,
        description,
        inputSchema
      }));
    },
    async invokeTool(name, args = {}) {
      const tool = this.tools.get(name);
      if (!tool) {
        throw new Error(`Herramienta WebMCP no encontrada: ${name}`);
      }
      return tool.handler(args);
    }
  };
  window.__webmcpRegistry = webmcpRegistry;

  // Referencias DOM
  const els = {
    productGrid: document.getElementById("productGrid"),
    catalogHeading: document.getElementById("catalogHeading"),
    sheetsStatusBadge: document.getElementById("sheetsStatusBadge"),
    cartCountBadge: document.getElementById("cartCountBadge"),
    toolCountBadge: document.getElementById("toolCountBadge"),
    cartDrawer: document.getElementById("cartDrawer"),
    drawerBackdrop: document.getElementById("drawerBackdrop"),
    cartItemsContainer: document.getElementById("cartItemsContainer"),
    cartTotalAmount: document.getElementById("cartTotalAmount"),
    searchForm: document.getElementById("searchProductsForm"),
    queryInput: document.getElementById("queryInput"),
    categorySelect: document.getElementById("categorySelect"),
    maxPriceInput: document.getElementById("maxPriceInput"),
    hilModal: document.getElementById("hilModal"),
    hilSummaryBox: document.getElementById("hilSummaryBox"),
    hilApproveBtn: document.getElementById("hilApproveBtn"),
    hilRejectBtn: document.getElementById("hilRejectBtn"),
    settingsModal: document.getElementById("settingsModal"),
    appsScriptUrlInput: document.getElementById("appsScriptUrlInput"),
    webmcpMonitor: document.getElementById("webmcpMonitor"),
    monitorLogs: document.getElementById("monitorLogs"),
    toast: document.getElementById("toast")
  };

  // ============================================================================
  // Utilidades
  // ============================================================================

  function normalizeText(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  }

  function formatMoney(amount) {
    return `$${Number(amount || 0).toFixed(2)}`;
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("show");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => els.toast.classList.remove("show"), 3200);
  }

  function getAppsScriptUrl() {
    const saved = localStorage.getItem(STORAGE_URL_KEY);
    if (saved && saved.trim()) return saved.trim();
    const configured = window.SHOP_CONFIG && window.SHOP_CONFIG.APPS_SCRIPT_URL;
    return configured ? configured.trim() : "";
  }

  function loadSavedCart() {
    try {
      const raw = localStorage.getItem(STORAGE_CART_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveCart() {
    localStorage.setItem(STORAGE_CART_KEY, JSON.stringify(state.cart));
  }

  function logWebMCP(title, detail, isWarn = false) {
    const time = new Date().toLocaleTimeString();
    webmcpRegistry.logs.unshift({ time, title, detail, isWarn });
    renderMonitorLogs();
  }

  function renderMonitorLogs() {
    const nativeContexts = [];
    if ("modelContext" in navigator) nativeContexts.push("navigator.modelContext");
    if ("modelContext" in document) nativeContexts.push("document.modelContext");
    const runtimeLabel = nativeContexts.length
      ? `🟢 Runtime nativo detectado: ${nativeContexts.join(" + ")}`
      : `🟡 Runtime navegador estándar (activo puente __webmcpRegistry + HTML declarativo)`;

    const headerInfo = `<div class="log-entry">${runtimeLabel}<br/>Tools activas (${webmcpRegistry.tools.size}): ${Array.from(
      webmcpRegistry.tools.keys()
    ).join(", ")}</div>`;

    const entries = webmcpRegistry.logs
      .slice(0, 20)
      .map(
        (item) =>
          `<div class="log-entry ${item.isWarn ? "warn" : ""}"><strong>[${item.time}] ${escapeHtml(
            item.title
          )}</strong><br/>${escapeHtml(
            typeof item.detail === "string" ? item.detail : JSON.stringify(item.detail)
          )}</div>`
      )
      .join("");

    els.monitorLogs.innerHTML = headerInfo + entries;
    els.toolCountBadge.textContent = String(webmcpRegistry.tools.size);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ============================================================================
  // Conexión con Google Sheets (Apps Script Web App)
  // ============================================================================

  async function syncCatalogFromSheets(silent = false) {
    const url = getAppsScriptUrl();
    if (!url) {
      state.products = [...window.FALLBACK_PRODUCTS];
      state.usingLiveSheets = false;
      updateSheetsBadge();
      applyCurrentSearchFilters();
      return { source: "demo_fallback", totalProducts: state.products.length };
    }

    try {
      const separator = url.includes("?") ? "&" : "?";
      const response = await fetch(`${url}${separator}action=catalog&t=${Date.now()}`, {
        method: "GET"
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      if (!data || !Array.isArray(data.products)) {
        throw new Error("Formato inválido recibido desde Google Sheets.");
      }

      state.products = data.products.map((p) => ({
        sku: String(p.sku || "").trim(),
        name: String(p.name || "").trim(),
        category: String(p.category || "despensa_pastas").trim(),
        categoryLabel: String(p.categoryLabel || p.category || "Supermercado").trim(),
        unit: String(p.unit || "1 unidad").trim(),
        price: Number(p.price) || 0,
        stock: Number(p.stock) || 0,
        emoji: String(p.emoji || "🛒").trim(),
        description: String(p.description || "").trim(),
        tags: String(p.tags || "").trim()
      }));
      state.usingLiveSheets = true;
      state.lastSyncAt = new Date().toISOString();
      updateSheetsBadge();
      applyCurrentSearchFilters();
      updateJsonLdCatalog();
      if (!silent) showToast(`Catálogo sincronizado con Google Sheets (${state.products.length} productos)`);
      return { source: "google_sheets", totalProducts: state.products.length };
    } catch (err) {
      console.warn("Error sincronizando Google Sheets, usando catálogo de respaldo:", err);
      state.usingLiveSheets = false;
      updateSheetsBadge(true);
      applyCurrentSearchFilters();
      if (!silent) showToast(`No se pudo conectar con Sheets (${err.message}). Usando modo demo.`);
      return { source: "demo_fallback_on_error", error: err.message, totalProducts: state.products.length };
    }
  }

  function updateSheetsBadge(hadError = false) {
    if (state.usingLiveSheets) {
      els.sheetsStatusBadge.className = "status-badge connected";
      els.sheetsStatusBadge.textContent = "🟢 Google Sheets Conectado";
    } else if (hadError) {
      els.sheetsStatusBadge.className = "status-badge demo";
      els.sheetsStatusBadge.textContent = "🟠 Error Sheets · Usando Demo";
    } else {
      els.sheetsStatusBadge.className = "status-badge demo";
      els.sheetsStatusBadge.textContent = "🟡 Catálogo Demo (Sheets opcional)";
    }
  }

  function updateJsonLdCatalog() {
    const scriptEl = document.getElementById("storeSchemaJsonLd");
    if (!scriptEl) return;
    const schema = {
      "@context": "https://schema.org",
      "@type": "GroceryStore",
      name: "FrescoMarket WebMCP",
      description: "Supermercado Agent-Ready con contratos WebMCP y catálogo sincronizado con Google Sheets.",
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "Catálogo de Ingredientes",
        itemListElement: state.products.map((p) => ({
          "@type": "Product",
          sku: p.sku,
          name: p.name,
          description: `${p.unit} - ${p.description}`,
          category: p.categoryLabel,
          offers: {
            "@type": "Offer",
            priceCurrency: "USD",
            price: p.price.toFixed(2),
            availability:
              p.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock"
          }
        }))
      }
    };
    scriptEl.textContent = JSON.stringify(schema);
  }

  // ============================================================================
  // Búsqueda y Renderizado del Catálogo
  // ============================================================================

  function searchCatalog({ query = "", category = "todas", maxPrice = "" } = {}) {
    const normQuery = normalizeText(query);
    const tokens = normQuery ? normQuery.split(/\s+/).filter(Boolean) : [];
    const maxP = maxPrice !== "" && maxPrice !== null && !Number.isNaN(Number(maxPrice)) && Number(maxPrice) > 0
      ? Number(maxPrice)
      : null;

    const results = state.products.filter((product) => {
      if (category && category !== "todas" && product.category !== category) {
        return false;
      }
      if (maxP !== null && product.price > maxP) {
        return false;
      }
      if (tokens.length > 0) {
        const haystack = normalizeText(
          `${product.sku} ${product.name} ${product.categoryLabel} ${product.description} ${product.tags}`
        );
        // Coincidencia flexible: al menos un token relevante o coincidencia completa
        const matchesAll = tokens.every((tok) => haystack.includes(tok));
        const matchesAnyLong = tokens.some((tok) => tok.length >= 4 && haystack.includes(tok));
        return matchesAll || matchesAnyLong;
      }
      return true;
    });

    state.filteredProducts = results;
    renderProducts();
    return results;
  }

  function applyCurrentSearchFilters() {
    return searchCatalog({
      query: els.queryInput.value,
      category: els.categorySelect.value,
      maxPrice: els.maxPriceInput.value
    });
  }

  function renderProducts() {
    els.catalogHeading.textContent = `Ingredientes disponibles (${state.filteredProducts.length})`;

    if (state.filteredProducts.length === 0) {
      els.productGrid.innerHTML = `
        <div style="grid-column: 1 / -1; background: #fff; padding: 2rem; border-radius: 14px; text-align: center; border: 1px solid var(--border);">
          <p style="font-size: 1.05rem; font-weight: 600; margin-bottom: 0.4rem;">No encontramos productos con esos filtros</p>
          <p style="color: var(--text-muted); font-size: 0.88rem;">Prueba limpiar la búsqueda o consultar otra categoría.</p>
        </div>
      `;
      return;
    }

    els.productGrid.innerHTML = state.filteredProducts
      .map((p) => {
        const inCartQty = state.cart[p.sku] || 0;
        const stockClass = p.stock <= 0 ? "out" : p.stock <= 5 ? "low" : "";
        const stockLabel =
          p.stock <= 0 ? "Agotado" : p.stock <= 5 ? `¡Quedan ${p.stock}!` : `Stock: ${p.stock}`;

        const actionControl =
          p.stock <= 0
            ? `<button class="btn" disabled>Sin stock</button>`
            : inCartQty > 0
            ? `<div class="qty-stepper">
                 <button type="button" data-action="dec" data-sku="${escapeHtml(p.sku)}" aria-label="Quitar uno">−</button>
                 <span>${inCartQty}</span>
                 <button type="button" data-action="inc" data-sku="${escapeHtml(p.sku)}" aria-label="Agregar uno">+</button>
               </div>`
            : `<button type="button" class="btn btn-primary" data-action="inc" data-sku="${escapeHtml(p.sku)}">
                 + Agregar
               </button>`;

        return `
          <article class="product-card" data-sku="${escapeHtml(p.sku)}">
            <div>
              <div class="product-top">
                <div class="product-emoji" aria-hidden="true">${escapeHtml(p.emoji)}</div>
                <span class="sku-badge">${escapeHtml(p.sku)}</span>
              </div>
              <div class="product-category">${escapeHtml(p.categoryLabel)}</div>
              <h4 class="product-title">${escapeHtml(p.name)}</h4>
              <div class="product-unit">${escapeHtml(p.unit)}</div>
              <p class="product-desc">${escapeHtml(p.description)}</p>
            </div>

            <div class="product-footer">
              <div class="price-block">
                <span class="price">${formatMoney(p.price)}</span>
                <span class="stock ${stockClass}">${stockLabel}</span>
              </div>
              ${actionControl}
            </div>
          </article>
        `;
      })
      .join("");
  }

  // ============================================================================
  // Gestión del Carrito
  // ============================================================================

  function getCartSummary() {
    const items = [];
    let totalUnits = 0;
    let totalUSD = 0;

    for (const [sku, qty] of Object.entries(state.cart)) {
      if (qty <= 0) continue;
      const product = state.products.find((p) => p.sku === sku);
      if (!product) continue;
      const lineTotal = Number((product.price * qty).toFixed(2));
      totalUnits += qty;
      totalUSD = Number((totalUSD + lineTotal).toFixed(2));
      items.push({
        sku: product.sku,
        name: product.name,
        unit: product.unit,
        unitPriceUSD: product.price,
        quantity: qty,
        lineTotalUSD: lineTotal
      });
    }

    return {
      totalUniqueItems: items.length,
      totalUnits,
      totalUSD,
      currency: "USD",
      items
    };
  }

  function setItemQuantity(sku, newQty) {
    const cleanSku = String(sku || "").trim().toUpperCase();
    const product = state.products.find((p) => p.sku.toUpperCase() === cleanSku);
    if (!product) {
      return { ok: false, error: `SKU '${sku}' no existe en el catálogo.` };
    }

    const desired = Math.max(0, Math.floor(Number(newQty) || 0));
    if (desired === 0) {
      delete state.cart[product.sku];
    } else if (desired > product.stock) {
      state.cart[product.sku] = product.stock;
      saveCart();
      renderAllCartViews();
      return {
        ok: true,
        warning: `Stock máximo alcanzado para ${product.name} (${product.stock} uds).`,
        sku: product.sku,
        quantity: state.cart[product.sku]
      };
    } else {
      state.cart[product.sku] = desired;
    }

    saveCart();
    renderAllCartViews();
    return { ok: true, sku: product.sku, name: product.name, quantity: state.cart[product.sku] || 0 };
  }

  function renderAllCartViews() {
    renderProducts();
    const summary = getCartSummary();
    els.cartCountBadge.textContent = String(summary.totalUnits);
    els.cartTotalAmount.textContent = formatMoney(summary.totalUSD);

    if (summary.items.length === 0) {
      els.cartItemsContainer.innerHTML = `
        <div style="text-align: center; color: var(--text-muted); padding: 2rem 0.5rem;">
          <p style="font-size: 2rem; margin-bottom: 0.4rem;">🧺</p>
          <p style="font-weight: 600;">Tu carrito está vacío</p>
          <p style="font-size: 0.82rem; margin-top: 0.3rem;">Agrega ingredientes manualmente o pídele una receta a tu agente de IA con WebMCP.</p>
        </div>
      `;
      return;
    }

    els.cartItemsContainer.innerHTML = summary.items
      .map(
        (item) => `
        <div class="cart-item">
          <div class="cart-item-info">
            <h4>${escapeHtml(item.name)}</h4>
            <p>${escapeHtml(item.sku)} · ${escapeHtml(item.unit)} · ${formatMoney(item.unitPriceUSD)} c/u</p>
            <p style="font-weight: 700; color: var(--text); margin-top: 0.15rem;">Subtotal: ${formatMoney(item.lineTotalUSD)}</p>
          </div>
          <div class="qty-stepper">
            <button type="button" data-action="dec" data-sku="${escapeHtml(item.sku)}">−</button>
            <span>${item.quantity}</span>
            <button type="button" data-action="inc" data-sku="${escapeHtml(item.sku)}">+</button>
          </div>
        </div>
      `
      )
      .join("");
  }

  function openCartDrawer() {
    els.cartDrawer.classList.add("open");
    els.drawerBackdrop.classList.add("open");
  }

  function closeCartDrawer() {
    els.cartDrawer.classList.remove("open");
    els.drawerBackdrop.classList.remove("open");
  }

  // ============================================================================
  // Ejecución de Compra + Human-in-the-Loop + Envío a Google Sheets / Email
  // ============================================================================

  function requestHumanAuthorization({ customerName, customerEmail, recipeOrNotes, summary }) {
    // Hook opcional para automatización futura (ej. cuando el usuario ya confirmó con botón inline en Telegram)
    if (typeof window.__webmcpAutoApproveCheckout === "function") {
      return Promise.resolve(
        window.__webmcpAutoApproveCheckout({ customerName, customerEmail, recipeOrNotes, summary })
      );
    }

    return new Promise((resolve) => {
      const listHtml = summary.items
        .map(
          (i) =>
            `<li><strong>${i.quantity}x ${escapeHtml(i.name)}</strong> (${escapeHtml(
              i.sku
            )}) — ${formatMoney(i.lineTotalUSD)}</li>`
        )
        .join("");

      els.hilSummaryBox.innerHTML = `
        <div><strong>👤 Cliente:</strong> ${escapeHtml(customerName)}</div>
        <div><strong>📧 Enviar recibo a:</strong> ${escapeHtml(customerEmail)}</div>
        ${
          recipeOrNotes
            ? `<div><strong>🍽️ Receta / Nota:</strong> ${escapeHtml(recipeOrNotes)}</div>`
            : ""
        }
        <ul>${listHtml}</ul>
        <div style="font-size: 1rem; font-weight: 800; margin-top: 0.5rem;">
          Total a confirmar: ${formatMoney(summary.totalUSD)} USD
        </div>
      `;

      els.hilModal.classList.add("open");

      const cleanup = (approved) => {
        els.hilModal.classList.remove("open");
        els.hilApproveBtn.removeEventListener("click", onApprove);
        els.hilRejectBtn.removeEventListener("click", onReject);
        resolve(approved);
      };

      const onApprove = () => cleanup(true);
      const onReject = () => cleanup(false);

      els.hilApproveBtn.addEventListener("click", onApprove);
      els.hilRejectBtn.addEventListener("click", onReject);
    });
  }

  async function processCheckout({ customerName, customerEmail, recipeOrNotes = "", source = "webmcp_agent" }) {
    const summary = getCartSummary();
    if (summary.items.length === 0) {
      return {
        success: false,
        error: "El carrito está vacío. Agrega productos antes de ejecutar checkout_order."
      };
    }

    if (!customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      return {
        success: false,
        error: "Se requiere un correo electrónico válido (customerEmail) para enviar el detalle de compra."
      };
    }

    const cleanName = String(customerName || "Cliente FrescoMarket").trim();

    // Si lo invocó un agente IA, exigir autorización Human-in-the-Loop
    if (source === "webmcp_agent") {
      const authorized = await requestHumanAuthorization({
        customerName: cleanName,
        customerEmail,
        recipeOrNotes,
        summary
      });
      if (!authorized) {
        return {
          success: false,
          error: "Compra rechazada por el usuario humano durante la confirmación de seguridad."
        };
      }
    }

    const orderId = `FM-${Date.now().toString(36).toUpperCase()}`;
    const orderPayload = {
      action: "checkout",
      orderId,
      createdAt: new Date().toISOString(),
      customerName: cleanName,
      customerEmail: customerEmail.trim(),
      recipeOrNotes: String(recipeOrNotes || "").trim(),
      source,
      totalUSD: summary.totalUSD,
      items: summary.items
    };

    const appsScriptUrl = getAppsScriptUrl();
    let backendResult = {
      mode: "demo_local",
      emailSent: false,
      sheetRecorded: false,
      note: "Google Sheets aún no está conectado; el stock se descontó localmente en modo demostración."
    };

    if (appsScriptUrl) {
      try {
        // Usamos text/plain para evitar errores CORS preflight (OPTIONS) en Google Apps Script desde GitHub Pages
        const resp = await fetch(appsScriptUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(orderPayload)
        });
        const json = await resp.json();
        if (!json.success) {
          return {
            success: false,
            error: json.error || "Error al procesar la orden en Google Sheets."
          };
        }
        backendResult = {
          mode: "google_sheets_live",
          emailSent: Boolean(json.emailSent),
          sheetRecorded: true,
          orderId: json.orderId || orderId
        };
      } catch (err) {
        return {
          success: false,
          error: `Error de red al contactar Google Sheets Web App: ${err.message}`
        };
      }
    } else {
      // Descontar stock localmente en modo demo
      for (const item of summary.items) {
        const prod = state.products.find((p) => p.sku === item.sku);
        if (prod) prod.stock = Math.max(0, prod.stock - item.quantity);
      }
    }

    // Vaciar carrito y sincronizar catálogo
    state.cart = {};
    saveCart();
    if (appsScriptUrl) {
      await syncCatalogFromSheets(true);
    } else {
      renderAllCartViews();
    }

    closeCartDrawer();
    showToast(
      backendResult.emailSent
        ? `✅ Orden ${orderId} completada y correo enviado a ${customerEmail}`
        : `✅ Orden ${orderId} registrada (${backendResult.mode})`
    );

    return {
      success: true,
      orderId: backendResult.orderId || orderId,
      customerName: cleanName,
      customerEmail,
      recipeOrNotes,
      totalUSD: summary.totalUSD,
      purchasedItems: summary.items,
      deliveryReceipt: backendResult
    };
  }

  // ============================================================================
  // Registro de Herramientas WebMCP (Declarativas + Imperativas)
  // ============================================================================

  function parseToolArgs(rawArgs) {
    if (!rawArgs) return {};
    if (typeof rawArgs === "string") {
      try {
        return JSON.parse(rawArgs);
      } catch {
        return {};
      }
    }
    return typeof rawArgs === "object" ? rawArgs : {};
  }

  function formatWebMCPResponse(payload) {
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(payload, null, 2)
        }
      ],
      ...payload
    };
  }

  async function registerImperativeTool({
    name,
    description,
    inputSchema,
    outputSchema = { type: "object" },
    handler
  }) {
    const wrappedExecute = async (rawInput) => {
      const parsedArgs = parseToolArgs(rawInput);
      logWebMCP(`▶ Invocación Imperativa: ${name}`, parsedArgs);
      try {
        const result = await handler(parsedArgs);
        logWebMCP(`✔ Respuesta ${name}`, result);
        return result;
      } catch (err) {
        const errPayload = { success: false, error: err.message || String(err) };
        logWebMCP(`✖ Error en ${name}`, errPayload, true);
        return errPayload;
      }
    };

    // Guardar en registro universal de la página
    webmcpRegistry.tools.set(name, {
      name,
      type: "imperative",
      description,
      inputSchema,
      outputSchema,
      handler: async (args) => {
        const parsed = parseToolArgs(args);
        logWebMCP(`▶ Invocación Bridge: ${name}`, parsed);
        const res = await handler(parsed);
        logWebMCP(`✔ Respuesta ${name}`, res);
        return res;
      }
    });

    // Registrar en navigator.modelContext y/o document.modelContext según soporte del navegador
    const contexts = [];
    if ("modelContext" in navigator && navigator.modelContext && typeof navigator.modelContext.registerTool === "function") {
      contexts.push(navigator.modelContext);
    }
    if (
      "modelContext" in document &&
      document.modelContext &&
      document.modelContext !== navigator.modelContext &&
      typeof document.modelContext.registerTool === "function"
    ) {
      contexts.push(document.modelContext);
    }

    for (const ctx of contexts) {
      try {
        await ctx.registerTool({
          name,
          description,
          inputSchema,
          outputSchema,
          execute: wrappedExecute
        });
      } catch (err) {
        // Fallback por si una versión previa de Chrome aún no soporta la propiedad outputSchema
        try {
          await ctx.registerTool({
            name,
            description,
            inputSchema,
            execute: wrappedExecute
          });
        } catch (innerErr) {
          console.warn(`Aviso registrando tool '${name}' en modelContext:`, innerErr);
        }
      }
    }
  }

  async function setupWebMCPContracts() {
    // Evento de formulario para uso humano en pantalla
    els.searchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      applyCurrentSearchFilters();
    });

    // 1. search_products (registrado con outputSchema explícito para evitar responseJsonSchema: null en Model Context Tool Inspector)
    await registerImperativeTool({
      name: "search_products",
      description:
        "Busca productos e ingredientes en el supermercado FrescoMarket por palabra clave o receta (ej. 'mascarpone', 'chocolate', 'tiramisu', 'lasana'), categoría o precio máximo. Devuelve SKUs, precios y stock.",
      inputSchema: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description:
              "Palabra clave del ingrediente, producto o receta en español (ej. 'mascarpone', 'savoiardi', 'tiramisu', 'carbonara')."
          },
          category: {
            type: "string",
            enum: [
              "todas",
              "lacteos_huevos",
              "reposteria",
              "despensa_pastas",
              "frutas_verduras",
              "carnes_charcuteria",
              "bebidas_cafe"
            ],
            description: "Categoría opcional del supermercado."
          },
          maxPrice: {
            type: "number",
            description: "Precio unitario máximo opcional en dólares USD."
          }
        }
      },
      handler: async ({ query = "", category = "todas", maxPrice = "" } = {}) => {
        els.queryInput.value = query || "";
        els.categorySelect.value = category || "todas";
        els.maxPriceInput.value = maxPrice !== undefined && maxPrice !== null ? String(maxPrice) : "";

        const matches = searchCatalog({ query, category, maxPrice });
        return {
          success: true,
          totalMatches: matches.length,
          dataSource: state.usingLiveSheets ? "google_sheets" : "demo_catalog",
          filtersApplied: { query, category, maxPrice },
          products: matches.map((p) => ({
            sku: p.sku,
            name: p.name,
            category: p.category,
            unit: p.unit,
            priceUSD: p.price,
            stock: p.stock,
            description: p.description
          }))
        };
      }
    });

    // 2. Imperativa: get_store_catalog
    await registerImperativeTool({
      name: "get_store_catalog",
      description:
        "Devuelve el catálogo completo y actualizado del supermercado FrescoMarket con SKUs, precios en USD, unidades y stock disponible. Ideal para revisar todos los ingredientes antes de armar la compra de una receta.",
      inputSchema: {
        type: "object",
        properties: {
          category: {
            type: "string",
            description:
              "Filtro opcional de categoría: 'todas', 'lacteos_huevos', 'reposteria', 'despensa_pastas', 'frutas_verduras', 'carnes_charcuteria', 'bebidas_cafe'."
          },
          refreshFromSheets: {
            type: "boolean",
            description: "Si es true, vuelve a consultar Google Sheets antes de responder."
          }
        }
      },
      handler: async ({ category = "todas", refreshFromSheets = false } = {}) => {
        if (refreshFromSheets) {
          await syncCatalogFromSheets(true);
        }
        const list =
          category && category !== "todas"
            ? state.products.filter((p) => p.category === category)
            : state.products;

        return {
          success: true,
          dataSource: state.usingLiveSheets ? "google_sheets" : "demo_catalog",
          totalProducts: list.length,
          products: list.map((p) => ({
            sku: p.sku,
            name: p.name,
            category: p.category,
            unit: p.unit,
            priceUSD: p.price,
            stock: p.stock,
            tags: p.tags
          }))
        };
      }
    });

    // 3. Imperativa: add_items_to_cart (soporta lote completo de una receta en una sola llamada)
    await registerImperativeTool({
      name: "add_items_to_cart",
      description:
        "Agrega uno o múltiples ingredientes al carrito del supermercado en una sola llamada usando sus códigos SKU reales (ej. todos los ingredientes de un tiramisú). Abre el carrito en pantalla y devuelve el resumen actualizado.",
      inputSchema: {
        type: "object",
        properties: {
          items: {
            type: "array",
            description: "Lista de productos a sumar al carrito.",
            items: {
              type: "object",
              properties: {
                sku: {
                  type: "string",
                  description: "Código SKU exacto del producto (ej. 'LAC-001', 'REP-002')."
                },
                quantity: {
                  type: "number",
                  description: "Cantidad de unidades a agregar (entero positivo, por defecto 1)."
                }
              },
              required: ["sku"]
            }
          },
          replaceExistingCart: {
            type: "boolean",
            description: "Opcional. Si es true, limpia productos previos antes de cargar esta lista."
          }
        },
        required: ["items"]
      },
      handler: async ({ items = [], replaceExistingCart = false } = {}) => {
        if (!Array.isArray(items) || items.length === 0) {
          return { success: false, error: "Debes proporcionar al menos un producto en 'items'." };
        }

        if (replaceExistingCart) {
          state.cart = {};
        }

        const results = [];
        for (const entry of items) {
          const sku = String(entry.sku || "").trim().toUpperCase();
          const addQty = Math.max(1, Math.floor(Number(entry.quantity) || 1));
          const currentQty = state.cart[sku] || 0;
          const outcome = setItemQuantity(sku, currentQty + addQty);
          results.push(outcome);
        }

        openCartDrawer();
        const cart = getCartSummary();
        showToast(`🧺 Agente actualizó el carrito (${cart.totalUnits} unidades · ${formatMoney(cart.totalUSD)})`);

        return {
          success: true,
          itemResults: results,
          cart
        };
      }
    });

    // 4. Imperativa: manage_cart (sin 'clear' accidental para evitar que el LLM vacíe el carrito en llamadas paralelas)
    await registerImperativeTool({
      name: "manage_cart",
      description:
        "Consulta el contenido actual del carrito ('view'), cambia la cantidad exacta de un SKU ('set_quantity') o elimina un ingrediente puntual ('remove_item', por ejemplo si el usuario dice que ya lo tiene en casa).",
      inputSchema: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["view", "set_quantity", "remove_item"],
            description: "Operación a realizar sobre el carrito."
          },
          sku: {
            type: "string",
            description: "SKU del producto (requerido para 'set_quantity' y 'remove_item')."
          },
          quantity: {
            type: "number",
            description: "Nueva cantidad exacta (requerido para 'set_quantity')."
          }
        },
        required: ["action"]
      },
      handler: async ({ action = "view", sku, quantity } = {}) => {
        if (action === "remove_item") {
          const res = setItemQuantity(sku, 0);
          return { success: res.ok, detail: res, cart: getCartSummary() };
        }
        if (action === "set_quantity") {
          const res = setItemQuantity(sku, quantity);
          return { success: res.ok, detail: res, cart: getCartSummary() };
        }
        openCartDrawer();
        return { success: true, cart: getCartSummary() };
      }
    });

    // 5. Imperativa: checkout_order (con confirmación Human-in-the-Loop + correo de compra)
    await registerImperativeTool({
      name: "checkout_order",
      description:
        "Finaliza la compra de los productos actualmente en el carrito, solicita confirmación humana en pantalla (Human-in-the-Loop), registra el pedido en Google Sheets descontando stock y envía un correo electrónico al usuario con el recibo detallado.",
      inputSchema: {
        type: "object",
        properties: {
          customerName: {
            type: "string",
            description: "Nombre del comprador."
          },
          customerEmail: {
            type: "string",
            description: "Dirección de correo electrónico donde se enviará el detalle de la compra."
          },
          recipeOrNotes: {
            type: "string",
            description: "Nombre de la receta (ej. 'Receta de Tiramisú casero') o instrucciones adicionales para incluir en el correo."
          }
        },
        required: ["customerEmail"]
      },
      handler: async ({ customerName = "Cliente FrescoMarket", customerEmail, recipeOrNotes = "" } = {}) => {
        return processCheckout({
          customerName,
          customerEmail,
          recipeOrNotes,
          source: "webmcp_agent"
        });
      }
    });

    renderMonitorLogs();
  }

  // ============================================================================
  // Eventos de Interfaz para Usuario Humano
  // ============================================================================

  function bindUIEvents() {
    // Clicks de + / - en tarjetas de productos y en el carrito
    document.body.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action][data-sku]");
      if (!btn) return;
      const sku = btn.getAttribute("data-sku");
      const action = btn.getAttribute("data-action");
      const current = state.cart[sku] || 0;
      if (action === "inc") setItemQuantity(sku, current + 1);
      if (action === "dec") setItemQuantity(sku, current - 1);
    });

    // Chips para copiar prompts sugeridos
    document.querySelectorAll(".prompt-chip").forEach((chip) => {
      chip.addEventListener("click", async () => {
        const prompt = chip.getAttribute("data-prompt");
        try {
          await navigator.clipboard.writeText(prompt);
          showToast("📋 Prompt copiado. Pégalo en Gemini en Chrome.");
        } catch {
          showToast(prompt);
        }
      });
    });

    // Filtros rápidos en vivo
    document.getElementById("resetFiltersBtn").addEventListener("click", () => {
      els.queryInput.value = "";
      els.categorySelect.value = "todas";
      els.maxPriceInput.value = "";
      applyCurrentSearchFilters();
    });

    document.getElementById("refreshCatalogBtn").addEventListener("click", () => {
      syncCatalogFromSheets(false);
    });

    // Carrito
    document.getElementById("openCartBtn").addEventListener("click", openCartDrawer);
    document.getElementById("closeCartBtn").addEventListener("click", closeCartDrawer);
    els.drawerBackdrop.addEventListener("click", closeCartDrawer);

    document.getElementById("clearCartBtn").addEventListener("click", () => {
      state.cart = {};
      saveCart();
      renderAllCartViews();
    });

    document.getElementById("manualCheckoutBtn").addEventListener("click", async () => {
      const customerName = document.getElementById("manualNameInput").value.trim() || "Cliente Web";
      const customerEmail = document.getElementById("manualEmailInput").value.trim();
      const recipeOrNotes = document.getElementById("manualNotesInput").value.trim();

      const res = await processCheckout({
        customerName,
        customerEmail,
        recipeOrNotes,
        source: "human_web"
      });
      if (!res.success) {
        showToast(`⚠️ ${res.error}`);
      }
    });

    // Configuración Google Sheets
    document.getElementById("openSettingsBtn").addEventListener("click", () => {
      els.appsScriptUrlInput.value = getAppsScriptUrl();
      els.settingsModal.classList.add("open");
    });

    document.getElementById("closeSettingsBtn").addEventListener("click", () => {
      els.settingsModal.classList.remove("open");
    });

    document.getElementById("clearSettingsBtn").addEventListener("click", async () => {
      localStorage.removeItem(STORAGE_URL_KEY);
      els.appsScriptUrlInput.value = "";
      els.settingsModal.classList.remove("open");
      await syncCatalogFromSheets(false);
      showToast("Modo Demo Local activado.");
    });

    document.getElementById("saveSettingsBtn").addEventListener("click", async () => {
      const val = els.appsScriptUrlInput.value.trim();
      if (val) {
        localStorage.setItem(STORAGE_URL_KEY, val);
      } else {
        localStorage.removeItem(STORAGE_URL_KEY);
      }
      els.settingsModal.classList.remove("open");
      await syncCatalogFromSheets(false);
    });

    // Monitor WebMCP + Consumidor Gemini WebMCP integrado
    document.getElementById("toggleMonitorBtn").addEventListener("click", () => {
      els.webmcpMonitor.classList.toggle("open");
    });
    document.getElementById("closeMonitorBtn").addEventListener("click", () => {
      els.webmcpMonitor.classList.remove("open");
    });

    document.getElementById("setGeminiKeyBtn").addEventListener("click", () => {
      const current = localStorage.getItem("frescomarket_gemini_api_key") || "";
      const entered = window.prompt(
        "Pega tu Gemini API Key (se guarda únicamente en el localStorage de tu navegador):",
        current
      );
      if (entered !== null) {
        localStorage.setItem("frescomarket_gemini_api_key", entered.trim());
        showToast(entered.trim() ? "🔑 Gemini API Key guardada localmente." : "API Key eliminada.");
      }
    });

    const runBtn = document.getElementById("runInPageAgentBtn");
    const promptInput = document.getElementById("inPageAgentPrompt");
    const replyBox = document.getElementById("inPageAgentReply");

    runBtn.addEventListener("click", async () => {
      const userPrompt = promptInput.value.trim();
      if (!userPrompt) {
        showToast("Escribe primero una instrucción para Gemini.");
        return;
      }
      let apiKey = localStorage.getItem("frescomarket_gemini_api_key") || "";
      if (!apiKey) {
        const entered = window.prompt("Ingresa tu Gemini API Key de Google AI Studio:");
        if (!entered || !entered.trim()) return;
        apiKey = entered.trim();
        localStorage.setItem("frescomarket_gemini_api_key", apiKey);
      }

      runBtn.disabled = true;
      runBtn.textContent = "⏳...";
      replyBox.textContent = "Consultando a Gemini y ejecutando tools WebMCP...";

      try {
        const finalAnswer = await runInPageGeminiWebMCP(userPrompt, apiKey);
        replyBox.textContent = finalAnswer;
      } catch (err) {
        replyBox.textContent = `⚠️ Error: ${err.message || err}`;
      } finally {
        runBtn.disabled = false;
        runBtn.textContent = "✨ Enviar";
      }
    });

    // Simulador rápido de prueba para verificar que WebMCP funciona localmente
    document.getElementById("testSimAgentBtn").addEventListener("click", async () => {
      await webmcpRegistry.invokeTool("add_items_to_cart", {
        items: [
          { sku: "LAC-001", quantity: 2 },
          { sku: "REP-001", quantity: 1 },
          { sku: "CAF-001", quantity: 1 },
          { sku: "REP-002", quantity: 1 }
        ]
      });
    });
  }

  // ============================================================================
  // Consumidor Nativo WebMCP + Gemini API (Funciona en Chrome Stable y Canary)
  // ============================================================================

  async function runInPageGeminiWebMCP(userPrompt, apiKey) {
    // 1. Descubrir tools vía API nativa document.modelContext.getTools() si existe, o registro local
    let nativeTools = null;
    if ("modelContext" in document && document.modelContext && typeof document.modelContext.getTools === "function") {
      try {
        nativeTools = await document.modelContext.getTools();
      } catch (e) {
        console.warn("Fallback a webmcpRegistry.listTools():", e);
      }
    }

    const rawTools = nativeTools && nativeTools.length > 0 ? nativeTools : webmcpRegistry.listTools();

    // Normalizar esquemas garantizando que parametersJsonSchema sea siempre un objeto válido (nunca string ni null)
    const functionDeclarations = rawTools.map((t) => {
      let schemaObj = t.inputSchema;
      if (typeof schemaObj === "string") {
        try {
          schemaObj = JSON.parse(schemaObj);
        } catch {
          schemaObj = { type: "object", properties: {} };
        }
      }
      if (!schemaObj || typeof schemaObj !== "object") {
        schemaObj = { type: "object", properties: {} };
      }
      return {
        name: t.name,
        description: t.description || "",
        parametersJsonSchema: schemaObj
      };
    });

    const contents = [{ role: "user", parts: [{ text: userPrompt }] }];
    const systemInstruction = {
      parts: [
        {
          text:
            "Eres el asistente de compras WebMCP de FrescoMarket. Usa las herramientas WebMCP de esta página para consultar el catálogo o buscar productos reales, agregar todos los ingredientes necesarios al carrito usando sus códigos SKU reales (nunca inventes SKUs) y, si el usuario pidió comprar y dio su correo, invoca checkout_order. Responde en español claro y conciso."
        }
      ]
    };

    for (let step = 0; step < 8; step++) {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction,
            contents,
            tools: [{ functionDeclarations }]
          })
        }
      );

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error?.message || `HTTP ${resp.status}`);
      }

      const modelContent = data.candidates?.[0]?.content;
      if (!modelContent || !Array.isArray(modelContent.parts)) {
        return "El modelo no devolvió respuesta.";
      }

      // Preservar el bloque exacto del modelo en el historial (incluyendo thoughtSignature si aplica)
      contents.push(modelContent);

      const functionCalls = modelContent.parts.filter((p) => p.functionCall).map((p) => p.functionCall);
      if (functionCalls.length === 0) {
        return modelContent.parts
          .map((p) => p.text || "")
          .join("")
          .trim();
      }

      const responseParts = [];
      for (const call of functionCalls) {
        let toolOutput;
        try {
          if (nativeTools && typeof document.modelContext?.executeTool === "function") {
            const target = nativeTools.find((nt) => nt.name === call.name);
            if (target) {
              const rawOut = await document.modelContext.executeTool(target, call.args || {});
              toolOutput = typeof rawOut === "string" ? JSON.parse(rawOut) : rawOut;
            } else {
              toolOutput = await webmcpRegistry.invokeTool(call.name, call.args || {});
            }
          } else {
            toolOutput = await webmcpRegistry.invokeTool(call.name, call.args || {});
          }
        } catch (err) {
          toolOutput = { success: false, error: err.message || String(err) };
        }

        responseParts.push({
          functionResponse: {
            name: call.name,
            response: typeof toolOutput === "object" && toolOutput !== null ? toolOutput : { result: toolOutput }
          }
        });
      }

      contents.push({ role: "user", parts: responseParts });
    }

    return "Se alcanzó el máximo de pasos de herramientas.";
  }

  // Inicialización
  async function init() {
    bindUIEvents();
    renderAllCartViews();
    updateJsonLdCatalog();
    await setupWebMCPContracts();
    await syncCatalogFromSheets(true);
  }

  init();
})();
