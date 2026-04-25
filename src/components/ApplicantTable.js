import React from "react";
import { FiExternalLink } from "react-icons/fi";
import { formatDate } from "../utils/formatters";

function ApplicantTable({ applications, blindHiring, onDecision, busyDecisionId }) {
  if (!applications.length) {
    return <p className="empty-text">No applications yet.</p>;
  }

  return (
    <div className="table-scroll">
      <table className="applicants-table">
        <thead>
          <tr>
            {!blindHiring ? <th>Candidate</th> : null}
            <th>Skill Profile</th>
            <th>Match Score</th>
            <th>Resume</th>
            <th>Applied At</th>
            <th>Decision</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {applications.map((application) => {
            const profile = application.candidateProfile || {};
            const decision = application.decision || "pending";

            return (
              <tr key={application.id}>
                {!blindHiring ? (
                  <td>
                    <strong>{profile.fullName || "Candidate"}</strong>
                    <p>{profile.email || "No email"}</p>
                  </td>
                ) : null}
                <td>
                  <p>Skills: {Array.isArray(profile.skills) && profile.skills.length ? profile.skills.join(", ") : "N/A"}</p>
                  <p>Experience: {profile.yearsExperience || 0} yrs</p>
                  {!blindHiring ? <p>College: {profile.collegeTier || "undisclosed"}</p> : null}
                </td>
                <td>{Number(application.matchScore || 0)}%</td>
                <td>
                  {application.resumeURL ? (
                    <a href={application.resumeURL} target="_blank" rel="noreferrer" className="resume-link">
                      Open PDF <FiExternalLink />
                    </a>
                  ) : (
                    "Not available"
                  )}
                </td>
                <td>{formatDate(application.createdAt)}</td>
                <td>
                  <span className={`decision-pill ${decision}`}>{decision}</span>
                </td>
                <td>
                  <div className="table-actions">
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={() => onDecision(application.id, "selected")}
                      disabled={busyDecisionId === application.id || decision === "selected"}
                    >
                      {busyDecisionId === application.id ? "Saving..." : "Select"}
                    </button>
                    <button
                      type="button"
                      className="ghost-btn danger"
                      onClick={() => onDecision(application.id, "rejected")}
                      disabled={busyDecisionId === application.id || decision === "rejected"}
                    >
                      {busyDecisionId === application.id ? "Saving..." : "Reject"}
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default ApplicantTable;
