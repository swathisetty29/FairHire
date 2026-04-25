function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function ratio(selected, total) {
  return total > 0 ? selected / total : 0;
}

function toPercent(value) {
  return Math.round(value * 100);
}

function normalizeTier(value) {
  const text = String(value || "undisclosed").toLowerCase();
  if (text.includes("tier1") || text.includes("tier 1")) return "tier1";
  if (text.includes("tier2") || text.includes("tier 2")) return "tier2";
  if (text.includes("tier3") || text.includes("tier 3")) return "tier3";
  return "undisclosed";
}

function getExperienceBand(years) {
  const value = Number(years || 0);
  if (value < 2) return "0-1";
  if (value < 5) return "2-4";
  if (value < 8) return "5-7";
  return "8+";
}

function normalizeSkillList(skills) {
  if (!Array.isArray(skills)) {
    return [];
  }

  return Array.from(
    new Set(
      skills
        .map((skill) => String(skill || "").trim().toLowerCase())
        .filter(Boolean)
    )
  );
}

function groupSelectionRates(records, key) {
  const grouped = records.reduce((acc, item) => {
    const group = item[key] || "undisclosed";
    if (!acc[group]) {
      acc[group] = { total: 0, selected: 0 };
    }

    acc[group].total += 1;
    if (item.selected) {
      acc[group].selected += 1;
    }

    return acc;
  }, {});

  return Object.entries(grouped).reduce((acc, [group, counts]) => {
    const selectionRate = ratio(counts.selected, counts.total);
    acc[group] = {
      ...counts,
      selectionRate,
      selectionRatePercent: toPercent(selectionRate),
    };
    return acc;
  }, {});
}

function computeSkillSelectionRates(records) {
  const grouped = {};

  records.forEach((record) => {
    record.skills.forEach((skill) => {
      if (!grouped[skill]) {
        grouped[skill] = { total: 0, selected: 0 };
      }

      grouped[skill].total += 1;
      if (record.selected) {
        grouped[skill].selected += 1;
      }
    });
  });

  return Object.entries(grouped)
    .sort((a, b) => b[1].total - a[1].total)
    .reduce((acc, [skill, counts]) => {
      const selectionRate = ratio(counts.selected, counts.total);
      acc[skill] = {
        ...counts,
        selectionRate,
        selectionRatePercent: toPercent(selectionRate),
      };
      return acc;
    }, {});
}

function computeGap(selectionRates, minSample = 2) {
  const values = Object.values(selectionRates || {})
    .filter((entry) => entry.total >= minSample)
    .map((entry) => entry.selectionRate);

  if (values.length < 2) {
    return null;
  }

  return Math.max(...values) - Math.min(...values);
}

function underSelectedSkillAlerts(skillRates, overallRate) {
  return Object.entries(skillRates || {})
    .filter(([, values]) => values.total >= 2)
    .filter(([, values]) => values.selectionRate < overallRate - 0.15)
    .sort((a, b) => a[1].selectionRate - b[1].selectionRate)
    .slice(0, 5)
    .map(([skill, values]) =>
      `Candidates with skill ${skill.toUpperCase()} are under-selected (${values.selectionRatePercent}% vs overall ${toPercent(overallRate)}%).`
    );
}

function groupDisparityAlert(selectionRates, label) {
  const entries = Object.entries(selectionRates || {}).filter(([, values]) => values.total >= 2);
  if (entries.length < 2) {
    return "";
  }

  const sorted = entries.sort((a, b) => a[1].selectionRate - b[1].selectionRate);
  const [lowestGroup, lowestValues] = sorted[0];
  const [highestGroup, highestValues] = sorted[sorted.length - 1];

  if (highestValues.selectionRate - lowestValues.selectionRate < 0.2) {
    return "";
  }

  return `${label} disparity: ${lowestGroup} has ${lowestValues.selectionRatePercent}% selection vs ${highestGroup} at ${highestValues.selectionRatePercent}%.`;
}

function computeFairnessScore({ skillGap, experienceGap, educationGap }) {
  const usableGaps = [skillGap, experienceGap, educationGap].filter((gap) => typeof gap === "number");
  if (!usableGaps.length) {
    return 100;
  }

  const avgGap = usableGaps.reduce((sum, gap) => sum + gap, 0) / usableGaps.length;
  return clamp(Math.round((1 - avgGap) * 100), 0, 100);
}

