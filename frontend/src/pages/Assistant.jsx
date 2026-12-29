import { useEffect, useRef, useState } from "react";
import useFetch from "../api/useFetch";
import { api, formatNumber } from "../api/client";
import { PageHeader, Loading, ErrorBox } from "../components/Common";

const EXAMPLE_QUESTIONS = [
  "How many rentals in summer on working days?",
  "Which month has the highest average demand?",
  "What is the average demand at 5 pm?",
  "How does weather affect bike rentals?",
  "What is a good rebalancing strategy for morning peaks?",
  "What are the limitations of Linear Regression?",
];

const MODE_LABELS = {
  analytics_tool: "Dataset analytics",
  extractive: "Knowledge base · extractive answer",
  llm: "Knowledge base · language model",
  retrieval: "No answer found",
  none: "—",
};

function AnswerContent({ text }) {
  // Render "- " lines as a bullet list, the rest as paragraphs
  const lines = String(text || "").split("\n").filter((line) => line.trim() !== "");
  const bullets = [];
  const paragraphs = [];
  lines.forEach((line) => {
    if (line.startsWith("- ")) bullets.push(line.slice(2));
    else paragraphs.push(line);
  });
  return (
    <div className="answer-text">
      {paragraphs.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
      {bullets.length > 0 && (
        <ul>
          {bullets.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Assistant() {
  const sources = useFetch(() => api.sources(), []);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [asking, setAsking] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, asking]);

  const ask = async (text) => {
    const q = (text ?? question).trim();
    if (!q || asking) return;
    setQuestion("");
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setAsking(true);
    try {
      const response = await api.ask(q);
      setMessages((prev) => [...prev, { role: "assistant", response }]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: "assistant", error: err.message }]);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="AI Knowledge Assistant"
        subtitle="Ask about bicycle demand, weather effects, bike sharing operations or the CampusCycle dataset. Numeric questions are answered from the real data; other questions are answered from the knowledge base with sources."
      />

      <div className="assistant-layout">
        <section className="card chat-card">
          <div className="chat-window">
            {messages.length === 0 && (
              <div className="chat-empty">
                <h3>Ask a question to get started</h3>
                <p className="muted">Try one of these examples:</p>
                <div className="example-list">
                  {EXAMPLE_QUESTIONS.map((q) => (
                    <button key={q} className="example-chip" onClick={() => ask(q)} disabled={asking}>
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg, i) => {
              if (msg.role === "user") {
                return (
                  <div key={i} className="bubble bubble-user">
                    {msg.text}
                  </div>
                );
              }
              if (msg.error) {
                return (
                  <div key={i} className="bubble bubble-assistant bubble-error">
                    <strong>Something went wrong.</strong> {msg.error}
                  </div>
                );
              }
              const r = msg.response;
              return (
                <div key={i} className={`bubble bubble-assistant ${r.evidence_sufficient ? "" : "bubble-uncertain"}`}>
                  <div className="bubble-meta">
                    <span className={`mode-badge mode-${r.mode}`}>{MODE_LABELS[r.mode] || r.mode}</span>
                    {r.mode === "analytics_tool" && r.filters && Object.keys(r.filters).length > 0 && (
                      <span className="muted small">
                        Filters: {Object.entries(r.filters).map(([k, v]) => `${k}=${v}`).join(", ")}
                      </span>
                    )}
                  </div>
                  <AnswerContent text={r.answer} />

                  {r.mode === "analytics_tool" && r.data && (
                    <div className="mini-kpis">
                      {r.data.records !== undefined && <div><span>Records</span><strong>{formatNumber(r.data.records)}</strong></div>}
                      {r.data.total_rentals !== undefined && <div><span>Total rentals</span><strong>{formatNumber(r.data.total_rentals)}</strong></div>}
                      {r.data.average_rentals !== undefined && <div><span>Avg per hour</span><strong>{formatNumber(r.data.average_rentals)}</strong></div>}
                      {r.data.average_daily_rentals !== undefined && <div><span>Avg per day</span><strong>{formatNumber(r.data.average_daily_rentals)}</strong></div>}
                      {r.data.peak_demand_hour !== undefined && r.data.peak_demand_hour !== null && (
                        <div><span>Peak hour</span><strong>{String(r.data.peak_demand_hour).padStart(2, "0")}:00</strong></div>
                      )}
                      {r.data.highest && <div><span>Highest</span><strong>{r.data.highest.key}</strong></div>}
                      {r.data.lowest && <div><span>Lowest</span><strong>{r.data.lowest.key}</strong></div>}
                    </div>
                  )}

                  {r.sources && r.sources.length > 0 && (
                    <div className="sources">
                      <div className="sources-title">Sources</div>
                      {r.sources.map((s, j) => (
                        <div key={j} className="source-item">
                          <div className="source-title">
                            [{j + 1}] {s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> : s.title}
                          </div>
                          {s.snippet && <div className="source-snippet">{s.snippet}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {asking && (
              <div className="bubble bubble-assistant">
                <span className="typing">Searching the knowledge base…</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            className="chat-input"
            onSubmit={(e) => {
              e.preventDefault();
              ask();
            }}
          >
            <input
              type="text"
              value={question}
              maxLength={500}
              placeholder="Ask a question, e.g. How many rentals in summer on working days?"
              onChange={(e) => setQuestion(e.target.value)}
              disabled={asking}
            />
            <button type="submit" className="btn btn-primary" disabled={asking || !question.trim()}>
              {asking ? "…" : "Ask"}
            </button>
            {messages.length > 0 && (
              <button type="button" className="btn btn-ghost" onClick={() => setMessages([])} disabled={asking}>
                Clear
              </button>
            )}
          </form>
        </section>

        <aside className="card sources-panel">
          <div className="card-head">
            <h3>Knowledge base</h3>
            <p>Documents indexed in the FAISS vector store. Each answer lists the documents it used.</p>
          </div>
          {sources.loading && !sources.data && <Loading />}
          {sources.error && <ErrorBox message={sources.error} onRetry={sources.reload} />}
          {sources.data && (
            <ul className="source-list">
              {sources.data.documents.map((doc) => (
                <li key={doc.source_file}>
                  <div className="source-doc-title">
                    {doc.url ? <a href={doc.url} target="_blank" rel="noreferrer">{doc.title}</a> : doc.title}
                  </div>
                  {doc.source && <div className="muted small">{doc.source}</div>}
                </li>
              ))}
            </ul>
          )}
          <div className="how-it-works">
            <h4>How it works</h4>
            <ol>
              <li>Questions about numbers (totals, averages, peaks) go to the <strong>analytics tool</strong>, which computes them from the cleaned dataset.</li>
              <li>Other questions are embedded and the closest chunks are retrieved from FAISS.</li>
              <li>The answer is built only from the retrieved passages and always shows its sources.</li>
              <li>If the evidence is too weak, the assistant says so instead of guessing.</li>
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
