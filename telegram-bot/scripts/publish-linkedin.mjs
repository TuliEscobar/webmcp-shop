/**
 * Publicador opcional para LinkedIn vía API oficial (/v2/ugcPosts).
 * Requiere definir LINKEDIN_ACCESS_TOKEN (con scope openid, profile, w_member_social) en `.env`.
 *
 * Uso:
 *   node scripts/publish-linkedin.mjs
 */
import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const token = process.env.LINKEDIN_ACCESS_TOKEN?.trim();
if (!token) {
  console.error(
    "⚠️ Falta LINKEDIN_ACCESS_TOKEN en telegram-bot/.env.\n" +
      "Agrega tu token OAuth2 de LinkedIn con permiso 'w_member_social' o copia directamente el post desde docs/post-linkedin.md."
  );
  process.exit(1);
}

const postPath = path.resolve(__dirname, "../../docs/post-linkedin.txt");
const text = fs.existsSync(postPath)
  ? fs.readFileSync(postPath, "utf8").trim()
  : "Construyendo un PoC de comercio conversacional Agent-Ready con WebMCP, Gemini y Google Antigravity 🚀 https://tuliescobar.github.io/webmcp-shop/";

async function publishToLinkedIn() {
  // 1. Obtener el identificador (sub) del usuario autenticado
  const meResp = await fetch("https://api.linkedin.com/v2/userinfo", {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!meResp.ok) {
    const errText = await meResp.text();
    throw new Error(`No se pudo obtener el perfil de LinkedIn (${meResp.status}): ${errText}`);
  }
  const profile = await meResp.json();
  const authorUrn = `urn:li:person:${profile.sub}`;

  // 2. Publicar el post en LinkedIn
  const postResp = await fetch("https://api.linkedin.com/v2/ugcPosts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Restli-Protocol-Version": "2.0.0"
    },
    body: JSON.stringify({
      author: authorUrn,
      lifecycleState: "PUBLISHED",
      specificContent: {
        "com.linkedin.ugc.ShareContent": {
          shareCommentary: { text },
          shareMediaCategory: "ARTICLE",
          media: [
            {
              status: "READY",
              originalUrl: "https://tuliescobar.github.io/webmcp-shop/",
              title: { text: "FrescoMarket · Supermercado Agent-Ready con WebMCP" },
              description: {
                text: "PoC de comercio electrónico operable por agentes de IA con contratos WebMCP, Google Sheets y confirmación humana."
              }
            }
          ]
        }
      },
      visibility: {
        "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC"
      }
    })
  });

  const resultText = await postResp.text();
  if (!postResp.ok) {
    throw new Error(`Error publicando en LinkedIn (${postResp.status}): ${resultText}`);
  }

  console.log("✅ Post publicado exitosamente en LinkedIn:", resultText);
}

publishToLinkedIn().catch((err) => {
  console.error("❌ Error:", err.message);
  process.exit(1);
});
