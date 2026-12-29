import useFetch from "../api/useFetch";
import { api, formatNumber } from "../api/client";
import { PageHeader, ErrorBox } from "../components/Common";

const ENDPOINTS = [
  ["GET", "/api/kpis", "Overview KPIs for the whole data or a filtered slice"],
  ["GET", "/api/insights", "Key demand insights"],
  ["GET", "/api/data", "Dataset records with filters, search, sort and pagination"],
  ["GET", "/api/analytics/grouped", "Average and total demand grouped by one dimension"],
  ["GET", "/api/analytics/heatmap", "Average demand by hour × day of week"],
  ["GET", "/api/analytics/weekly", "Daily total rentals"],
  ["GET", "/api/analytics/hours", "Working vs non-working hourly demand"],
  ["POST", "/api/predict", "Predict hourly bicycle demand"],
  ["POST", "/api/scenario", "Compare up to 10 prediction scenarios"],
  ["GET", "/api/model/metrics", "Validation metrics, features and limitations"],
  ["POST", "/api/assistant/ask", "Ask the RAG knowledge assistant"],
  ["GET", "/api/assistant/sources", "Knowledge base documents used by the assistant"],
];

const PIPELINE = [
  ["1. Data preparation", "Clean the raw Kaggle files: validate ranges and categories, check count = casual + registered, add time features (year, month, hour, day of week)."],
  ["2. EDA", "10 visualisations with Matplotlib and Seaborn and a written findings report (reports/EDA_Findings.md)."],
  ["3. Model", "Scikit-learn Linear Regression pipeline: one-hot encoding for categorical features, standard scaling for numeric features."],
  ["4. Evaluation", "Chronological 80/20 split, MAE / RMSE / R², comparison against two simple baselines, error analysis by hour."],
  ["5. Backend", "FastAPI serves KPIs, filters, charts data, predictions and the RAG assistant from the real data."],
  ["6. Dashboard", "This React + Recharts dashboard fetches everything live from the API."],
  ["7. Assistant", "LangChain text splitter + sentence-transformers embeddings + FAISS; numeric questions go to the analytics tool."],
];

