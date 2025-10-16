import type { Intent } from "./intent";

export type Product = {
  id: string;
  name: string;
  type: string;
  features: string[];
  regions: string[];
  userTypes: string[];
  blurb: string;
};

export function filterAndScore(
  products: Product[],
  intent: Intent,
  region: string,
  userType: string
) {
  // 1) hard filters first
  const filtered = products.filter(
    (p) => p.regions.includes(region) && p.userTypes.includes(userType)
  );

  // 2) score by feature overlap
  const scores = filtered.map((p) => {
    const overlap = intent.features.filter((f) => p.features.includes(f));
    const score = overlap.length * 10 + (p.type.includes("power") ? 1 : 0); // trivial tie-break
    return { product: p, score, overlap };
  });

  // 3) sort desc and take top 3
  scores.sort((a, b) => b.score - a.score);
  return scores.slice(0, 3);
}
