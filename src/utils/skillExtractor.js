const SKILL_KEYWORDS = ["React", "Node", "Python", "Java", "SQL", "AI", "ML"];

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function extractSkillsFromResumeText(resumeText) {
  const text = String(resumeText || "");
  if (!text.trim()) {
    return [];
  }

  return SKILL_KEYWORDS.filter((skill) => {
    const pattern = new RegExp(`\\b${escapeRegex(skill)}\\b`, "i");
    return pattern.test(text);
  });
}

export { SKILL_KEYWORDS };