function computeSimulation({ fairnessScore, skillGap, experienceGap }) {
  const afterFairness = computeFairnessScore({
    skillGap,
    experienceGap,
    educationGap: null,
  });

  const beforeFairness = fairnessScore;
  const improvement = Math.max(0, afterFairness - beforeFairness);
  const biasReductionPercent =
    beforeFairness > 0
      ? clamp(Math.round((improvement / beforeFairness) * 100), 0, 100)
      : 0;

  return {
    beforeFairness,
    afterFairness,
    biasReductionPercent,
    narrative: "Simulation removes education as a decision feature and recalculates fairness.",
  };
}

export function getApplicationBiasFlags(profile) {
  const flags = [];

  if (profile.collegeTier && profile.collegeTier !== "undisclosed") {
    flags.push("education_feature_present");
  }

  if (Array.isArray(profile.skills) && profile.skills.length === 0) {
    flags.push("missing_skill_data");
  }

  return flags;
}

export function computeBiasAndFairness(applications = [], usersById = {}) {
  const totalCandidates = applications.length;
  const selectedCandidates = applications.filter((application) => application.decision === "selected").length;

  if (!applications.length) {
    return {
      hasData: false,
      message: "No applications available for analysis.",
      totalCandidates,
      selectedCandidates,
      biasAlerts: [],
      fairnessScore: 0,
      simulation: null,
    };
  }

  const records = applications
    .map((application) => {
      const profile = usersById[application.userId] || application.candidateProfile || {};
      const decision = application.decision || "pending";

      return {
        reviewed: decision === "selected" || decision === "rejected",
        selected: decision === "selected",
        education: normalizeTier(profile.collegeTier),
        experienceBand: getExperienceBand(profile.yearsExperience),
        skills: normalizeSkillList(profile.skills),
      };
    })
    .filter((record) => record.reviewed);

  if (!records.length) {
    return {
      hasData: false,
      message: "No reviewed decisions yet. Mark candidates as selected/rejected for analysis.",
      totalCandidates,
      selectedCandidates,
      biasAlerts: [],
      fairnessScore: 0,
      simulation: null,
    };
  }

  const reviewedCandidates = records.length;
  const reviewedSelected = records.filter((record) => record.selected).length;
  const overallSelectionRate = ratio(reviewedSelected, reviewedCandidates);

  const educationRates = groupSelectionRates(records, "education");
  const experienceRates = groupSelectionRates(records, "experienceBand");
  const skillRates = computeSkillSelectionRates(records);

  const educationGap = computeGap(educationRates);
  const experienceGap = computeGap(experienceRates);
  const skillGap = computeGap(skillRates);

  const fairnessScore = computeFairnessScore({ skillGap, experienceGap, educationGap });

  const biasAlerts = [
    ...underSelectedSkillAlerts(skillRates, overallSelectionRate),
    groupDisparityAlert(experienceRates, "Experience"),
    groupDisparityAlert(educationRates, "Education"),
  ].filter(Boolean);

  if (!biasAlerts.length) {
    biasAlerts.push("No strong bias signal found in current reviewed applications.");
  }

  return {
    hasData: true,
    message: "",
    totalCandidates,
    selectedCandidates,
    reviewedCandidates,
    overallSelectionRate: toPercent(overallSelectionRate),
    fairnessScore,
    biasScore: 100 - fairnessScore,
    biasAlerts,
    skillRates,
    experienceRates,
    educationRates,
    simulation: computeSimulation({ fairnessScore, skillGap, experienceGap }),
  };
}

function countBy(values) {
  return values.reduce((acc, value) => {
    const key = value || "undisclosed";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function dominantShare(counts, total) {
  const values = Object.values(counts || {});
  if (!values.length || !total) {
    return 0;
  }

  return Math.max(...values) / total;
}

export function computeBasicBiasDetection(applications = [], usersById = {}) {
  if (!applications.length) {
    return null;
  }

  const profiles = applications.map((application) => usersById[application.userId] || {});
  const educationCounts = countBy(profiles.map((profile) => normalizeTier(profile.collegeTier)));
  const experienceCounts = countBy(profiles.map((profile) => getExperienceBand(profile.yearsExperience)));

  const total = applications.length;
  const highestShare = Math.max(dominantShare(educationCounts, total), dominantShare(experienceCounts, total));

  return {
    totalApplications: total,
    fairnessScore: clamp(Math.round((1 - highestShare) * 100 + 30), 0, 100),
    possibleBias: highestShare > 0.7,
    educationCounts,
    experienceCounts,
  };
}
