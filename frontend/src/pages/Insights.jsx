import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  LineChart, Line, Cell,
} from "recharts";
import useFetch from "../api/useFetch";
import { api, formatNumber, MONTH_LABELS, SEASON_LABELS, DAY_LABELS } from "../api/client";
import { ChartCard, Loading, ErrorBox, PageHeader } from "../components/Common";

const PRIMARY = "#0f766e";
const ACCENT = "#d97706";
const BLUE = "#2563eb";

function withLabels(groups, dimension) {
  return (groups || []).map((g) => ({
    ...g,
    name: dimension === "month" ? MONTH_LABELS[Number(g.key) - 1] : dimension === "hour" ? `${String(g.key).padStart(2, "0")}:00` : g.label,
  }));
}

export default function Insights() {
  const insights = useFetch(() => api.insights(), []);
  const hourly = useFetch(() => api.grouped("hour"), []);
  const monthly = useFetch(() => api.grouped("month"), []);
  const seasonal = useFetch(() => api.grouped("season"), []);
  const weather = useFetch(() => api.grouped("weather"), []);
  const yearly = useFetch(() => api.grouped("year"), []);
  const weekly = useFetch(() => api.weekly(), []);
  const hours = useFetch(() => api.hours(), []);

  const ins = insights.data;
  const hourSeries = withLabels(hourly.data?.groups, "hour");
  const monthSeries = withLabels(monthly.data?.groups, "month");
  const seasonSeries = withLabels(seasonal.data?.groups, "season");
  const weatherSeries = withLabels(weather.data?.groups, "weather");
  const yearSeries = withLabels(yearly.data?.groups, "year");
  const dayOfWeek = DAY_LABELS.map((name, i) => {
    const working = hours.data?.workingday?.[i] ?? 0;
    const nonWorking = hours.data?.non_workingday?.[i] ?? 0;
    return { name: name.slice(0, 3), workingday: working, non_workingday: nonWorking };
  });

  const peakHour = ins?.peak_demand_hour;
  const lowestHour = ins?.lowest_demand_hour;

  return (
    <div>
      <PageHeader
        title="EDA & Insights"
        subtitle="Key patterns in bicycle demand by hour, day type, month, season and weather."
      />

      {insights.error && <ErrorBox message={insights.error} onRetry={insights.reload} />}

      {ins && (
        <div className="insight-grid">
          <div className="insight-card">
            <div className="insight-icon">⏰</div>
            <div>
              <div className="insight-title">Peak hour: {String(ins.peak_demand_hour).padStart(2, "0")}:00</div>
              <p>Average {formatNumber(ins.peak_hour_average_demand)} rentals per hour. The quietest hour is {String(ins.lowest_demand_hour).padStart(2, "0")}:00 with {formatNumber(ins.lowest_hour_average_demand)}.</p>
            </div>
          </div>
          <div className="insight-card">
            <div className="insight-icon">📅</div>
            <div>
              <div className="insight-title">Peak month: {MONTH_LABELS[ins.peak_demand_month - 1]}</div>
              <p>Average {formatNumber(ins.peak_month_average_demand)} rentals per hour. The lowest month is {MONTH_LABELS[ins.lowest_demand_month - 1]} with {formatNumber(ins.lowest_month_average_demand)}.</p>
            </div>
          </div>
          <div className="insight-card">
            <div className="insight-icon">🌤️</div>
            <div>
              <div className="insight-title">Weather matters</div>
              <p>{ins.best_weather} averages {formatNumber(ins.best_weather_average_demand)} rentals per hour, against {formatNumber(ins.worst_weather_average_demand)} for {ins.worst_weather.toLowerCase()}.</p>
            </div>
          </div>
          <div className="insight-card">
            <div className="insight-icon">🏆</div>
            <div>
              <div className="insight-title">Busiest day: {ins.busiest_day}</div>
              <p>{formatNumber(ins.busiest_day_rentals)} rentals in one day. The strongest season is {ins.best_season} ({formatNumber(ins.best_season_average_demand)} rentals per hour on average).</p>
            </div>
          </div>
        </div>
      )}

      <div className="chart-grid">
        <ChartCard title="1. Average demand by hour of day" subtitle="All days combined. Demand peaks at 5 PM and is lowest at 4 AM." height={300}>
          {hourly.error && <ErrorBox message={hourly.error} onRetry={hourly.reload} />}
          {hourly.data && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={2} />
                <YAxis tick={{ fontSize: 11 }} width={55} />
                <Tooltip formatter={(v) => [formatNumber(v), "Average rentals"]} />
                <Bar dataKey="average_demand" radius={[3, 3, 0, 0]}>
                  {hourSeries.map((entry) => (
                    <Cell key={entry.key} fill={Number(entry.key) === peakHour ? ACCENT : Number(entry.key) === lowestHour ? "#94a3b8" : PRIMARY} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="2. Working days vs non-working days" subtitle="Two commuting peaks on working days (8 AM and 5 PM); one afternoon hump on non-working days." height={300}>
          {hours.error && <ErrorBox message={hours.error} onRetry={hours.reload} />}
          {hours.data && (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={hours.data.hours.map((h, i) => ({ hour: `${String(h).padStart(2, "0")}:00`, workingday: hours.data.workingday[i], non_workingday: hours.data.non_workingday[i] }))} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="hour" tick={{ fontSize: 11 }} interval={2} />
                <YAxis tick={{ fontSize: 11 }} width={55} />
                <Tooltip formatter={(v, name) => [formatNumber(v), name === "workingday" ? "Working day" : "Non-working day"]} />
                <Legend formatter={(v) => (v === "workingday" ? "Working day" : "Non-working day")} />
                <Line type="monotone" dataKey="workingday" stroke={PRIMARY} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="non_workingday" stroke={ACCENT} strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="3. Average demand by month" subtitle="June and July are the strongest months; January is the weakest." height={300}>
          {monthly.error && <ErrorBox message={monthly.error} onRetry={monthly.reload} />}
          {monthly.data && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} tickFormatter={(v) => v.slice(0, 3)} interval={0} />
                <YAxis tick={{ fontSize: 11 }} width={55} />
                <Tooltip formatter={(v) => [formatNumber(v), "Average rentals"]} />
                <Bar dataKey="average_demand" fill={BLUE} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="4. Average demand by season" subtitle="Fall and Summer lead; Spring is the lowest." height={300}>
          {seasonal.error && <ErrorBox message={seasonal.error} onRetry={seasonal.reload} />}
          {seasonal.data && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={seasonSeries} layout="vertical" margin={{ top: 10, right: 30, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={70} />
                <Tooltip formatter={(v) => [formatNumber(v), "Average rentals"]} />
                <Bar dataKey="average_demand" radius={[0, 3, 3, 0]}>
                  {seasonSeries.map((entry) => (
                    <Cell key={entry.key} fill={SEASON_LABELS[Number(entry.key)] === ins?.best_season ? ACCENT : PRIMARY} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="5. Average demand by weather" subtitle="Clear weather has the highest demand; rain and snow the lowest." height={300}>
          {weather.error && <ErrorBox message={weather.error} onRetry={weather.reload} />}
          {weather.data && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weatherSeries} layout="vertical" margin={{ top: 10, right: 30, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={130} />
                <Tooltip formatter={(v) => [formatNumber(v), "Average rentals"]} />
                <Bar dataKey="average_demand" fill="#0891b2" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="6. Average demand by day of week" subtitle="Working vs non-working days (Monday to Sunday)." height={300}>
          {hours.error && <ErrorBox message={hours.error} onRetry={hours.reload} />}
          {hours.data && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dayOfWeek} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} width={55} />
                <Tooltip formatter={(v, name) => [formatNumber(v), name === "workingday" ? "Working-day profile" : "Non-working-day profile"]} />
                <Legend formatter={(v) => (v === "workingday" ? "Working day" : "Non-working day")} />
                <Bar dataKey="workingday" fill={PRIMARY} radius={[3, 3, 0, 0]} />
                <Bar dataKey="non_workingday" fill={ACCENT} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="7. Demand by year" subtitle="Demand grew from 2011 to 2012." height={300}>
          {yearly.error && <ErrorBox message={yearly.error} onRetry={yearly.reload} />}
          {yearly.data && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yearSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} width={55} />
                <Tooltip formatter={(v) => [formatNumber(v), "Average rentals per hour"]} />
                <Bar dataKey="average_demand" fill={PRIMARY} radius={[3, 3, 0, 0]} barSize={70} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="8. Daily total rentals over the full period" subtitle="Seasonal rise in the middle of the year and a drop in winter." height={300}>
          {weekly.error && <ErrorBox message={weekly.error} onRetry={weekly.reload} />}
          {weekly.data && (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weekly.data.series} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={60} />
                <YAxis tick={{ fontSize: 11 }} width={55} />
                <Tooltip formatter={(v) => [formatNumber(v), "Total rentals"]} />
                <Line type="monotone" dataKey="total_rentals" stroke={PRIMARY} strokeWidth={1.3} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      <section className="card prose">
        <h3>What the data shows</h3>
        <ul>
          <li><strong>Commuting drives the daily shape.</strong> On working days demand has two sharp peaks (around 8 AM and 5 PM). On weekends and holidays it is a single, smoother afternoon peak.</li>
          <li><strong>Season and month matter.</strong> June and July have the highest average demand and January the lowest. Fall has the highest seasonal average and Spring the lowest.</li>
          <li><strong>Weather has a clear effect.</strong> Clear or partly cloudy days average far more rentals per hour than light rain or snow. Heavy rain or snow appears in only one training record, so it should be interpreted with care.</li>
          <li><strong>Growth over time.</strong> Average hourly demand in 2012 is much higher than in 2011, so the year feature is important for the model.</li>
          <li><strong>Registered riders dominate.</strong> Registered users make up about 81% of all rentals, and they are the main group in the working-day peaks.</li>
        </ul>
        <p className="muted small">
          More detail is in <code>reports/EDA_Findings.md</code> and the charts in <code>reports/figures/</code>.
        </p>
      </section>
    </div>
  );
}
