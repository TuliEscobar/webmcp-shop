/**
 * Configuración pública de FrescoMarket (WebMCP PoC).
 *
 * Para dejar tu Google Sheet conectado de forma permanente en GitHub Pages:
 * 1. Despliega el archivo `google-sheets/Code.gs` como "Aplicación web" en tu Google Sheet.
 * 2. Pega la URL que termina en `/exec` dentro de `APPS_SCRIPT_URL` abajo y haz commit/push.
 *
 * Nota: También puedes pegar la URL en caliente desde el botón "⚙️ Conectar Sheets"
 * en la barra superior de la tienda sin necesidad de editar código.
 */
window.SHOP_CONFIG = {
  STORE_NAME: "FrescoMarket",
  CURRENCY: "USD",
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbwjEydpvMeQxlnczQtmyi-VWkejHxD4G4m7RI7nuRCm8KuDEAls747Geh_2gY364AXDSA/exec"
};
