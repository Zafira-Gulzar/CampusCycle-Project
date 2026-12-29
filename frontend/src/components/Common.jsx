// Shared UI building blocks: status messages, cards, KPI cards, filter bar, chart card.

export function Loading({ text = "Loading…" }) {
  return <div className="state state-loading">{text}</div>;
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div className="state state-error" role="alert">
      <strong>Could not load data.</strong> {message}
      {onRetry && (
        <button className="btn btn-small" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function PageHeader({ title, subtitle }) {
  return (
    <header className="page-header">
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
    </header>
  );
}

export function KpiCard({ label, value, hint }) {
  return (
    <div className="kpi-card">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {hint && <div className="kpi-hint">{hint}</div>}
    </div>
  );
}

export function ChartCard({ title, subtitle, children, height, autoHeight }) {
  return (
    <section className="card chart-card">
      <div className="card-head">
        <h3>{title}</h3>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <div
        className={autoHeight ? "chart-body auto" : "chart-body"}
        style={height ? { height } : undefined}
      >
        {children}
      </div>
    </section>
  );
}

// Shared filter state: empty string means "all".
export const EMPTY_FILTERS = {
  year: "",
  season: "",
  month: "",
  weather: "",
  workingday: "",
  dayofweek: "",
  hour: "",
  start_date: "",
  end_date: "",
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const SEASONS = ["Spring", "Summer", "Fall", "Winter"];
const WEATHERS = ["Clear / few clouds", "Mist / cloudy", "Light rain / snow", "Heavy rain / snow"];

function Select({ label, value, onChange, children }) {
  return (
    <label className="filter-field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  );
}

// Filter bar used on Overview and Explore Data pages.
export function FilterBar({ filters, onChange, show = {} }) {
  const set = (key) => (value) => onChange({ ...filters, [key]: value });
  const visible = {
    year: true, season: true, month: true, weather: true,
    workingday: true, dayofweek: false, hour: false, dates: false,
    ...show,
  };
  const hasActive = Object.values(filters).some((value) => value !== "");

  return (
    <div className="filter-bar">
      {visible.year && (
        <Select label="Year" value={filters.year} onChange={set("year")}>
          <option value="">All years</option>
          <option value="2011">2011</option>
          <option value="2012">2012</option>
        </Select>
      )}
      {visible.season && (
        <Select label="Season" value={filters.season} onChange={set("season")}>
          <option value="">All seasons</option>
          {SEASONS.map((name, i) => (
            <option key={name} value={i + 1}>{name}</option>
          ))}
        </Select>
      )}
      {visible.month && (
        <Select label="Month" value={filters.month} onChange={set("month")}>
          <option value="">All months</option>
          {MONTHS.map((name, i) => (
            <option key={name} value={i + 1}>{name}</option>
          ))}
        </Select>
      )}
      {visible.weather && (
        <Select label="Weather" value={filters.weather} onChange={set("weather")}>
          <option value="">All weather</option>
          {WEATHERS.map((name, i) => (
            <option key={name} value={i + 1}>{name}</option>
          ))}
        </Select>
      )}
      {visible.workingday && (
        <Select label="Day type" value={filters.workingday} onChange={set("workingday")}>
          <option value="">All days</option>
          <option value="1">Working day</option>
          <option value="0">Non-working day</option>
        </Select>
      )}
      {visible.dayofweek && (
        <Select label="Day of week" value={filters.dayofweek} onChange={set("dayofweek")}>
          <option value="">All days</option>
          {DAYS.map((name, i) => (
            <option key={name} value={i}>{name}</option>
          ))}
        </Select>
      )}
      {visible.hour && (
        <Select label="Hour" value={filters.hour} onChange={set("hour")}>
          <option value="">All hours</option>
          {Array.from({ length: 24 }, (_, h) => (
            <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>
          ))}
        </Select>
      )}
      {visible.dates && (
        <>
          <label className="filter-field">
            <span>From date</span>
            <input type="date" value={filters.start_date} onChange={(e) => set("start_date")(e.target.value)} />
          </label>
          <label className="filter-field">
            <span>To date</span>
            <input type="date" value={filters.end_date} onChange={(e) => set("end_date")(e.target.value)} />
          </label>
        </>
      )}
      <button
        className="btn btn-small btn-ghost"
        onClick={() => onChange({ ...EMPTY_FILTERS })}
        disabled={!hasActive}
        title="Clear all filters"
      >
        Reset filters
      </button>
    </div>
  );
}

// Tiny inline error for forms
export function FieldError({ children }) {
  if (!children) return null;
  return <div className="field-error">{children}</div>;
}
