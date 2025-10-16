// Tries local LLMs (Ollama, then LM Studio). Falls back to rule-based outside.
export type ExtractIntentResult = {
  features: string[];
  region?: string;
  userTypeHint?: string;
};

const CONTROLLED_FEATURES = [
  "standing",
  "outdoor",
  "indoor",
  "compact",
  "high-torque",
  "suspension",
  "tilt",
  "recline",
  "comfort",
  "pediatric",
  "adjustable",
  "pressure-relief",
  "skin-protection",
  "posture",
];

const SYSTEM_PROMPT = `
You extract STRUCTURED JSON from a user's mobility needs.
- Only use these feature names exactly: ${CONTROLLED_FEATURES.join(", ")}.
- Detect region codes if explicitly mentioned: SE, ES, DE, NO, DK.
- Optionally infer a userTypeHint among: "end-user", "clinician", "distributor".
Return ONLY compact JSON like:
{"features":["outdoor","suspension"],"region":"ES","userTypeHint":"end-user"}
No extra text.`;

async function tryOllama(query: string): Promise<ExtractIntentResult | null> {
  try {
    const res = await fetch("http://localhost:11434/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "llama3.1",
        prompt: `${SYSTEM_PROMPT}\n\nUser: ${query}\nJSON:`,
        stream: false,
        options: { temperature: 0.2 },
      }),
    });
    if (!res.ok) return null;
    const data = await res.json(); // { response: "...json..." }
    return safeParseJSON(data.response);
  } catch {
    return null;
  }
}

async function tryLMStudio(query: string): Promise<ExtractIntentResult | null> {
  try {
    const res = await fetch("http://127.0.0.1:1234/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer lm-studio",
      },
      body: JSON.stringify({
        model: "local-model",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: query },
        ],
        temperature: 0.2,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json(); // OpenAI-style
    const text = data?.choices?.[0]?.message?.content ?? "";
    return safeParseJSON(text);
  } catch {
    return null;
  }
}

function safeParseJSON(txt: string): ExtractIntentResult | null {
  try {
    const j = JSON.parse(txt.trim());
    if (!j || typeof j !== "object") return null;
    const arr = Array.isArray(j.features)
      ? j.features.filter((f: string) => CONTROLLED_FEATURES.includes(f))
      : [];
    const region =
      typeof j.region === "string" ? j.region.toUpperCase() : undefined;
    const uth = typeof j.userTypeHint === "string" ? j.userTypeHint : undefined;
    return { features: arr, region, userTypeHint: uth };
  } catch {
    return null;
  }
}

export async function extractIntentLocalLLM(
  message: string
): Promise<ExtractIntentResult | null> {
  // 1) Ollama
  const o = await tryOllama(message);
  if (o && (o.features?.length || o.region || o.userTypeHint)) return o;
  // 2) LM Studio
  const l = await tryLMStudio(message);
  if (l && (l.features?.length || l.region || l.userTypeHint)) return l;
  // 3) none
  return null;
}
