export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;

export function isValidEmail(email) {
  const normalized = String(email || "").trim().toLowerCase();
  return EMAIL_REGEX.test(normalized);
}

export function validateEmail(email) {
  const normalized = String(email || "").trim();
  if (!normalized) {
    return "Email is required.";
  }

  if (!isValidEmail(normalized)) {
    return "Enter a valid email address (example: name@gmail.com).";
  }

  return "";
}

export function validatePassword(password) {
  if (!String(password || "").trim()) {
    return "Password is required.";
  }

  if (String(password).length < 6) {
    return "Password must be at least 6 characters.";
  }

  return "";
}

export function validateJobFields({ title, skills, description }) {
  if (!String(title || "").trim()) {
    return "Job title is required.";
  }

  if (!String(skills || "").trim()) {
    return "Skills are required.";
  }

  if (!String(description || "").trim()) {
    return "Job description is required.";
  }

  return "";
}

export function validatePdfResume(file) {
  if (!file) {
    return "Please choose a resume PDF file.";
  }

  const isPdf =
    file.type === "application/pdf" || String(file.name || "").toLowerCase().endsWith(".pdf");

  if (!isPdf) {
    return "Only PDF resumes are allowed.";
  }

  return "";
}
