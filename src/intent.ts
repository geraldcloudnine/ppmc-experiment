import { extractIntentLocalLLM } from "./llm";

// Simple keyword → feature mapping. Extend as needed.
const FEATURE_SYNONYMS: Record<string, string[]> = {
  standing: ["stand", "standing", "stand-up", "elevate"],
  outdoor: ["outdoor", "terrain", "curb", "gravel", "park"],
  indoor: ["indoor", "kitchen", "apartment", "tight"],
  compact: ["compact", "small", "maneuverable", "tight-turn", "tight turning"],
  "high-torque": ["torque", "powerful", "steep", "hill"],
  suspension: ["suspension", "smooth", "shock"],
  tilt: ["tilt"],
  recline: ["recline", "reclining"],
  comfort: ["comfort", "comfortable", "cushioned"],
  pediatric: ["child", "kid", "pediatric", "junior"],
  adjustable: ["adjustable", "grow", "growth"],
  "pressure-relief": ["pressure", "ulcer", "sore", "pressure relief"],
  "skin-protection": ["skin", "skin protection"],
  posture: ["posture", "alignment", "stability"],
};

const REGION_ALIASES: Record<string, string[]> = {
  SE: ["se", "sweden", "svenska", "sv-se"],
  ES: ["es", "spain", "españa", "es-es"],
  DE: ["de", "germany", "deutschland", "de-de"],
  NO: ["no", "norway", "no-nb", "norge"],
  DK: ["dk", "denmark", "danmark", "da-dk"],
};

export type Intent = {
  features: string[];
  region?: string;
};

export function extractIntent(text: string, presetRegion?: string): Intent {
  const t = text.toLowerCase();
  const features = new Set<string>();

  // map words to canonical features
  for (const [feature, words] of Object.entries(FEATURE_SYNONYMS)) {
    if (words.some((w) => t.includes(w))) features.add(feature);
  }

  // lightweight region detection from free text
  let region: string | undefined = presetRegion;
  if (!region) {
    for (const [code, aliases] of Object.entries(REGION_ALIASES)) {
      if (aliases.some((a) => t.includes(a))) {
        region = code;
        break;
      }
    }
  }

  return { features: Array.from(features), region };
}

export async function extractIntentSmart(
  text: string,
  presetRegion?: string
): Promise<Intent> {
  // Try local LLM
  const llm = await extractIntentLocalLLM(text);
  console.log("DEBUG: LLM intent --- ", llm);
  if (llm) {
    return {
      features: llm.features ?? [],
      region: (presetRegion || llm.region) as string | undefined,
    };
  }
  // Fallback to rules
  return extractIntent(text, presetRegion);
}

export async function extractIntentViaLMStudio(userText: string): Promise<{
  features: string[];
  region?: string;
  userTypeHint?: string;
} | null> {
  const SYSTEM_PROMPT = `<<paste the system prompt from above>>`;

  try {
    const res = await fetch("http://127.0.0.1:1234/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer lm-studio",
      },
      body: JSON.stringify({
        model: "local-model",
        temperature: 0.2,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userText },
        ],
      }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content || "";

    // Some models add stray text—be defensive:
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start === -1 || end === -1) return null;

    const json = JSON.parse(text.slice(start, end + 1));
    const allowed = new Set([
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
    ]);

    return {
      features: Array.isArray(json.features)
        ? json.features.filter((f: string) => allowed.has(f))
        : [],
      region:
        typeof json.region === "string" ? json.region.toUpperCase() : undefined,
      userTypeHint:
        typeof json.userTypeHint === "string" ? json.userTypeHint : undefined,
    };
  } catch {
    return null;
  }
}