export default function About() {
  const metrics = useFetch(() => api.metrics(), []);
  const m = metrics.data?.metrics;

  return (
    <div>
      <PageHeader
        title="About & Methodology"
        subtitle="What CampusCycle does, how the data is processed, how the model is evaluated and how the assistant works."
      />

      <section className="card prose">
        <h3>Project overview</h3>
        <p>
          CampusCycle is a smart bicycle demand intelligence application. It analyses two years of hourly
          bike-sharing demand (Capital Bikeshare, Washington, D.C., 2011–2012) together with weather and
          calendar information, explains the main demand patterns, predicts hourly demand for new conditions
          and answers questions about the data and bike-sharing operations.
        </p>
        <p>
          The goal is to help operators plan fleet size, station capacity and rebalancing staff around
          predictable peaks (working-day mornings and evenings), seasonal changes and weather.
        </p>
      </section>

      <section className="card prose">
        <h3>Methodology</h3>
        <ol className="pipeline">
          {PIPELINE.map(([title, text]) => (
            <li key={title}>
              <strong>{title}.</strong> {text}
            </li>
          ))}
        </ol>
      </section>

      <div className="two-col">
        <section className="card prose">
          <h3>Dataset</h3>
          <ul>
            <li><strong>Source:</strong> Kaggle “Bike Sharing Demand” competition (Capital Bikeshare trip data + weather).</li>
            <li><strong>Training data:</strong> 10,886 hourly records, 2011-01-01 to 2012-12-19.</li>
            <li><strong>Target:</strong> <code>count</code> = <code>casual</code> + <code>registered</code> rentals per hour.</li>
            <li><strong>Features:</strong> season, holiday, working day, weather, temperature, feels-like temperature, humidity, wind speed and time features (year, month, hour, day of week).</li>
            <li><strong>Quality:</strong> no missing values, no duplicates; 6,370 hours are missing from the date range and are not filled.</li>
            <li><strong>Leakage control:</strong> <code>casual</code> and <code>registered</code> are excluded from the features.</li>
          </ul>
        </section>

        <section className="card prose">
          <h3>Model evaluation</h3>
          {metrics.error && <ErrorBox message={metrics.error} onRetry={metrics.reload} />}
          {metrics.data && (
            <>
              <table className="data-table compact">
                <thead>
                  <tr><th>Model</th><th className="num">MAE</th><th className="num">RMSE</th><th className="num">R²</th></tr>
                </thead>
                <tbody>
                  <tr className="highlight">
                    <td>Linear Regression</td>
                    <td className="num">{formatNumber(m.mae)}</td>
                    <td className="num">{formatNumber(m.rmse)}</td>
                    <td className="num">{m.r2}</td>
                  </tr>
                  <tr>
                    <td>Baseline: same-hour average</td>
                    <td className="num">{formatNumber(m.baseline_hour_mae)}</td>
                    <td className="num">{formatNumber(m.baseline_hour_rmse)}</td>
                    <td className="num">{m.baseline_hour_r2 ?? "—"}</td>
                  </tr>
                  <tr>
                    <td>Baseline: training mean</td>
                    <td className="num">{formatNumber(m.baseline_mean_mae)}</td>
                    <td className="num">{formatNumber(m.baseline_mean_rmse)}</td>
                    <td className="num">{m.baseline_mean_r2 ?? "—"}</td>
                  </tr>
                </tbody>
              </table>
              <p className="muted small">
                Validation period: the last 20% of hours in time order (chronological 80/20 split). Lower MAE/RMSE is better; R² closer to 1 is better.
              </p>
              <p>
                <strong>Underfitting:</strong> Linear Regression captures the main hour and season effects but
                cannot represent sharp peak-hour spikes or interactions such as hour × working day, so the
                largest errors are at 8 AM and 5–6 PM. A non-linear model or richer features could reduce them.
              </p>
            </>
          )}
        </section>
      </div>

      <section className="card prose">
        <h3>RAG knowledge assistant</h3>
        <ul>
          <li><strong>Knowledge base:</strong> 8 markdown documents (dataset description, Capital Bikeshare system, data dictionary and methodology, demand responsive transport, factors affecting bike-sharing usage, weather and bicycle use, rebalancing operations, key findings).</li>
          <li><strong>Retrieval:</strong> LangChain <code>RecursiveCharacterTextSplitter</code> (chunk size 500, overlap 80), embeddings from <code>sentence-transformers/all-MiniLM-L6-v2</code>, FAISS vector store.</li>
          <li><strong>Grounded answers:</strong> every retrieval answer lists the sources it used. If the best match is too weak, the assistant says there is not enough evidence.</li>
          <li><strong>Analytics tool:</strong> numeric questions (totals, averages, peaks, best/worst month, season or weather) are computed with Pandas from the cleaned dataset, so the numbers never come from a language model.</li>
          <li><strong>LLM (optional):</strong> when <code>OPENAI_API_KEY</code> is configured, an OpenAI-compatible model writes the answer from the retrieved context; otherwise a grounded extractive answer is returned.</li>
        </ul>
      </section>

      <section className="card prose">
        <h3>System architecture</h3>
        <div className="architecture">
          <div className="arch-box"><strong>Data</strong><span>Kaggle CSV → cleaning → cleaned_train.csv</span></div>
          <div className="arch-arrow">→</div>
          <div className="arch-box"><strong>Model</strong><span>Scikit-learn Linear Regression pipeline (.pkl)</span></div>
          <div className="arch-arrow">→</div>
          <div className="arch-box"><strong>FastAPI backend</strong><span>Analytics · Predictions · RAG assistant</span></div>
          <div className="arch-arrow">→</div>
          <div className="arch-box"><strong>React dashboard</strong><span>Vite + React Router + Recharts</span></div>
        </div>
      </section>

      <section className="card prose">
        <h3>API endpoints used by the dashboard</h3>
        <div className="table-scroll">
          <table className="data-table compact">
            <thead>
              <tr><th>Method</th><th>Endpoint</th><th>Purpose</th></tr>
            </thead>
            <tbody>
              {ENDPOINTS.map(([method, path, purpose]) => (
                <tr key={path}>
                  <td><span className={`method method-${method.toLowerCase()}`}>{method}</span></td>
                  <td><code>{path}</code></td>
                  <td>{purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card prose">
        <h3>Project pages</h3>
        <div className="links-grid">
          <a href="https://github.com/Zafira-Gulzar/CampusCycle-Project" target="_blank" rel="noreferrer">GitHub repository</a>
          <a href="https://www.kaggle.com/competitions/bike-sharing-demand/data" target="_blank" rel="noreferrer">Kaggle dataset</a>
          <a href="https://capitalbikeshare.com/" target="_blank" rel="noreferrer">Capital Bikeshare</a>
        </div>
      </section>
    </div>
  );
}
