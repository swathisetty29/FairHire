import React, { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { FiBriefcase, FiFileText, FiUser, FiUserCheck } from "react-icons/fi";
import DashboardPanel from "../components/DashboardPanel";
import JobCard from "../components/JobCard";
import StatCard from "../components/StatCard";
import { updateUserProfile } from "../services/authService";
import {
  createApplication,
  saveResumeForUser,
  subscribeToApplicationsByUser,
  subscribeToJobs,
} from "../services/firestoreService";
import { matchResumeToJob } from "../services/geminiService";
import { getApplicationBiasFlags } from "../utils/biasEngine";
import { formatDate } from "../utils/formatters";
import { calculateJobMatch } from "../utils/matchEngine";
import { extractResumeText } from "../utils/resumeParser";
import { extractSkillsFromResumeText } from "../utils/skillExtractor";
import { validatePdfResume } from "../utils/validation";

function sortByCreatedAtDesc(list) {
  return [...list].sort((a, b) => {
    const first = a.createdAt?.seconds || 0;
    const second = b.createdAt?.seconds || 0;
    return second - first;
  });
}

function CandidateDashboard({ userProfile }) {
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [jobsReady, setJobsReady] = useState(false);
  const [applicationsReady, setApplicationsReady] = useState(false);

  const [busyApplyId, setBusyApplyId] = useState("");
  const [resumeFile, setResumeFile] = useState(null);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [resumeFeedback, setResumeFeedback] = useState("");

  const [profileForm, setProfileForm] = useState({
    fullName: userProfile.fullName || "",
    gender: userProfile.gender || "undisclosed",
    collegeTier: userProfile.collegeTier || "undisclosed",
    yearsExperience: String(userProfile.yearsExperience || 0),
  });

  useEffect(() => {
    setProfileForm({
      fullName: userProfile.fullName || "",
      gender: userProfile.gender || "undisclosed",
      collegeTier: userProfile.collegeTier || "undisclosed",
      yearsExperience: String(userProfile.yearsExperience || 0),
    });
  }, [userProfile]);

  useEffect(() => {
    const unsubscribeJobs = subscribeToJobs(
      (jobsList) => {
        setJobs(sortByCreatedAtDesc(jobsList));
        setJobsReady(true);
      },
      (error) => {
        toast.error(error.message || "Failed to watch jobs in real-time.");
        setJobsReady(true);
      }
    );

    const unsubscribeApplications = subscribeToApplicationsByUser(
      userProfile.uid,
      (applicationsList) => {
        setApplications(sortByCreatedAtDesc(applicationsList));
        setApplicationsReady(true);
      },
      (error) => {
        toast.error(error.message || "Failed to watch applications in real-time.");
        setApplicationsReady(true);
      }
    );

    return () => {
      unsubscribeJobs();
      unsubscribeApplications();
    };
  }, [userProfile.uid]);

  const appliedJobIds = useMemo(
    () => new Set(applications.map((application) => application.jobId)),
    [applications]
  );

  const extractedSkills = useMemo(
    () => (Array.isArray(userProfile.skills) ? userProfile.skills : []),
    [userProfile.skills]
  );

  const scoredJobs = useMemo(() => {
    return [...jobs]
      .map((job) => ({
        ...job,
        ...calculateJobMatch(extractedSkills, job.skills),
      }))
      .sort((first, second) => {
        if (second.matchScore !== first.matchScore) {
          return second.matchScore - first.matchScore;
        }

        const firstCreated = first.createdAt?.seconds || 0;
        const secondCreated = second.createdAt?.seconds || 0;
        return secondCreated - firstCreated;
      });
  }, [jobs, extractedSkills]);

  const jobsById = useMemo(
    () =>
      scoredJobs.reduce((acc, job) => {
        acc[job.id] = job;
        return acc;
      }, {}),
    [scoredJobs]
  );

  const handleProfileSave = async (event) => {
    event.preventDefault();

    if (!profileForm.fullName.trim()) {
      toast.error("Full name is required.");
      return;
    }

    setSavingProfile(true);
    try {
      await updateUserProfile(userProfile.uid, {
        fullName: profileForm.fullName.trim(),
        gender: profileForm.gender,
        collegeTier: profileForm.collegeTier,
        yearsExperience: Number(profileForm.yearsExperience || 0),
      });
      toast.success("Profile updated successfully.");
    } catch (error) {
      toast.error(error.message || "Failed to update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleResumeUpload = async () => {
    const resumeError = validatePdfResume(resumeFile);
    if (resumeError) {
      toast.error(resumeError);
      return;
    }

    setUploadingResume(true);
    setResumeFeedback("");
    try {
      const resumeText = await extractResumeText(resumeFile);
      const skills = extractSkillsFromResumeText(resumeText);
      await saveResumeForUser(userProfile.uid, resumeFile, resumeText, skills);
      setResumeFile(null);
      toast.success("Resume uploaded");
      toast.success("Text extracted successfully");
      setResumeFeedback("Resume uploaded. Text extracted successfully.");
    } catch (error) {
      toast.error(error.message || "Resume upload failed.");
      setResumeFeedback("");
    } finally {
      setUploadingResume(false);
    }
  };

  const handleApply = async (job) => {
    if (!userProfile.resumeURL) {
      toast.error("No resume uploaded.");
      return;
    }

    if (!userProfile.resumeText) {
      toast.error("Resume text not found. Re-upload resume PDF.");
      return;
    }

    setBusyApplyId(job.id);
    try {
      const aiMatch = await matchResumeToJob({
        resumeText: userProfile.resumeText,
        jobDescription: String(job.description || ""),
        jobSkills: Array.isArray(job.skills) ? job.skills.join(", ") : String(job.skills || ""),
      });

      await createApplication({
        userId: userProfile.uid,
        jobId: job.id,
        resumeURL: userProfile.resumeURL,
        resumeText: userProfile.resumeText,
        matchScore: Number(aiMatch.matchPercentage || 0),
        reasoning: aiMatch.reasoning || "",
        missingSkills: Array.isArray(aiMatch.missingSkills) ? aiMatch.missingSkills : [],
        biasFlags: getApplicationBiasFlags(userProfile),
      });

      toast.success(`Application submitted. Match Score: ${Number(aiMatch.matchPercentage || 0)}%`);
    } catch (error) {
      toast.error(error.message || "Application failed.");
    } finally {
      setBusyApplyId("");
    }
  };

  return (
    <main className="dashboard-grid">
      <section className="stats-row">
        <StatCard label="Open Jobs" value={scoredJobs.length} tone="neutral" />
        <StatCard label="Applications" value={applications.length} tone="neutral" />
        <StatCard
          label="Resume"
          value={userProfile.resumeURL ? "Uploaded" : "No resume uploaded"}
          tone={userProfile.resumeURL ? "good" : "warn"}
        />
      </section>

      <DashboardPanel title="Candidate Profile" icon={<FiUser />}>
        <form className="form-grid" onSubmit={handleProfileSave}>
          <label>
            Full Name
            <input
              type="text"
              value={profileForm.fullName}
              onChange={(event) =>
                setProfileForm((prev) => ({ ...prev, fullName: event.target.value }))
              }
              required
            />
          </label>

          <label>
            Gender
            <select
              value={profileForm.gender}
              onChange={(event) =>
                setProfileForm((prev) => ({ ...prev, gender: event.target.value }))
              }
            >
              <option value="undisclosed">Undisclosed</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="non-binary">Non-binary</option>
            </select>
          </label>

          <label>
            College Tier
            <select
              value={profileForm.collegeTier}
              onChange={(event) =>
                setProfileForm((prev) => ({ ...prev, collegeTier: event.target.value }))
              }
            >
              <option value="undisclosed">Undisclosed</option>
              <option value="tier1">Tier 1</option>
              <option value="tier2">Tier 2</option>
              <option value="tier3">Tier 3</option>
            </select>
          </label>

          <label>
            Years Experience
            <input
              type="number"
              min="0"
              value={profileForm.yearsExperience}
              onChange={(event) =>
                setProfileForm((prev) => ({ ...prev, yearsExperience: event.target.value }))
              }
            />
          </label>

          <button type="submit" className="primary-btn" disabled={savingProfile}>
            {savingProfile ? "Saving..." : "Save Profile"}
          </button>
        </form>
      </DashboardPanel>

      <DashboardPanel title="Resume Upload" icon={<FiFileText />}>
        <div className="resume-upload-row">
          <input
            type="file"
            accept=".pdf,application/pdf"
            onChange={(event) => setResumeFile(event.target.files?.[0] || null)}
          />
          <button
            type="button"
            className="primary-btn"
            onClick={handleResumeUpload}
            disabled={uploadingResume}
          >
            {uploadingResume ? "Uploading..." : "Upload PDF"}
          </button>
        </div>

        {!userProfile.resumeURL ? (
          <p className="empty-text">No resume uploaded</p>
        ) : (
          <p className="muted">Resume connected. Applications will attach this PDF automatically.</p>
        )}

        {extractedSkills.length > 0 ? (
          <div className="skills-tags-wrap">
            {extractedSkills.map((skill) => (
              <span key={skill} className="skill-tag">
                {skill}
              </span>
            ))}
          </div>
        ) : userProfile.resumeURL ? (
          <p className="empty-text">No matching skills were extracted from this resume.</p>
        ) : null}

        {resumeFeedback ? <p className="success-text resume-feedback">{resumeFeedback}</p> : null}
      </DashboardPanel>

      <DashboardPanel title="Available Jobs" icon={<FiBriefcase />}>
        {!jobsReady ? <p>Loading jobs...</p> : null}
        {jobsReady && scoredJobs.length === 0 ? <p className="empty-text">No jobs available yet.</p> : null}
        <div className="job-grid">
          {scoredJobs.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              onApply={handleApply}
              isApplying={busyApplyId === job.id}
              isApplied={appliedJobIds.has(job.id)}
              disabledBecauseNoResume={!userProfile.resumeURL}
            />
          ))}
        </div>
      </DashboardPanel>

      <DashboardPanel title="My Applications" icon={<FiUserCheck />}>
        {!applicationsReady ? <p>Loading applications...</p> : null}
        {applicationsReady && applications.length === 0 ? (
          <p className="empty-text">No applications yet.</p>
        ) : null}
        <div className="simple-list">
          {applications.map((application) => {
            const job = jobsById[application.jobId];
            return (
              <article key={application.id} className="list-item">
                <h4>{job?.title || "Job unavailable"}</h4>
                <p>{job?.description || "Job description unavailable"}</p>
                <p>Match Score: {Number(application.matchScore || 0)}%</p>
                <p>Reasoning: {application.reasoning || "Pending AI reasoning."}</p>
                <p>Applied At: {formatDate(application.createdAt)}</p>
                <p>Decision: {application.decision || "pending"}</p>
              </article>
            );
          })}
        </div>
      </DashboardPanel>
    </main>
  );
}

export default CandidateDashboard;
