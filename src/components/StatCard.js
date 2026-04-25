import React from "react";

function StatCard({ label, value, tone = "neutral", subtitle }) {
  return (
    <article className={`stat-card tone-${tone}`}>
      <p className="stat-label">{label}</p>
      <h3 className="stat-value">{value}</h3>
      {subtitle ? <p className="stat-subtitle">{subtitle}</p> : null}
    </article>
  );
}

export default StatCard;
