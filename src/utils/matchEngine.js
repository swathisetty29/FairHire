function normalizeSkillList(input) {
  if (Array.isArray(input)) {
    return input
      .map((item) => String(item || "").trim())
      .filter(Boolean);
  }

  return String(input || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function toLookup(skills) {
  return new Set(skills.map((skill) => skill.toLowerCase()));
}

export function calculateJobMatch(candidateSkillsInput, jobSkillsInput) {
  const candidateSkills = normalizeSkillList(candidateSkillsInput);
  const jobSkills = normalizeSkillList(jobSkillsInput);

  if (jobSkills.length === 0) {
    return {
      matchScore: 0,
      matchedSkills: [],
      totalJobSkills: 0,
      matchedCount: 0,
    };
  }

  const candidateLookup = toLookup(candidateSkills);
  const matchedSkills = jobSkills.filter((jobSkill) =>
    candidateLookup.has(jobSkill.toLowerCase())
  );

  const matchScore = Math.round((matchedSkills.length / jobSkills.length) * 100);

  return {
    matchScore,
    matchedSkills,
    totalJobSkills: jobSkills.length,
    matchedCount: matchedSkills.length,
  };
}
