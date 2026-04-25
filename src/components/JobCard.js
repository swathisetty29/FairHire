import React from "react";
import { FiSend } from "react-icons/fi";
import { formatList } from "../utils/formatters";

function JobCard({ job, onApply, isApplying, isApplied, disabledBecauseNoResume }) {
  const disabled = isApplying || isApplied || disabledBecauseNoResume;
  let label = "Apply";

  if (isApplied) {
    label = "Applied";
  } else if (isApplying) {
    label = "Submitting...";
  } else if (disabledBecauseNoResume) {
    label = "Upload Resume First";
  }

  return (
    <article className="job-card">
      <div>
        <div className="job-header-row">
          <h3>{job.title}</h3>
          {Number(job.matchScore || 0) > 70 ? <span className="best-match-badge">Best Match 🔥</span> : null}
        </div>
        <p>{job.description}</p>
        <p>
          <strong>Skills:</strong> {Array.isArray(job.skills) ? formatList(job.skills) : job.skills}
        </p>
        <p>
          <strong>Match Score:</strong> {Number(job.matchScore || 0)}%
        </p>
      </div>
      <button type="button" className="primary-btn" onClick={() => onApply(job)} disabled={disabled}>
        <FiSend /> {label}
      </button>
    </article>
  );
}

export default JobCard;
