import React from "react";
import { FiLogOut, FiShield } from "react-icons/fi";

function HeaderBar({ userProfile, onLogout, loggingOut }) {
  return (
    <header className="topbar">
      <div>
        <h2>
          <FiShield /> FairHire AI
        </h2>
        <p>Real-time, bias-aware hiring workspace</p>
      </div>

      <div className="topbar-right">
        <div>
          <strong>{userProfile?.fullName || userProfile?.email}</strong>
          <p>{userProfile?.role}</p>
        </div>
        <button type="button" className="ghost-btn" onClick={onLogout} disabled={loggingOut}>
          <FiLogOut /> {loggingOut ? "Logging out..." : "Logout"}
        </button>
      </div>
    </header>
  );
}

export default HeaderBar;
