import { useState } from "react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, LabelList,
} from "recharts";
import useFetch from "../api/useFetch";
import {
  api, formatNumber, DEFAULT_PREDICTION, SEASON_LABELS, WEATHER_LABELS, MONTH_LABELS, DAY_LABELS,
} from "../api/client";
import { ChartCard, Loading, ErrorBox, PageHeader, FieldError } from "../components/Common";

// Field definitions for the prediction form
const FIELDS = [
  { key: "season", label: "Season", type: "select", options: [1, 2, 3, 4].map((v) => [v, SEASON_LABELS[v]]) },
  { key: "weather", label: "Weather", type: "select", options: [1, 2, 3, 4].map((v) => [v, WEATHER_LABELS[v]]) },
  { key: "month", label: "Month", type: "select", options: MONTH_LABELS.map((m, i) => [i + 1, m]) },
  { key: "dayofweek", label: "Day of week", type: "select", options: DAY_LABELS.map((d, i) => [i, d]) },
  { key: "hour", label: "Hour (0–23)", type: "number", min: 0, max: 23 },
  { key: "year", label: "Year", type: "select", options: [[2011, "2011"], [2012, "2012"]] },
  { key: "holiday", label: "Holiday", type: "select", options: [[0, "No"], [1, "Yes"]] },
  { key: "workingday", label: "Working day", type: "select", options: [[0, "No"], [1, "Yes"]] },
  { key: "temp", label: "Temperature (°C)", type: "number", min: 0, max: 50, step: 0.1 },
  { key: "atemp", label: "Feels like (°C)", type: "number", min: 0, max: 50, step: 0.1 },
  { key: "humidity", label: "Humidity (%)", type: "number", min: 0, max: 100 },
  { key: "windspeed", label: "Wind speed", type: "number", min: 0, max: 100, step: 0.1 },
];

function ScenarioFields({ value, onChange, index, removable, onRemove }) {
  const set = (key) => (raw) => {
    const numeric = raw === "" ? "" : Number(raw);
    onChange({ ...value, [key]: numeric });
  };
  return (
    <div className="scenario-box">
      <div className="scenario-head">
        <strong>Scenario {index + 1}</strong>
        {removable && (
          <button className="btn btn-small btn-ghost" onClick={onRemove} title="Remove scenario">
            Remove
          </button>
        )}
      </div>
      <div className="form-grid">
        {FIELDS.map((field) => (
          <label key={field.key} className="form-field">
            <span>{field.label}</span>
            {field.type === "select" ? (
              <select value={value[field.key]} onChange={(e) => set(field.key)(e.target.value)}>
                {field.options.map(([v, label]) => (
                  <option key={v} value={v}>{label}</option>
                ))}
              </select>
            ) : (
              <input
                type="number"
                min={field.min}
                max={field.max}
                step={field.step || 1}
                value={value[field.key]}
                onChange={(e) => set(field.key)(e.target.value)}
              />
            )}
          </label>
        ))}
      </div>
    </div>
  );
}

