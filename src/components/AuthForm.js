import React, { useMemo, useState } from "react";
import { FaBriefcase, FaUserCircle } from "react-icons/fa";
import { validateEmail, validatePassword } from "../utils/validation";

const initialForm = {
  fullName: "",
  email: "",
  password: "",
  role: "candidate",
  gender: "undisclosed",
  collegeTier: "undisclosed",
  yearsExperience: "0",
};

function AuthForm({ onSignup, onLogin, loading, error, onValidationError }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState(initialForm);

  const isSignup = mode === "signup";
  const isCandidateSignup = isSignup && form.role === "candidate";

  const validationMessage = useMemo(() => {
    const emailError = validateEmail(form.email);
    if (emailError) {
      return emailError;
    }

    const passwordError = validatePassword(form.password);
    if (passwordError) {
      return passwordError;
    }

    if (isSignup && !form.fullName.trim()) {
      return "Full name is required.";
    }

    return "";
  }, [form.email, form.fullName, form.password, isSignup]);

  const update = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (validationMessage) {
      onValidationError(validationMessage);
      return;
    }

    if (isSignup) {
      await onSignup(form);
      return;
    }

    await onLogin({ email: form.email, password: form.password });
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <h1>FairHire AI</h1>
        <p>Bias-aware hiring platform for startups and enterprise teams.</p>

        <div className="auth-tabs">
          <button
            type="button"
            className={mode === "login" ? "active" : ""}
            onClick={() => setMode("login")}
          >
            <FaUserCircle /> Login
          </button>
          <button
            type="button"
            className={mode === "signup" ? "active" : ""}
            onClick={() => setMode("signup")}
          >
            <FaBriefcase /> Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {isSignup ? (
            <label>
              Full Name
              <input
                type="text"
                value={form.fullName}
                onChange={(event) => update("fullName", event.target.value)}
                required
              />
            </label>
          ) : null}

          <label>
            Email
            <input
              type="email"
              value={form.email}
              onChange={(event) => update("email", event.target.value)}
              required
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={form.password}
              onChange={(event) => update("password", event.target.value)}
              minLength={6}
              required
            />
          </label>

          {isSignup ? (
            <label>
              Role
              <select value={form.role} onChange={(event) => update("role", event.target.value)}>
                <option value="candidate">Candidate</option>
                <option value="recruiter">Recruiter</option>
              </select>
            </label>
          ) : null}

          {isCandidateSignup ? (
            <>
              <label>
                Gender
                <select value={form.gender} onChange={(event) => update("gender", event.target.value)}>
                  <option value="undisclosed">Undisclosed</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="non-binary">Non-binary</option>
                </select>
              </label>

              <label>
                College Tier
                <select
                  value={form.collegeTier}
                  onChange={(event) => update("collegeTier", event.target.value)}
                >
                  <option value="undisclosed">Undisclosed</option>
                  <option value="tier1">Tier 1</option>
                  <option value="tier2">Tier 2</option>
                  <option value="tier3">Tier 3</option>
                </select>
              </label>

              <label>
                Years of Experience
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={form.yearsExperience}
                  onChange={(event) => update("yearsExperience", event.target.value)}
                />
              </label>

            </>
          ) : null}

          {error ? <p className="error-text">{error}</p> : null}
          {!error && validationMessage ? <p className="error-text">{validationMessage}</p> : null}

          <button type="submit" className="primary-btn" disabled={loading || Boolean(validationMessage)}>
            {loading ? (isSignup ? "Creating account..." : "Logging in...") : isSignup ? "Create account" : "Login"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default AuthForm;
