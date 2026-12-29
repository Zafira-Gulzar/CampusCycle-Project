import { Link, NavLink } from "react-router-dom";
import { useState } from "react";
import useFetch from "../api/useFetch";
import { api } from "../api/client";

const NAV_ITEMS = [
  { to: "/", label: "Overview" },
  { to: "/explore", label: "Explore Data" },
  { to: "/insights", label: "EDA & Insights" },
  { to: "/predictions", label: "Predictions" },
  { to: "/assistant", label: "AI Knowledge Assistant" },
  { to: "/about", label: "About & Methodology" },
];

function Navbar() {
  const [open, setOpen] = useState(false);
  const { data, error } = useFetch(() => api.health(), []);

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link to="/" className="brand" onClick={() => setOpen(false)}>
          <span className="brand-mark">CC</span>
          <span className="brand-text">
            <strong>CampusCycle</strong>
            <small>Smart Bicycle Demand Intelligence</small>
          </span>
        </Link>
        <button className="menu-toggle" onClick={() => setOpen(!open)} aria-label="Toggle navigation">
          ☰
        </button>
        <nav className={`nav ${open ? "nav-open" : ""}`}>
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === "/"} onClick={() => setOpen(false)}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className={`api-status ${error ? "down" : data ? "up" : ""}`} title={error || "API connection status"}>
          <span className="dot" />
          {error ? "API offline" : data ? "API online" : "Checking…"}
        </div>
      </div>
    </header>
  );
}

export default function Layout({ children }) {
  return (
    <div className="app">
      <Navbar />
      <main className="content">{children}</main>
      <footer className="footer">
        <span>CampusCycle — Bicycle Demand Intelligence</span>
        <span>Data: Kaggle Bike Sharing Demand (Capital Bikeshare, Washington, D.C., 2011–2012)</span>
      </footer>
    </div>
  );
}
