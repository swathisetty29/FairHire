function objectLines(title, obj) {
  const entries = Object.entries(obj || {});
  if (entries.length === 0) {
    return `${title}: no data`;
  }

  const lines = entries.map(([key, value]) => {
    const label = key.replace(/_/g, " ");
    const percent = value?.selectionRatePercent ?? 0;
    return `- ${label}: ${percent}% (${value?.selected || 0}/${value?.total || 0})`;
  });

  return `${title}:\n${lines.join("\n")}`;
}

export function buildBiasReport({ recruiterEmail, jobsCount, metrics }) {
  const now = new Date().toLocaleString();

  if (!metrics?.hasData) {
    return [
      "FairHire AI Bias Audit Report",
      "===========================",
      `Generated at: ${now}`,
      `Recruiter: ${recruiterEmail}`,
      `Jobs analyzed: ${jobsCount}`,
      "",
      "Result",
      `- ${metrics?.message || "No data available."}`,
    ].join("\n");
  }

  return [
    "FairHire AI Bias Audit Report",
    "===========================",
    `Generated at: ${now}`,
    `Recruiter: ${recruiterEmail}`,
    `Jobs analyzed: ${jobsCount}`,
    "",
    "Dashboard Metrics",
    `- Total candidates: ${metrics.totalCandidates}`,
    `- Selected candidates: ${metrics.selectedCandidates}`,
    `- Reviewed candidates: ${metrics.reviewedCandidates}`,
    `- Fairness score: ${metrics.fairnessScore}/100`,
    `- Bias score: ${metrics.biasScore}/100`,
    `- Overall reviewed selection rate: ${metrics.overallSelectionRate}%`,
    "",
    "Bias Alerts",
    ...metrics.biasAlerts.map((alert) => `- ${alert}`),
    "",
    objectLines("Skill selection rates", metrics.skillRates),
    "",
    objectLines("Experience selection rates", metrics.experienceRates),
    "",
    objectLines("Education selection rates", metrics.educationRates),
    "",
    "What-if Simulation (Remove Education)",
    `- Before fairness: ${metrics.simulation.beforeFairness}%`,
    `- After fairness: ${metrics.simulation.afterFairness}%`,
    `- Improvement: ${metrics.simulation.biasReductionPercent}%`,
    `- Method: ${metrics.simulation.narrative}`,
  ].join("\n");
}

export function downloadReportFile(content, filename = "fairhire-bias-report.txt") {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
