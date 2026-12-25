const ALLOWED_ORIGIN = "https://wemgl7878.github.io";
const MODEL = "gpt-6.3-astra";

function cors(origin) {
  const allowed = origin === ALLOWED_ORIGIN ? origin : ALLOWED_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = cors(origin);
    if (request.method === "OPTIONS") return new Response(null, { headers });
    const url = new URL(request.url);
    if (request.method === "GET") {
      return Response.json({ ok: true, service: "Jarvis", brain: "OpenAI" }, { headers });
    }
    if (request.method !== "POST" || url.pathname !== "/chat") {
      return Response.json({ error: "Not found" }, { status: 404, headers });
    }
    if (!env.OPENAI_API_KEY) {
      return Response.json({ error: "Secret OPENAI_API_KEY absent du Worker." }, { status: 500, headers });
    }
    try {
      const body = await request.json();
      const message = typeof body.message === "string" ? body.message.trim() : "";
      if (!message) return Response.json({ error: "Message vide." }, { status: 400, headers });
      if (message.length > 12000) return Response.json({ error: "Message trop long." }, { status: 413, headers });
      const payload = {
        model: MODEL,
        instructions: "Tu es Jarvis, assistant personnel francophone. Réponds clairement, utilement et naturellement en français. Tu es honnête sur tes capacités : ne prétends jamais contrôler l’iPhone, lire les rappels ou effectuer une action externe sans intégration et autorisation réelles.",
        input: message,
        store: true
      };
      if (typeof body.previous_response_id === "string" && body.previous_response_id.startsWith("resp_")) {
        payload.previous_response_id = body.previous_response_id;
      }
      const upstream = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });
      const data = await upstream.json();
      if (!upstream.ok) {
        return Response.json({ error: data.error?.message || "Erreur de l’API OpenAI." }, { status: upstream.status, headers });
      }
      const output = (data.output || [])
        .filter(item => item.type === "message")
        .flatMap(item => item.content || [])
        .filter(item => item.type === "output_text")
        .map(item => item.text)
        .join("\n");
      return Response.json({ reply: output || "Je n’ai pas reçu de texte en réponse.", response_id: data.id }, { headers });
    } catch (error) {
      return Response.json({ error: "Erreur Worker : " + (error?.message || "inconnue") }, { status: 500, headers });
    }
  }
};