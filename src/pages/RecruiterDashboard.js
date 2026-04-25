import React, { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { FiBarChart2, FiBriefcase, FiEye, FiFileText, FiPlusCircle, FiShield } from "react-icons/fi";
import ApplicantTable from "../components/ApplicantTable";
import DashboardPanel from "../components/DashboardPanel";
import StatCard from "../components/StatCard";
import {
  createJob,
  subscribeToApplications,
  subscribeToRecruiterJobs,
  subscribeToUsers,
  updateApplicationDecision,
} from "../services/firestoreService";
import { computeBiasAndFairness } from "../utils/biasEngine";
import { buildBiasReport, downloadReportFile } from "../utils/reportGenerator";
import { validateJobFields } from "../utils/validation";

function parseSkills(text) {
  return String(text || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function sortByCreatedAtDesc(list) {
  return [...list].sort((a, b) => {
    const first = a.createdAt?.seconds || 0;
    const second = b.createdAt?.seconds || 0;
    return second - first;
  });
}

function formatRateLines(rates = {}) {
  const entries = Object.entries(rates);
  if (!entries.length) {
    return ["No data"];
  }

  return entries
    .slice(0, 8)
    .map(([group, values]) => `${group}: ${values.selectionRatePercent}% (${values.selected}/${values.total})`);
}

function RecruiterDashboard({ userProfile }) {
  const [jobs, setJobs] = useState([]);
  const [allApplications, setAllApplications] = useState([]);
  const [usersById, setUsersById] = useState({});

  const [jobsReady, setJobsReady] = useState(false);
  const [applicationsReady, setApplicationsReady] = useState(false);
  const [usersReady, setUsersReady] = useState(false);

  const [selectedJobId, setSelectedJobId] = useState("");
  const [blindHiring, setBlindHiring] = useState(false);
  const [sortOrder, setSortOrder] = useState("newest");
  const [busyDecisionId, setBusyDecisionId] = useState("");
  const [postingJob, setPostingJob] = useState(false);

  const [jobForm, setJobForm] = useState({
    title: "",
    skills: "",
    description: "",
  });

  const jobFormError = validateJobFields(jobForm);

  useEffect(() => {
    const unsubscribeJobs = subscribeToRecruiterJobs(
      userProfile.uid,
      (jobsList) => {
        const sortedJobs = sortByCreatedAtDesc(jobsList);
        setJobs(sortedJobs);
        setSelectedJobId((current) => {
          if (current && sortedJobs.some((job) => job.id === current)) {
            return current;
          }
          return sortedJobs[0]?.id || "";
        });
        setJobsReady(true);
      },
      (error) => {
        toast.error(error.message || "Failed to watch recruiter jobs in real-time.");
        setJobsReady(true);
      }
    );

    const unsubscribeApplications = subscribeToApplications(
      (applicationsList) => {
        setAllApplications(sortByCreatedAtDesc(applicationsList));
        setApplicationsReady(true);
      },
      (error) => {
        toast.error(error.message || "Failed to watch applications in real-time.");
        setApplicationsReady(true);
      }
    );

    const unsubscribeUsers = subscribeToUsers(
      (usersList) => {
        const mapped = usersList.reduce((acc, user) => {
          acc[user.uid || user.id] = user;
          return acc;
        }, {});
        setUsersById(mapped);
        setUsersReady(true);
      },
      (error) => {
        toast.error(error.message || "Failed to watch users in real-time.");
        setUsersReady(true);
      }
    );

    return () => {
      unsubscribeJobs();
      unsubscribeApplications();
      unsubscribeUsers();
    };
  }, [userProfile.uid]);

  const recruiterJobIds = useMemo(() => new Set(jobs.map((job) => job.id)), [jobs]);

  const recruiterApplications = useMemo(
    () =>
      allApplications
        .filter((application) => recruiterJobIds.has(application.jobId))
        .map((application) => ({
          ...application,
          candidateProfile: usersById[application.userId] || {},
        })),
    [allApplications, recruiterJobIds, usersById]
  );

  const selectedJob = useMemo(
    () => jobs.find((job) => job.id === selectedJobId) || null,
    [jobs, selectedJobId]
  );

  const selectedJobApplications = useMemo(() => {
    const filtered = recruiterApplications.filter((application) => application.jobId === selectedJobId);

    return [...filtered].sort((a, b) => {
      const first = a.createdAt?.seconds || 0;
      const second = b.createdAt?.seconds || 0;
      return sortOrder === "newest" ? second - first : first - second;
    });
  }, [recruiterApplications, selectedJobId, sortOrder]);

  const metrics = useMemo(
    () => computeBiasAndFairness(recruiterApplications, usersById),
    [recruiterApplications, usersById]
  );

  const hasStrongAlert = metrics.hasData
    ? metrics.biasAlerts.some((alert) => !alert.toLowerCase().includes("no strong bias"))
    : false;

  const handleCreateJob = async (event) => {
    event.preventDefault();
    if (jobFormError) {
      toast.error(jobFormError);
      return;
    }

    setPostingJob(true);
    try {
      await createJob({
        title: jobForm.title.trim(),
        skills: parseSkills(jobForm.skills),
        description: jobForm.description.trim(),
        createdBy: userProfile.uid,
      });

      setJobForm({ title: "", skills: "", description: "" });
      toast.success("Job posted successfully.");
    } catch (error) {
      toast.error(error.message || "Failed to create job.");
    } finally {
      setPostingJob(false);
    }
  };

  const handleDecision = async (applicationId, decision) => {
    setBusyDecisionId(applicationId);
    try {
      await updateApplicationDecision(applicationId, decision);
      toast.success(`Application marked as ${decision}.`);
    } catch (error) {
      toast.error(error.message || "Failed to update decision.");
    } finally {
      setBusyDecisionId("");
    }
  };

  const handleDownloadReport = () => {
    const report = buildBiasReport({
      recruiterEmail: userProfile.email,
      jobsCount: jobs.length,
      metrics,
    });
    downloadReportFile(report, `fairhire-report-${Date.now()}.txt`);
    toast.success("Bias report downloaded.");
  };

  const loadingRealtime = !jobsReady || !applicationsReady || !usersReady;

  return (
    <main className="dashboard-grid recruiter-grid">
      <section className="stats-row">
        <StatCard label="Total Candidates" value={metrics.totalCandidates || recruiterApplications.length} tone="neutral" />
        <StatCard label="Selected Candidates" value={metrics.selectedCandidates || 0} tone="neutral" />
        <StatCard
          label="Bias Alerts"
          value={metrics.hasData ? metrics.biasAlerts.length : 0}
          tone={hasStrongAlert ? "warn" : "good"}
        />
        <StatCard
          label="Fairness Score"
          value={metrics.hasData ? `${metrics.fairnessScore}%` : "--"}
          tone={metrics.hasData && metrics.fairnessScore < 70 ? "warn" : "good"}
        />
      </section>

      <DashboardPanel title="Create Job" icon={<FiPlusCircle />}>
        <form className="form-grid" onSubmit={handleCreateJob}>
          <label>
            Job Title
            <input
              type="text"
              value={jobForm.title}
              onChange={(event) =>
                setJobForm((prev) => ({ ...prev, title: event.target.value }))
              }
              required
            />
          </label>

          <label className="full-width">
            Skills (comma separated)
            <input
              type="text"
              value={jobForm.skills}
              onChange={(event) =>
                setJobForm((prev) => ({ ...prev, skills: event.target.value }))
              }
              required
            />
          </label>

          <label className="full-width">
            Description
            <textarea
              rows={5}
              value={jobForm.description}
              onChange={(event) =>
                setJobForm((prev) => ({ ...prev, description: event.target.value }))
              }
              required
            />
          </label>

          <button
            type="submit"
            className="primary-btn"
            disabled={postingJob || Boolean(jobFormError)}
          >
            <FiBriefcase /> {postingJob ? "Posting..." : "Post Job"}
          </button>
        </form>
      </DashboardPanel>

      <DashboardPanel title="Bias and Fairness" icon={<FiBarChart2 />}>
        {!metrics.hasData ? (
          <p className="empty-text">{metrics.message}</p>
        ) : (
          <>
            <div className={`bias-banner ${hasStrongAlert ? "warning" : "good"}`}>
              {hasStrongAlert ? "Possible bias detected" : "Fair distribution"}
            </div>

            <p className="bias-score-line">
              Overall reviewed selection rate: <strong>{metrics.overallSelectionRate}%</strong>
            </p>

            <div className="flag-list">
              {metrics.biasAlerts.map((alert) => (
                <p key={alert}>{alert}</p>
              ))}
            </div>

            <div className="distribution-grid">
              <div className="distribution-card">
                <h4>Skill Selection Rates</h4>
                {formatRateLines(metrics.skillRates).map((line) => (
                  <p key={`skill-${line}`}>{line}</p>
                ))}
              </div>

              <div className="distribution-card">
                <h4>Experience Selection Rates</h4>
                {formatRateLines(metrics.experienceRates).map((line) => (
                  <p key={`exp-${line}`}>{line}</p>
                ))}
              </div>

              <div className="distribution-card">
                <h4>Education Selection Rates</h4>
                {formatRateLines(metrics.educationRates).map((line) => (
                  <p key={`edu-${line}`}>{line}</p>
                ))}
              </div>
            </div>

            <div className="simulation-row">
              <StatCard label="Before" value={`${metrics.simulation.beforeFairness}%`} tone="warn" subtitle="Current fairness" />
              <StatCard label="After" value={`${metrics.simulation.afterFairness}%`} tone="good" subtitle="Without education" />
              <StatCard label="Improvement" value={`${metrics.simulation.biasReductionPercent}%`} tone="good" subtitle="What-if result" />
            </div>
            <p className="muted">{metrics.simulation.narrative}</p>
          </>
        )}

        <div className="report-action-row">
          <button type="button" className="primary-btn" onClick={handleDownloadReport}>
            <FiFileText /> Download Report
          </button>
        </div>
      </DashboardPanel>

      <DashboardPanel
        title="Applicants"
        icon={<FiEye />}
        actions={
          <div className="panel-actions-inline">
            <select value={selectedJobId} onChange={(event) => setSelectedJobId(event.target.value)}>
              {jobs.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => setBlindHiring((prev) => !prev)}
            >
              <FiShield /> {blindHiring ? "Disable Blind Hiring" : "Enable Blind Hiring"}
            </button>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => setSortOrder((prev) => (prev === "newest" ? "oldest" : "newest"))}
            >
              {sortOrder === "newest" ? "Newest First" : "Oldest First"}
            </button>
          </div>
        }
      >
        {loadingRealtime ? <p>Syncing real-time data...</p> : null}
        {!loadingRealtime && jobs.length === 0 ? <p className="empty-text">No jobs available yet.</p> : null}
        {!loadingRealtime && jobs.length > 0 && !selectedJob ? (
          <p className="empty-text">Choose a job to view applicants.</p>
        ) : null}

        {!loadingRealtime && selectedJob ? (
          <>
            <h4>{selectedJob.title}</h4>
            <p>{selectedJob.description}</p>
            <ApplicantTable
              applications={selectedJobApplications}
              blindHiring={blindHiring}
              onDecision={handleDecision}
              busyDecisionId={busyDecisionId}
            />
          </>
        ) : null}
      </DashboardPanel>
    </main>
  );
}

export default RecruiterDashboard;