export default function Predictions() {
  const metrics = useFetch(() => api.metrics(), []);

  // Single prediction form
  const [form, setForm] = useState({ ...DEFAULT_PREDICTION });
  const [result, setResult] = useState(null);
  const [formError, setFormError] = useState("");
  const [predicting, setPredicting] = useState(false);

  // Scenario simulator
  const [scenarios, setScenarios] = useState([
    { ...DEFAULT_PREDICTION },
    { ...DEFAULT_PREDICTION, weather: 3, temp: 12, atemp: 13, humidity: 85 },
  ]);
  const [scenarioResults, setScenarioResults] = useState(null);
  const [scenarioError, setScenarioError] = useState("");
  const [comparing, setComparing] = useState(false);

  const updateForm = (key, value) => {
    setForm({ ...form, [key]: value });
    setResult(null);
  };

  const runPrediction = async (e) => {
    e.preventDefault();
    setFormError("");
    if (Object.values(form).some((v) => v === "" || Number.isNaN(v))) {
      setFormError("Please fill in every field with a valid number.");
      return;
    }
    if (form.holiday === 1 && form.workingday === 1) {
      setFormError("A day cannot be both a holiday and a working day. Set one of them to No.");
      return;
    }
    setPredicting(true);
    try {
      const response = await api.predict(form);
      setResult(response);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setPredicting(false);
    }
  };

  const runComparison = async () => {
    setScenarioError("");
    const invalid = scenarios.some((s) => Object.values(s).some((v) => v === "" || Number.isNaN(v)));
    if (invalid) {
      setScenarioError("Please fill in every field with a valid number.");
      return;
    }
    if (scenarios.some((s) => s.holiday === 1 && s.workingday === 1)) {
      setScenarioError("A day cannot be both a holiday and a working day. Set one of them to No.");
      return;
    }
    setComparing(true);
    try {
      const response = await api.scenario(scenarios);
      setScenarioResults(response);
    } catch (err) {
      setScenarioError(err.message);
    } finally {
      setComparing(false);
    }
  };

  const m = metrics.data?.metrics;
  const chartData = (scenarioResults?.scenarios || []).map((s, i) => ({
    name: `Scenario ${i + 1}`,
    demand: s.predicted_demand,
    difference: s.difference_from_first,
  }));

  return (
    <div>
      <PageHeader
        title="Predictions"
        subtitle="Estimate hourly bicycle demand with the trained Linear Regression model and compare what-if scenarios."
      />

      {metrics.data && (
        <div className="metrics-strip">
          <div><span>Model</span><strong>{metrics.data.model}</strong></div>
          <div><span>Validation MAE</span><strong>{formatNumber(m.mae)}</strong></div>
          <div><span>Validation RMSE</span><strong>{formatNumber(m.rmse)}</strong></div>
          <div><span>R²</span><strong>{m.r2}</strong></div>
          <div><span>Split</span><strong>{metrics.data.split}</strong></div>
        </div>
      )}

      <div className="predict-grid">
        <section className="card">
          <div className="card-head">
            <h3>Single prediction</h3>
            <p>Enter the time and weather conditions to get an hourly demand estimate.</p>
          </div>
          <form onSubmit={runPrediction}>
            <div className="form-grid">
              {FIELDS.map((field) => (
                <label key={field.key} className="form-field">
                  <span>{field.label}</span>
                  {field.type === "select" ? (
                    <select value={form[field.key]} onChange={(e) => updateForm(field.key, Number(e.target.value))}>
                      {field.options.map(([v, label]) => (
                        <option key={v} value={v}>{label}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="number"
                      min={field.min}
                      max={field.max}
                      step={field.step || 1}
                      value={form[field.key]}
                      onChange={(e) => updateForm(field.key, e.target.value === "" ? "" : Number(e.target.value))}
                    />
                  )}
                </label>
              ))}
            </div>
            <FieldError>{formError}</FieldError>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={predicting}>
                {predicting ? "Predicting…" : "Predict demand"}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => { setForm({ ...DEFAULT_PREDICTION }); setResult(null); setFormError(""); }}>
                Reset to default
              </button>
            </div>
          </form>
        </section>

        <section className="card result-card">
          <div className="card-head">
            <h3>Prediction result</h3>
            <p>The model estimate for the selected conditions.</p>
          </div>
          {!result && !predicting && (
            <div className="state">Fill in the form and click <strong>Predict demand</strong> to see the estimate.</div>
          )}
          {predicting && <Loading text="Running the model…" />}
          {result && (
            <div className="result-body">
              <div className="result-value">{formatNumber(result.predicted_demand)}</div>
              <div className="result-unit">estimated rentals in this hour</div>
              <div className="result-meta">
                <span>{SEASON_LABELS[form.season]} · {MONTH_LABELS[form.month - 1]} · {DAY_LABELS[form.dayofweek]} · {String(form.hour).padStart(2, "0")}:00</span>
                <span>{WEATHER_LABELS[form.weather]} · {form.temp}°C · humidity {form.humidity}%</span>
              </div>
              <p className="muted small">{result.note}</p>
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <h3>Scenario simulator</h3>
          <p>Compare up to 10 what-if scenarios side by side. Each scenario has the same fields as the prediction form; the first scenario is the reference for the difference.</p>
        </div>
        {scenarios.map((scenario, i) => (
          <ScenarioFields
            key={i}
            index={i}
            value={scenario}
            removable={scenarios.length > 1}
            onChange={(next) => { setScenarios(scenarios.map((s, j) => (j === i ? next : s))); setScenarioResults(null); }}
            onRemove={() => { setScenarios(scenarios.filter((_, j) => j !== i)); setScenarioResults(null); }}
          />
        ))}
        <FieldError>{scenarioError}</FieldError>
        <div className="form-actions">
          <button className="btn btn-primary" onClick={runComparison} disabled={comparing}>
            {comparing ? "Comparing…" : "Compare scenarios"}
          </button>
          <button
            className="btn"
            disabled={scenarios.length >= 10}
            onClick={() => { setScenarios([...scenarios, { ...DEFAULT_PREDICTION }]); setScenarioResults(null); }}
          >
            + Add scenario
          </button>
        </div>

        {scenarioResults && (
          <div className="scenario-results">
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Scenario</th>
                    <th>Conditions</th>
                    <th className="num">Predicted demand</th>
                    <th className="num">Difference from scenario 1</th>
                  </tr>
                </thead>
                <tbody>
                  {scenarioResults.scenarios.map((s, i) => (
                    <tr key={i}>
                      <td>Scenario {i + 1}</td>
                      <td>
                        {SEASON_LABELS[s.input.season]} · {MONTH_LABELS[s.input.month - 1]} · {DAY_LABELS[s.input.dayofweek]} · {String(s.input.hour).padStart(2, "0")}:00 · {WEATHER_LABELS[s.input.weather]} · {s.input.temp}°C
                      </td>
                      <td className="num strong">{formatNumber(s.predicted_demand)}</td>
                      <td className={`num ${s.difference_from_first > 0 ? "up" : s.difference_from_first < 0 ? "down" : ""}`}>
                        {s.difference_from_first > 0 ? "+" : ""}{formatNumber(s.difference_from_first)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ChartCard title="Predicted demand by scenario" height={260}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 20, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 11 }} width={55} />
                  <Tooltip formatter={(v) => [formatNumber(v), "Predicted demand"]} />
                  <Bar dataKey="demand" radius={[3, 3, 0, 0]} barSize={70}>
                    <LabelList dataKey="demand" position="top" formatter={(v) => formatNumber(v)} style={{ fontSize: 12 }} />
                    {chartData.map((entry, i) => (
                      <Cell key={i} fill={i === 0 ? "#0f766e" : "#2563eb"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <p className="muted small">{scenarioResults.note}</p>
          </div>
        )}
      </section>

      {metrics.data && (
        <section className="card prose">
          <h3>How to read these predictions</h3>
          <ul>
            <li>The model is a <strong>Linear Regression</strong> trained on the first 80% of hours and validated on the last 20% in chronological order (MAE {formatNumber(m.mae)}, RMSE {formatNumber(m.rmse)}, R² {m.r2}).</li>
            <li>Simple baselines are beaten: predicting the training mean gives MAE {formatNumber(m.baseline_mean_mae)} and predicting the same-hour average gives MAE {formatNumber(m.baseline_hour_mae)}.</li>
            <li>Errors are largest at the commuting peaks (8 AM and 5–6 PM), because a linear model underfits sharp spikes.</li>
            <li>Predictions are planning estimates, not a live operational forecast.</li>
          </ul>
          <p className="muted small">Known limitations of the model:</p>
          <ul>
            {metrics.data.limitations.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
