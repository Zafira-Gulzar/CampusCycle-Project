import { Link } from "react-router-dom";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  BarChart, Bar, Cell,
} from "recharts";
import useFetch from "../api/useFetch";
import { api, formatNumber } from "../api/client";
import { KpiCard, ChartCard, Loading, ErrorBox, PageHeader } from "../components/Common";

const COLORS = {
  primary: "#0f766e",
  accent: "#d97706",
  blue: "#2563eb",
  grid: "#e5e7eb",
  text: "#64748b",
};

function TrendTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="chart-tooltip">
      <div className="tooltip-label">{label}</div>
      <div>Total rentals: <strong>{formatNumber(payload[0].value)}</strong></div>
    </div>
  );
}

function HourTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="chart-tooltip">
      <div className="tooltip-label">Hour {String(label).padStart(2, "0")}:00</div>
      <div>Average rentals: <strong>{formatNumber(payload[0].value)}</strong></div>
    </div>
  );
}

export default function Overview() {
  const kpis = useFetch(() => api.kpis(), []);
  const trend = useFetch(() => api.weekly(), []);
  const hours = useFetch(() => api.grouped("hour"), []);

  const k = kpis.data;
  const trendSeries = trend.data?.series || [];
  const hourSeries = (hours.data?.groups || []).map((g) => ({
    hour: g.key,
    label: `${String(g.key).padStart(2, "0")}:00`,
    average: g.average_demand,
  }));
  const peakHour = k?.peak_demand_hour;
  const maxHourAverage = Math.max(...hourSeries.map((h) => h.average), 0);

  return (
    <div>
      <PageHeader
        title="Overview"
        subtitle="Hourly bicycle rental demand across the whole dataset (10,886 hourly records, 2011–2012)."
      />

      {kpis.loading && !k && <Loading />}
      {kpis.error && <ErrorBox message={kpis.error} onRetry={kpis.reload} />}

      {k && (
        <>
          <div className="kpi-grid">
            <KpiCard label="Total rentals" value={formatNumber(k.total_rentals)} hint={`${formatNumber(k.records)} hourly records`} />
            <KpiCard label="Average rentals per hour" value={formatNumber(k.average_rentals)} hint={`${formatNumber(k.average_daily_rentals)} per day on average`} />
            <KpiCard label="Peak hour" value={k.peak_demand_hour !== null ? `${String(k.peak_demand_hour).padStart(2, "0")}:00` : "—"} hint={`${formatNumber(k.peak_hour_average_demand)} rentals on average`} />
            <KpiCard label="Busiest day" value={k.peak_date || "—"} hint={`${formatNumber(k.peak_day_rentals)} rentals`} />
          </div>
          <p className="muted small">
            Data period: {k.date_start} to {k.date_end}. Use the filters on the{" "}
            <Link to="/explore">Explore Data</Link> page to slice the data.
          </p>
        </>
      )}

      <div className="chart-grid">
        <ChartCard
          title="Daily total rentals over time"
          subtitle="Each point is the total of all hourly records on that day. Days without any recorded hours are not shown."
          height={300}
        >
          {trend.loading && !trend.data && <Loading />}
          {trend.error && <ErrorBox message={trend.error} onRetry={trend.reload} />}
          {trend.data && (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={COLORS.primary} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={COLORS.primary} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={60} />
                <YAxis tick={{ fontSize: 11 }} width={55} />
                <Tooltip content={<TrendTooltip />} />
                <Area type="monotone" dataKey="total_rentals" stroke={COLORS.primary} strokeWidth={1.5} fill="url(#trendFill)" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          title="Average demand by hour of day"
          subtitle="Demand rises in the morning, dips in the afternoon and peaks at 5 PM."
          height={300}
        >
          {hours.loading && !hours.data && <Loading />}
          {hours.error && <ErrorBox message={hours.error} onRetry={hours.reload} />}
          {hours.data && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
                <XAxis dataKey="hour" tick={{ fontSize: 11 }} interval={2} tickFormatter={(h) => String(h).padStart(2, "0")} />
                <YAxis tick={{ fontSize: 11 }} width={55} />
                <Tooltip content={<HourTooltip />} />
                <Bar dataKey="average" radius={[3, 3, 0, 0]}>
                  {hourSeries.map((entry) => (
                    <Cell
                      key={entry.hour}
                      fill={Number(entry.hour) === peakHour ? COLORS.accent : COLORS.primary}
                      fillOpacity={0.45 + 0.55 * (entry.average / (maxHourAverage || 1))}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>
    </div>
  );
}
