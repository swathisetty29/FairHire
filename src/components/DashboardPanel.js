import React from "react";

function DashboardPanel({ title, children, actions, icon }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h3>
          {icon ? <span className="panel-icon">{icon}</span> : null}
          {title}
        </h3>
        {actions ? <div className="panel-actions">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

export default DashboardPanel;
