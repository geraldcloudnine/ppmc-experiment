import { useRef, useState } from "react";
import productsData from "./products.json";
import { extractIntentSmart } from "./intent";
import { filterAndScore, type Product } from "./score";
import "./App.css";

const REGIONS = ["SE", "DE", "ES", "NO", "DK"];
const USER_TYPES = ["end-user", "clinician", "distributor"];

export default function App() {
  const [region, setRegion] = useState("SE");
  const [userType, setUserType] = useState("end-user");
  const [input, setInput] = useState("");
  const [history, setHistory] = useState([
    {
      role: "system",
      text: "Describe your needs (e.g., 'outdoor, compact, can stand').",
    },
  ]);
  const [results, setResults] = useState<ReturnType<typeof filterAndScore>>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;

    const h = [...history, { role: "user", text }];
    setHistory(h);
    setInput("");

    const intent = await extractIntentSmart(text, region); // <— now async
    const ranked = filterAndScore(productsData, intent, region, userType);

    const reply = explain(ranked, region, userType);
    setHistory([...h, { role: "assistant", text: reply }]);
    setResults(ranked);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  return (
    <div className="container">
      <header>
        <h1>Mobility Advisor (MVP)</h1>
        <p className="subtitle">
          Region-aware, role-aware, zero-backend prototype.
        </p>
        <div className="row">
          <label>
            Region
            <select value={region} onChange={(e) => setRegion(e.target.value)}>
              {REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label>
            User type
            <select
              value={userType}
              onChange={(e) => setUserType(e.target.value)}
            >
              {USER_TYPES.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <main>
        <div className="chat">
          {history.map((m, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: <explanation>
            <div key={i} className={`msg ${m.role}`}>
              <div className="bubble">{m.text}</div>
            </div>
          ))}
        </div>

        <form onSubmit={onSubmit} className="inputRow">
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="e.g., Outdoor terrain, compact for apartment, standing if possible"
          />
          <button type="submit">Ask</button>
        </form>

        <section className="results">
          {results.map(({ product, overlap }) => (
            <article key={product.id} className="card">
              <h3>{product.name}</h3>
              <p className="blurb">{product.blurb}</p>
              <div className="tags">
                {product.features.slice(0, 6).map((f) => (
                  <span
                    key={f}
                    className={`tag ${overlap.includes(f) ? "hit" : ""}`}
                  >
                    {f}
                  </span>
                ))}
              </div>
              <div className="meta">
                <span>Regions: {product.regions.join(", ")}</span>
                <span>User types: {product.userTypes.join(", ")}</span>
              </div>
              <div className="why">
                <strong>Why this fits:</strong>{" "}
                {overlap.length > 0
                  ? `Matches your focus on ${overlap.join(", ")}.`
                  : "Balanced match for your scenario in this region and role."}
              </div>
              <div className="ctaRow">
                <button className="ghost" type="button">
                  Compare
                </button>
                <button type="button">Learn more</button>
              </div>
            </article>
          ))}
        </section>
      </main>

      <footer>
        <small>
          Demo logic is rule-based for speed. Swap the extractor with an LLM
          later without changing the UI.
        </small>
      </footer>
    </div>
  );
}

function explain(
  ranked: Array<{ product: Product; overlap: string[] }>,
  region: string,
  userType: string
) {
  if (ranked.length === 0) {
    return `I couldn’t find a match available for ${userType} in ${region}. Try another region or rephrase your needs.`;
  }
  const top = ranked[0];
  const hits = top.overlap;
  const hitTxt = hits.length
    ? `It aligns with ${hits.join(", ")}.`
    : "It’s widely available and balanced for your scenario.";
  return `Here are options available in ${region} for a ${userType}. Top pick: ${top.product.name}. ${hitTxt}`;
}
