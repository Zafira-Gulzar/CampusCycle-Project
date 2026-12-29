import { useMemo, useState } from "react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  LineChart, Line, Cell,
} from "recharts";
import useFetch from "../api/useFetch";
import { api, formatNumber, labelFor, DAY_SHORT, SEASON_LABELS, WEATHER_LABELS } from "../api/client";
import { KpiCard, ChartCard, FilterBar, EMPTY_FILTERS, Loading, ErrorBox, PageHeader } from "../components/Common";

const GROUP_OPTIONS = [
  { value: "hour", label: "Hour of day" },
  { value: "month", label: "Month" },
  { value: "season", label: "Season" },
  { value: "weather", label: "Weather" },
  { value: "dayofweek", label: "Day of week" },
  { value: "workingday", label: "Day type" },
  { value: "year", label: "Year" },
];

const SORT_COLUMNS = [
  { value: "datetime", label: "Date & time" },
  { value: "count", label: "Total rentals" },
  { value: "temp", label: "Temperature" },
  { value: "humidity", label: "Humidity" },
  { value: "hour", label: "Hour" },
  { value: "windspeed", label: "Wind speed" },
];

const PAGE_SIZE = 25;

function heatColor(value, max) {
  if (value === null || value === undefined || max === 0) return "#f1f5f9";
  // light teal to dark teal
  const ratio = Math.min(1, value / max);
  const light = [224, 242, 241];
  const dark = [15, 118, 110];
  const c = light.map((l, i) => Math.round(l + (dark[i] - l) * ratio));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

export default function Explore() {
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS });
  const [groupBy, setGroupBy] = useState("hour");
  const [search, setSearch] = useState("");
  const [searchText, setSearchText] = useState("");
  const [sortBy, setSortBy] = useState("datetime");
  const [sortOrder, setSortOrder] = useState("asc");
  const [page, setPage] = useState(0);

  // Filters sent to the API (empty strings are dropped)
  const activeFilters = useMemo(() => {
    const result = {};
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== "") result[key] = value;
    });
    return result;
  }, [filters]);

  const kpis = useFetch(() => api.kpis(activeFilters), [activeFilters]);
  const grouped = useFetch(() => api.grouped(groupBy, activeFilters), [groupBy, activeFilters]);
  const heatmap = useFetch(() => api.heatmap({ season: filters.season, workingday: filters.workingday }), [filters.season, filters.workingday]);
  const table = useFetch(
    () =>
      api.data({
        ...activeFilters,
        search: searchText,
        sort_by: sortBy,
        sort_order: sortOrder,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      }),
    [activeFilters, searchText, sortBy, sortOrder, page]
  );

  const updateFilters = (next) => {
    setFilters(next);
    setPage(0);
  };

  const groups = grouped.data?.groups || [];
  const chartData = groups.map((g) => ({
    ...g,
    chartLabel: groupBy === "month" || groupBy === "hour" ? labelFor(groupBy, g.key) : g.label,
  }));
  const isTimeSeries = groupBy === "month" || groupBy === "hour" || groupBy === "year" || groupBy === "dayofweek";

  const rows = heatmap.data?.rows || [];
  const maxHeat = Math.max(
    ...rows.flatMap((r) => DAY_SHORT.map((d) => (r[d] === null || r[d] === undefined ? 0 : Number(r[d])))),
    0
  );

  const totalMatching = table.data?.total_matching_records ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalMatching / PAGE_SIZE));
  const records = table.data?.data || [];

  return (
    <div>
      <PageHeader
        title="Explore Data"
        subtitle="Filter the dataset, compare demand across dimensions and browse individual hourly records."
      />

      <div className="card">
        <div className="card-head">
          <h3>Filters</h3>
          <p>All filters apply to the KPIs, the grouped chart and the records table.</p>
        </div>
        <FilterBar filters={filters} onChange={updateFilters} show={{ dayofweek: true, hour: true, dates: true }} />
      </div>

      {kpis.loading && !kpis.data && <Loading />}
      {kpis.error && <ErrorBox message={kpis.error} onRetry={kpis.reload} />}
      {kpis.data && (
        <div className="kpi-grid">
          <KpiCard label="Records" value={formatNumber(kpis.data.records)} hint={`${kpis.data.date_start || "—"} to ${kpis.data.date_end || "—"}`} />
          <KpiCard label="Total rentals" value={formatNumber(kpis.data.total_rentals)} hint="Sum of hourly counts" />
          <KpiCard label="Average per hour" value={formatNumber(kpis.data.average_rentals)} hint={`${formatNumber(kpis.data.average_daily_rentals)} per day`} />
          <KpiCard
            label="Peak hour"
            value={kpis.data.peak_demand_hour !== null ? `${String(kpis.data.peak_demand_hour).padStart(2, "0")}:00` : "—"}
            hint={kpis.data.records > 0 ? `${formatNumber(kpis.data.peak_hour_average_demand)} rentals on average` : "No records"}
          />
        </div>
      )}

      <div className="chart-grid">
        <ChartCard title="Demand by dimension" subtitle="Average rentals per hour for each group." height={320}>
          <div className="inline-control">
            <label>
              Group by{" "}
              <select value={groupBy} onChange={(e) => setGroupBy(e.target.value)}>
                {GROUP_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
          </div>
          {grouped.loading && !grouped.data && <Loading />}
          {grouped.error && <ErrorBox message={grouped.error} onRetry={grouped.reload} />}
          {grouped.data && chartData.length === 0 && <div className="state">No records match these filters.</div>}
          {grouped.data && chartData.length > 0 && (
            <ResponsiveContainer width="100%" height="85%">
              {isTimeSeries ? (
                <LineChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="chartLabel" tick={{ fontSize: 11 }} interval={groupBy === "hour" ? 1 : 0} />
                  <YAxis tick={{ fontSize: 11 }} width={55} />
                  <Tooltip formatter={(value) => [formatNumber(value), "Average demand"]} />
                  <Line type="monotone" dataKey="average_demand" stroke="#0f766e" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              ) : (
                <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="chartLabel" tick={{ fontSize: 11 }} interval={0} angle={groupBy === "weather" ? -10 : 0} height={groupBy === "weather" ? 50 : 30} />
                  <YAxis tick={{ fontSize: 11 }} width={55} />
                  <Tooltip formatter={(value) => [formatNumber(value), "Average demand"]} />
                  <Bar dataKey="average_demand" radius={[3, 3, 0, 0]}>
                    {chartData.map((entry) => (
                      <Cell key={entry.key} fill="#0f766e" fillOpacity={0.85} />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Group summary" subtitle="Exact values for the current filters." autoHeight>
          {grouped.data && (
            <div className="table-scroll tall">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{GROUP_OPTIONS.find((o) => o.value === groupBy)?.label}</th>
                    <th className="num">Avg demand</th>
                    <th className="num">Total rentals</th>
                    <th className="num">Records</th>
                  </tr>
                </thead>
                <tbody>
                  {chartData.map((g) => (
                    <tr key={g.key}>
                      <td>{g.chartLabel}</td>
                      <td className="num">{formatNumber(g.average_demand)}</td>
                      <td className="num">{formatNumber(g.total_rentals)}</td>
                      <td className="num">{formatNumber(g.records)}</td>
                    </tr>
                  ))}
                  {chartData.length === 0 && (
                    <tr><td colSpan={4} className="muted">No data</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </ChartCard>
      </div>

      <ChartCard
        title="Demand heatmap: hour × day of week"
        subtitle={`Average rentals per hour. ${filters.season ? `Season: ${SEASON_LABELS[filters.season]}. ` : ""}${filters.workingday !== "" ? `Day type: ${filters.workingday === "1" ? "working day" : "non-working day"}.` : ""} Darker cells mean higher demand.`}
        autoHeight
      >
        {heatmap.loading && !heatmap.data && <Loading />}
        {heatmap.error && <ErrorBox message={heatmap.error} onRetry={heatmap.reload} />}
        {heatmap.data && (
          <div className="heatmap-wrap">
            <table className="heatmap">
              <thead>
                <tr>
                  <th>Hour</th>
                  {DAY_SHORT.map((d) => (
                    <th key={d}>{d}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.hour}>
                    <th>{String(row.hour).padStart(2, "0")}:00</th>
                    {DAY_SHORT.map((d) => {
                      const raw = row[d];
                      const value = raw === null || raw === undefined || raw === "" ? null : Number(raw);
                      const dark = value !== null && maxHeat > 0 && value / maxHeat > 0.55;
                      return (
                        <td
                          key={d}
                          style={{ backgroundColor: heatColor(value, maxHeat), color: dark ? "#ffffff" : "#0f172a" }}
                          title={value === null ? "No data" : `${value.toFixed(2)} rentals on average`}
                        >
                          {value === null ? "" : Math.round(value)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>

      <section className="card">
        <div className="card-head">
          <h3>Dataset records</h3>
          <p>Search by date, sort any column and browse the hourly records.</p>
        </div>
        <div className="table-controls">
          <form
            className="search-form"
            onSubmit={(e) => {
              e.preventDefault();
              setSearchText(search.trim());
              setPage(0);
            }}
          >
            <input
              type="text"
              placeholder="Search date, e.g. 2012-06 or 2012-06-08 17"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button type="submit" className="btn">Search</button>
            {searchText && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setSearch("");
                  setSearchText("");
                  setPage(0);
                }}
              >
                Clear
              </button>
            )}
          </form>
          <label className="inline-control">
            Sort by{" "}
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(0);
              }}
            >
              {SORT_COLUMNS.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </label>
          <button
            className="btn btn-ghost btn-small"
            onClick={() => {
              setSortOrder(sortOrder === "asc" ? "desc" : "asc");
              setPage(0);
            }}
            title="Toggle sort direction"
          >
            {sortOrder === "asc" ? "Ascending ↑" : "Descending ↓"}
          </button>
        </div>

        {table.error && <ErrorBox message={table.error} onRetry={table.reload} />}
        {table.loading && !table.data && <Loading />}
        {table.data && (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date &amp; time</th>
                    <th className="num">Total</th>
                    <th className="num">Casual</th>
                    <th className="num">Registered</th>
                    <th className="num">Temp °C</th>
                    <th className="num">Humidity %</th>
                    <th className="num">Wind</th>
                    <th>Season</th>
                    <th>Weather</th>
                    <th>Day type</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => (
                    <tr key={r.datetime}>
                      <td>{String(r.datetime).replace("T", " ").slice(0, 16)}</td>
                      <td className="num strong">{r.count}</td>
                      <td className="num">{r.casual}</td>
                      <td className="num">{r.registered}</td>
                      <td className="num">{r.temp}</td>
                      <td className="num">{r.humidity}</td>
                      <td className="num">{r.windspeed}</td>
                      <td>{SEASON_LABELS[r.season]}</td>
                      <td>{WEATHER_LABELS[r.weather]}</td>
                      <td>{r.workingday === 1 ? "Working" : "Non-working"}</td>
                    </tr>
                  ))}
                  {records.length === 0 && (
                    <tr><td colSpan={10} className="muted">No records match the current filters.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="pagination">
              <span className="muted small">
                Showing {totalMatching === 0 ? 0 : page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, totalMatching)} of{" "}
                {formatNumber(totalMatching)} records
              </span>
              <div className="pagination-buttons">
                <button className="btn btn-small" disabled={page === 0} onClick={() => setPage(page - 1)}>
                  ← Previous
                </button>
                <span className="small">Page {page + 1} of {totalPages}</span>
                <button className="btn btn-small" disabled={page + 1 >= totalPages} onClick={() => setPage(page + 1)}>
                  Next →
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
