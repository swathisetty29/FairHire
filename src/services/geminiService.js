const GEMINI_MODEL = process.env.REACT_APP_GEMINI_MODEL || "gemini-2.0-flash";
const GEMINI_KEY = process.env.REACT_APP_GEMINI_API_KEY;
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

function extractJsonObject(rawText) {
  const text = String(rawText || "").trim();
  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }

  try {
    return JSON.parse(text);
  } catch (firstError) {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error("Unable to parse Gemini response as JSON.");
    }

    return JSON.parse(jsonMatch[0]);
  }
}

async function callGemini(prompt) {
  if (!GEMINI_KEY) {
    throw new Error("Missing Gemini API key. Set REACT_APP_GEMINI_API_KEY in your environment.");
  }

  const response = await fetch(`${GEMINI_URL}?key=${GEMINI_KEY}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini request failed (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const mergedText = parts.map((part) => part.text || "").join("\n");

  return extractJsonObject(mergedText);
}

export async function matchResumeToJob({ resumeText, jobDescription, jobSkills }) {
  const prompt = `Compare this resume with this job description and return strict JSON with keys:
{
  "matchPercentage": number,
  "missingSkills": string[],
  "reasoning": string
}

Rules:
- matchPercentage must be from 0 to 100.
- missingSkills must include only real skills missing from the resume.
- reasoning must be 2-3 concise sentences.

Resume:\n${resumeText}\n\nJob Description:\n${jobDescription}\n\nJob Skills:\n${jobSkills}`;

  const result = await callGemini(prompt);

  return {
    matchPercentage: Math.max(0, Math.min(100, Number(result.matchPercentage || 0))),
    missingSkills: Array.isArray(result.missingSkills)
      ? result.missingSkills.filter(Boolean)
      : [],
    reasoning: String(result.reasoning || "No reasoning returned."),
  };
}

export async function explainRejection({
  resumeText,
  jobDescription,
  modelReasoning,
  missingSkills,
  biasFlags,
}) {
  const prompt = `You are an explainable hiring auditor. Return strict JSON with keys:
{
  "keyMissingSkills": string[],
  "overweightedFeatures": string[],
  "hiddenBiasIndicators": string[]
}

Candidate Resume:\n${resumeText}\n\nJob Description:\n${jobDescription}\n\nExisting Reasoning:\n${modelReasoning}\n\nMissing Skills:\n${(missingSkills || []).join(", ")}\n\nBias Flags:\n${(biasFlags || []).join(", ")}`;

  const result = await callGemini(prompt);

  return {
    keyMissingSkills: Array.isArray(result.keyMissingSkills)
      ? result.keyMissingSkills.filter(Boolean)
      : [],
    overweightedFeatures: Array.isArray(result.overweightedFeatures)
      ? result.overweightedFeatures.filter(Boolean)
      : [],
    hiddenBiasIndicators: Array.isArray(result.hiddenBiasIndicators)
      ? result.hiddenBiasIndicators.filter(Boolean)
      : [],
  };
}
