import { useEffect, useMemo, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import {
  FiActivity,
  FiAlertTriangle,
  FiBarChart2,
  FiCheckCircle,
  FiCpu,
  FiDownload,
  FiFileText,
  FiLayers,
  FiLogOut,
  FiMenu,
  FiPlayCircle,
  FiShield,
  FiTarget,
  FiUpload,
  FiUploadCloud,
  FiUser
} from "react-icons/fi";
import toast, { Toaster } from "react-hot-toast";
import { useAuth } from "./state/AuthContext.jsx";
import {
  getBiasAnalysis,
  getDashboard,
  getFairness,
  getReportLink,
  getXai,
  mitigateBias,
  trainModel,
  uploadDataset
} from "./services/api";
import { saveReportMeta } from "./services/firestore";

const links = [
  { path: "/dashboard", label: "Dashboard", icon: FiActivity },
  { path: "/upload", label: "Upload Data", icon: FiUploadCloud },
  { path: "/bias-analysis", label: "Bias Analysis", icon: FiBarChart2 },
  { path: "/model-training", label: "Model Training", icon: FiCpu },
  { path: "/fairness-audit", label: "Fairness Audit", icon: FiShield },
  { path: "/xai", label: "Explainable AI", icon: FiLayers },
  { path: "/mitigation", label: "Mitigation", icon: FiAlertTriangle },
  { path: "/reports", label: "Reports", icon: FiFileText }
];

const socketUrl = (import.meta.env.VITE_WS_BASE_URL || "ws://127.0.0.1:8000").replace(/\/$/, "");
const AUDIT_STEPS = [
  { key: "upload", label: "Upload dataset", icon: FiUpload },
  { key: "bias", label: "Bias analysis", icon: FiBarChart2 },
  { key: "training", label: "Model training", icon: FiCpu },
  { key: "fairness", label: "Fairness audit", icon: FiShield },
  { key: "xai", label: "XAI explanation", icon: FiLayers },
  { key: "mitigation", label: "Apply mitigation", icon: FiTarget },
  { key: "dashboard", label: "Refresh dashboard", icon: FiActivity }
];

const useLiveEvents = () => {
  const [events, setEvents] = useState([]);
  useEffect(() => {
    const ws = new WebSocket(`${socketUrl}/ws/status`);
    ws.onmessage = (event) => {
      const payload = JSON.parse(event.data);
      setEvents((prev) => [payload, ...prev].slice(0, 20));
    };
    return () => ws.close();
  }, []);
  return events;
};

const AuthPage = ({ mode }) => {
  const { login, signup, loginWithGoogle, forgotPassword, firebaseReady } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      if (mode === "signup") {
        await signup(form.name, form.email, form.password);
      } else if (mode === "forgot") {
        await forgotPassword(form.email);
        setMessage("Password reset link sent to your email.");
        return;
      } else {
        await login(form.email, form.password);
      }
      navigate("/dashboard");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid place-items-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/20 bg-white/70 p-6 shadow-xl backdrop-blur">
        <h1 className="text-2xl font-bold text-slate-800">
          {mode === "signup" ? "Create Account" : mode === "forgot" ? "Forgot Password" : "Welcome Back"}
        </h1>
        <p className="mb-4 text-sm text-slate-600">FairHire AI bias detection dashboard access.</p>
        <form onSubmit={submit} className="space-y-3">
          {mode === "signup" ? (
            <input
              className="w-full rounded-lg border border-slate-300 p-2"
              placeholder="Full name"
              value={form.name}
              onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
            />
          ) : null}
          <input
            className="w-full rounded-lg border border-slate-300 p-2"
            placeholder="Email"
            type="email"
            value={form.email}
            onChange={(e) => setForm((s) => ({ ...s, email: e.target.value }))}
          />
          {mode !== "forgot" ? (
            <input
              className="w-full rounded-lg border border-slate-300 p-2"
              placeholder="Password"
              type="password"
              value={form.password}
              onChange={(e) => setForm((s) => ({ ...s, password: e.target.value }))}
            />
          ) : null}
          <button className="w-full rounded-lg bg-slate-900 p-2 font-semibold text-white" disabled={submitting}>
            {submitting ? "Please wait..." : mode === "signup" ? "Sign Up" : mode === "forgot" ? "Send Link" : "Login"}
          </button>
        </form>
        {mode === "login" ? (
          <button
            onClick={async () => {
              try {
                await loginWithGoogle();
                navigate("/dashboard");
              } catch (err) {
                setError(err.message);
              }
            }}
            className="mt-3 w-full rounded-lg border border-slate-300 p-2"
          >
            Continue with Google
          </button>
        ) : null}
        <div className="mt-4 flex justify-between text-sm">
          <button onClick={() => navigate("/login")} className="text-slate-700">Login</button>
          <button onClick={() => navigate("/signup")} className="text-slate-700">Signup</button>
          <button onClick={() => navigate("/forgot-password")} className="text-slate-700">Forgot Password?</button>
        </div>
        {error ? <p className="mt-3 rounded bg-red-50 p-2 text-sm text-red-700">{error}</p> : null}
        {message ? <p className="mt-3 rounded bg-emerald-50 p-2 text-sm text-emerald-700">{message}</p> : null}
        {!firebaseReady ? (
          <p className="mt-3 rounded bg-amber-50 p-2 text-xs text-amber-700">
            Firebase env is missing. Running in local demo mode.
          </p>
        ) : null}
      </div>
    </div>
  );
};

const AppShell = () => {
  const { user, logout, firebaseReady } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const events = useLiveEvents();
  const [datasetFile, setDatasetFile] = useState(null);
  const [preview, setPreview] = useState([]);
  const [uploadState, setUploadState] = useState({ status: "", progress: 0 });
  const [bias, setBias] = useState(null);
  const [training, setTraining] = useState(null);
  const [fairness, setFairnessData] = useState(null);
  const [xai, setXai] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [mitigation, setMitigation] = useState(null);
  const [mitigationInput, setMitigationInput] = useState({
    remove_sensitive: false,
    reweighing: true,
    adjust_threshold: true
  });
  const [loadingMap, setLoadingMap] = useState({
    dashboard: false,
    upload: false,
    bias: false,
    training: false,
    fairness: false,
    xai: false,
    mitigation: false,
    report: false
  });
  const [errorMap, setErrorMap] = useState({
    dashboard: "",
    upload: "",
    bias: "",
    training: "",
    fairness: "",
    xai: "",
    mitigation: "",
    report: ""
  });
  const [auditState, setAuditState] = useState({
    running: false,
    currentStep: "",
    completed: [],
    message: ""
  });

  useEffect(() => {
    if (datasetFile) {
      datasetFile.text().then((text) => {
        const lines = text.split("\n").slice(0, 6).map((line) => line.split(","));
        setPreview(lines);
      });
    }
  }, [datasetFile]);

  const extractError = (err, fallback) => err?.response?.data?.detail || err?.message || fallback;
  const setLoading = (key, value) => setLoadingMap((prev) => ({ ...prev, [key]: value }));
  const setError = (key, value) => setErrorMap((prev) => ({ ...prev, [key]: value }));
  const logAndExtractError = (err, fallback) => {
    console.error(err);
    return extractError(err, fallback);
  };

  const fetchDashboard = async () => {
    setLoading("dashboard", true);
    setError("dashboard", "");
    try {
      const data = await getDashboard();
      setDashboard(data);
      return data;
    } catch (err) {
      setError("dashboard", logAndExtractError(err, "Failed to load dashboard metrics."));
      throw err;
    } finally {
      setLoading("dashboard", false);
    }
  };

  useEffect(() => {
    fetchDashboard().catch(() => {});
  }, []);

  const lastProgress = useMemo(() => events.find((evt) => typeof evt.progress === "number"), [events]);

  const handleUpload = async () => {
    if (!datasetFile) {
      toast.error("Please select a CSV file first.");
      return;
    }
    const loadingToast = toast.loading("Uploading dataset...");
    setLoading("upload", true);
    setError("upload", "");
    try {
      setUploadState({ status: "Uploading...", progress: 20 });
      const data = await uploadDataset(datasetFile, user?.uid || "anonymous");
      setUploadState({ status: `Uploaded: ${data.filename} (${data.rows} rows)`, progress: 100 });
      toast.success("Upload successful ✅", { id: loadingToast });
      return data;
    } catch (err) {
      setUploadState({ status: "", progress: 0 });
      const message = logAndExtractError(err, "Upload failed.");
      setError("upload", message);
      toast.error(`Upload failed ❌ ${message}`, { id: loadingToast });
      throw err;
    } finally {
      setLoading("upload", false);
    }
  };

  const handleBias = async () => {
    const loadingToast = toast.loading("Running bias analysis...");
    setLoading("bias", true);
    setError("bias", "");
    try {
      const data = await getBiasAnalysis();
      setBias(data);
      toast.success("Bias analysis completed 📊", { id: loadingToast });
      return data;
    } catch (err) {
      const message = logAndExtractError(err, "Bias analysis failed.");
      setError("bias", message);
      toast.error(`Bias analysis failed ❌ ${message}`, { id: loadingToast });
      throw err;
    } finally {
      setLoading("bias", false);
    }
  };

  const handleTrain = async () => {
    const loadingToast = toast.loading("Training model...");
    setLoading("training", true);
    setError("training", "");
    try {
      const data = await trainModel({ model_type: "logistic" });
      setTraining(data);
      await fetchDashboard();
      toast.success("Model training completed 🤖", { id: loadingToast });
      return data;
    } catch (err) {
      const message = logAndExtractError(err, "Model training failed.");
      setError("training", message);
      toast.error(`Model training failed ❌ ${message}`, { id: loadingToast });
      throw err;
    } finally {
      setLoading("training", false);
    }
  };

  const handleFairness = async () => {
    const loadingToast = toast.loading("Running fairness audit...");
    setLoading("fairness", true);
    setError("fairness", "");
    try {
      const data = await getFairness();
      setFairnessData(data);
      await fetchDashboard();
      toast.success("Fairness audit completed ⚖️", { id: loadingToast });
      return data;
    } catch (err) {
      const message = logAndExtractError(err, "Fairness audit failed.");
      setError("fairness", message);
      toast.error(`Fairness audit failed ❌ ${message}`, { id: loadingToast });
      throw err;
    } finally {
      setLoading("fairness", false);
    }
  };

  const handleXai = async () => {
    const loadingToast = toast.loading("Generating SHAP explanations...");
    setLoading("xai", true);
    setError("xai", "");
    try {
      const data = await getXai();
      setXai(data);
      toast.success("XAI completed 🧠", { id: loadingToast });
      return data;
    } catch (err) {
      const message = logAndExtractError(err, "XAI generation failed.");
      setError("xai", message);
      toast.error(`XAI failed ❌ ${message}`, { id: loadingToast });
      throw err;
    } finally {
      setLoading("xai", false);
    }
  };

  const handleMitigation = async () => {
    const loadingToast = toast.loading("Applying mitigation...");
    setLoading("mitigation", true);
    setError("mitigation", "");
    try {
      const data = await mitigateBias(mitigationInput);
      setMitigation(data);
      await handleFairness();
      toast.success("Mitigation completed 🛠️", { id: loadingToast });
      return data;
    } catch (err) {
      const message = logAndExtractError(err, "Bias mitigation failed.");
      setError("mitigation", message);
      toast.error(`Mitigation failed ❌ ${message}`, { id: loadingToast });
      throw err;
    } finally {
      setLoading("mitigation", false);
    }
  };

  const handleReport = async () => {
    const loadingToast = toast.loading("Generating report PDF...");
    setLoading("report", true);
    setError("report", "");
    try {
      const data = await getReportLink();
      if (user?.uid) await saveReportMeta(user.uid, data);
      window.open(data.download_url, "_blank", "noopener,noreferrer");
      toast.success("Report generated ✅", { id: loadingToast });
      return data;
    } catch (err) {
      const message = logAndExtractError(err, "Report generation failed.");
      setError("report", message);
      toast.error(`Report failed ❌ ${message}`, { id: loadingToast });
      throw err;
    } finally {
      setLoading("report", false);
    }
  };

  const runFullAudit = async () => {
    if (auditState.running) return;
    const flowToast = toast.loading("Running full audit flow...");
    setAuditState({ running: true, currentStep: "", completed: [], message: "Starting full audit..." });
    try {
      const runStep = async (key, label, fn) => {
        setAuditState((prev) => ({ ...prev, currentStep: key, message: `${label} in progress...` }));
        await fn();
        setAuditState((prev) => ({ ...prev, completed: [...prev.completed, key], message: `${label} complete` }));
      };

      if (datasetFile) {
        await runStep("upload", "Dataset upload", handleUpload);
      } else {
        setAuditState((prev) => ({
          ...prev,
          completed: [...prev.completed, "upload"],
          message: "Dataset upload skipped (no file selected)."
        }));
      }
      await runStep("bias", "Bias analysis", handleBias);
      await runStep("training", "Model training", handleTrain);
      await runStep("fairness", "Fairness audit", handleFairness);
      await runStep("xai", "XAI", handleXai);
      await runStep("mitigation", "Mitigation", handleMitigation);
      await runStep("dashboard", "Dashboard refresh", fetchDashboard);
      toast.success("Full audit completed successfully 🚀", { id: flowToast });
    } catch (err) {
      const message = logAndExtractError(err, "Full audit failed.");
      setAuditState((prev) => ({ ...prev, message }));
      toast.error(`Full audit stopped ❌ ${message}`, { id: flowToast });
    } finally {
      setAuditState((prev) => ({ ...prev, running: false, currentStep: "" }));
    }
  };

  const active = links.find((item) => item.path === location.pathname);
  const globalBusy = auditState.running || Object.values(loadingMap).some(Boolean);

  return (
    <div className="flex min-h-screen bg-slate-100">
      <aside className="hidden w-64 flex-col border-r border-slate-200 bg-white p-4 lg:flex">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-slate-800"><FiMenu /> FairHire AI</h2>
        <nav className="space-y-1">
          {links.map((item) => (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left ${
                location.pathname === item.path ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <item.icon />
              {item.label}
            </button>
          ))}
        </nav>
      </aside>
      <main className="flex-1 p-4 lg:p-6">
        <header className="mb-4 flex items-center justify-between rounded-xl bg-white p-3 shadow">
          <div>
            <p className="text-xs uppercase text-slate-500">Page</p>
            <h1 className="text-xl font-semibold text-slate-800">{active?.label || "Dashboard"}</h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1 text-sm text-slate-600"><FiUser /> {user?.displayName || user?.email}</span>
            <button onClick={logout} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"><FiLogOut className="inline" /> Logout</button>
          </div>
        </header>

        <div className="mb-4 rounded-xl bg-white p-3 shadow">
          <h1 className="text-lg font-semibold text-slate-800">FairHire AI Loaded</h1>
          {!firebaseReady ? (
            <p className="text-xs text-amber-700">Demo mode is active until Firebase config is added.</p>
          ) : null}
          <p className="text-sm font-semibold text-slate-700">Live Events</p>
          <p className="text-xs text-slate-500">{events[0]?.message || "Waiting for backend updates..."}</p>
          {lastProgress ? <div className="mt-2 h-2 rounded bg-slate-200"><div className="h-2 rounded bg-blue-600" style={{ width: `${lastProgress.progress}%` }} /></div> : null}
        </div>

        <Routes>
          <Route
            path="/dashboard"
            element={
              <DashboardPage
                dashboard={dashboard}
                refresh={fetchDashboard}
                fairness={fairness}
                training={training}
                loading={loadingMap.dashboard}
                error={errorMap.dashboard}
                onRunFullAudit={runFullAudit}
                auditState={auditState}
                busy={globalBusy}
              />
            }
          />
          <Route
            path="/upload"
            element={
              <UploadPage
                datasetFile={datasetFile}
                setDatasetFile={setDatasetFile}
                preview={preview}
                uploadState={uploadState}
                onUpload={handleUpload}
                loading={loadingMap.upload}
                error={errorMap.upload}
                busy={globalBusy}
              />
            }
          />
          <Route
            path="/bias-analysis"
            element={<BiasPage bias={bias} refresh={handleBias} loading={loadingMap.bias} error={errorMap.bias} busy={globalBusy} />}
          />
          <Route
            path="/model-training"
            element={<TrainingPage training={training} onTrain={handleTrain} loading={loadingMap.training} error={errorMap.training} busy={globalBusy} />}
          />
          <Route
            path="/fairness-audit"
            element={<FairnessPage fairness={fairness} refresh={handleFairness} loading={loadingMap.fairness} error={errorMap.fairness} busy={globalBusy} />}
          />
          <Route path="/xai" element={<XaiPage xai={xai} refresh={handleXai} loading={loadingMap.xai} error={errorMap.xai} busy={globalBusy} />} />
          <Route
            path="/mitigation"
            element={
              <MitigationPage
                input={mitigationInput}
                setInput={setMitigationInput}
                mitigation={mitigation}
                onApply={handleMitigation}
                loading={loadingMap.mitigation}
                error={errorMap.mitigation}
                busy={globalBusy}
              />
            }
          />
          <Route
            path="/reports"
            element={
              <ReportsPage
                onDownload={handleReport}
                loading={loadingMap.report}
                error={errorMap.report}
                busy={globalBusy}
              />
            }
          />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </main>
    </div>
  );
};

const RequireAuth = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="grid min-h-screen place-items-center">Loading...</div>;
  return user ? children : <Navigate to="/login" replace />;
};

const DashboardPage = ({ dashboard, refresh, fairness, training, loading, error, onRunFullAudit, auditState, busy }) => (
  <section className="space-y-4">
    <div className="flex flex-wrap items-center gap-3">
      <button onClick={refresh} disabled={loading || busy} className="rounded-lg bg-slate-900 px-4 py-2 text-white disabled:opacity-60">
        {loading ? "Refreshing..." : "Refresh Dashboard"}
      </button>
      <button
        onClick={onRunFullAudit}
        disabled={auditState.running}
        className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <FiPlayCircle />
        {auditState.running ? "Running Full Audit..." : "Run Full Audit 🚀"}
      </button>
    </div>
    {error ? <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p> : null}
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-all">
      <p className="mb-3 text-sm font-semibold text-slate-700">Full Audit Progress</p>
      <div className="grid gap-2 md:grid-cols-2">
        {AUDIT_STEPS.map((step) => {
          const done = auditState.completed.includes(step.key);
          const active = auditState.currentStep === step.key;
          return (
            <div
              key={step.key}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                done
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : active
                    ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                    : "border-slate-200 bg-slate-50 text-slate-600"
              }`}
            >
              {done ? <FiCheckCircle /> : <step.icon className={active ? "animate-pulse" : ""} />}
              <span>{step.label}</span>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-slate-600">{auditState.message || "Click Run Full Audit to execute all backend stages."}</p>
    </div>
    <div className="grid gap-4 md:grid-cols-4">
      <MetricCard title="Fairness Score" value={`${Math.round(dashboard?.fairness_score || 0)}/100`} />
      <MetricCard title="Alerts" value={dashboard?.alerts?.length || 0} />
      <MetricCard title="Accuracy" value={training?.accuracy ? training.accuracy.toFixed(3) : "-"} />
      <MetricCard title="Demographic Parity Diff" value={fairness?.demographic_parity_difference?.toFixed?.(3) || "-"} />
    </div>
    {dashboard?.alerts?.length ? (
      <div className="rounded-xl bg-amber-50 p-3 text-amber-700">{dashboard.alerts.join(" | ")}</div>
    ) : null}
  </section>
);

const UploadPage = ({ datasetFile, setDatasetFile, preview, uploadState, onUpload, loading, error, busy }) => (
  <section className="space-y-4">
    <label className="grid place-items-center rounded-xl border-2 border-dashed border-slate-300 bg-white p-10 text-slate-500">
      Drag & drop CSV or click
      <input type="file" accept=".csv" className="hidden" onChange={(e) => setDatasetFile(e.target.files?.[0] || null)} />
    </label>
    {datasetFile ? <p className="text-sm text-slate-700">Selected: {datasetFile.name}</p> : null}
    <button onClick={onUpload} disabled={loading || busy || !datasetFile} className="rounded-lg bg-slate-900 px-4 py-2 text-white disabled:opacity-60">
      {loading ? "Uploading..." : "Upload to Storage"}
    </button>
    {error ? <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p> : null}
    {uploadState.status ? (
      <div className="rounded-xl bg-white p-3 shadow">
        <p className="text-sm">{uploadState.status}</p>
        <div className="mt-2 h-2 rounded bg-slate-200"><div className="h-2 rounded bg-emerald-600" style={{ width: `${uploadState.progress}%` }} /></div>
      </div>
    ) : null}
    {preview.length ? (
      <div className="overflow-auto rounded-xl bg-white p-3 shadow">
        <table className="min-w-full text-sm">
          <tbody>{preview.map((row, i) => <tr key={i}>{row.map((c, j) => <td key={j} className="border-b p-1">{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    ) : null}
  </section>
);

const BiasPage = ({ bias, refresh, loading, error, busy }) => (
  <section className="space-y-4">
    <button onClick={refresh} disabled={loading || busy} className="rounded-lg bg-slate-900 px-4 py-2 text-white disabled:opacity-60">
      {loading ? "Running..." : "Run Bias Analysis"}
    </button>
    {error ? <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p> : null}
    <div className="grid gap-4 md:grid-cols-2">
      <MetricCard title="Bias Score" value={`${Math.round(bias?.bias_score || 0)}/100`} />
      <MetricCard title="Risk Level" value={bias?.risk_level || "-"} />
    </div>
    {bias?.gender_selection_rate?.length ? (
      <ChartCard title="Gender Selection Rate">
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={bias.gender_selection_rate}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="group" /><YAxis /><Tooltip />
            <Bar dataKey="selection_rate" fill="#334155" />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    ) : null}
    {bias?.college_distribution?.length ? (
      <ChartCard title="College Distribution">
        <ResponsiveContainer width="100%" height={300}>
          <PieChart>
            <Pie data={bias.college_distribution} dataKey="value" nameKey="name" outerRadius={110}>
              {bias.college_distribution.map((_, idx) => <Cell key={idx} fill={["#0f172a", "#334155", "#64748b", "#94a3b8"][idx % 4]} />)}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </ChartCard>
    ) : null}
  </section>
);

const TrainingPage = ({ training, onTrain, loading, error, busy }) => (
  <section className="space-y-4">
    <button onClick={onTrain} disabled={loading || busy} className="rounded-lg bg-slate-900 px-4 py-2 text-white disabled:opacity-60">
      {loading ? "Training..." : "Train Model"}
    </button>
    {error ? <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p> : null}
    <div className="grid gap-4 md:grid-cols-2">
      <MetricCard title="Accuracy" value={training?.accuracy ? training.accuracy.toFixed(3) : "-"} />
      <MetricCard title="Precision" value={training?.precision ? training.precision.toFixed(3) : "-"} />
    </div>
  </section>
);

const FairnessPage = ({ fairness, refresh, loading, error, busy }) => (
  <section className="space-y-4">
    <button onClick={refresh} disabled={loading || busy} className="rounded-lg bg-slate-900 px-4 py-2 text-white disabled:opacity-60">
      {loading ? "Auditing..." : "Run Fairness Audit"}
    </button>
    {error ? <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p> : null}
    <div className="grid gap-4 md:grid-cols-2">
      <MetricCard title="Demographic Parity Difference" value={fairness?.demographic_parity_difference?.toFixed?.(3) || "-"} />
      <MetricCard title="Equal Opportunity Difference" value={fairness?.equal_opportunity_difference?.toFixed?.(3) || "-"} />
    </div>
  </section>
);

const XaiPage = ({ xai, refresh, loading, error, busy }) => (
  <section className="space-y-4">
    <button onClick={refresh} disabled={loading || busy} className="rounded-lg bg-slate-900 px-4 py-2 text-white disabled:opacity-60">
      {loading ? "Generating..." : "Generate SHAP Explanations"}
    </button>
    {error ? <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p> : null}
    {xai?.feature_importance?.length ? (
      <ChartCard title="Feature Importance">
        <ResponsiveContainer width="100%" height={320}>
          <BarChart data={xai.feature_importance}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="feature" interval={0} angle={-20} textAnchor="end" height={80} />
            <YAxis /><Tooltip />
            <Bar dataKey="importance" fill="#1d4ed8" />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    ) : null}
    <div className="rounded-xl bg-white p-3 shadow text-slate-700">{xai?.explanation_text || "Run XAI to view explanation text."}</div>
  </section>
);

const MitigationPage = ({ input, setInput, mitigation, onApply, loading, error, busy }) => (
  <section className="space-y-4">
    <div className="grid gap-2 rounded-xl bg-white p-4 shadow md:grid-cols-3">
      {Object.keys(input).map((key) => (
        <label key={key} className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={input[key]} onChange={(e) => setInput((s) => ({ ...s, [key]: e.target.checked }))} />
          {key.replaceAll("_", " ")}
        </label>
      ))}
    </div>
    <button onClick={onApply} disabled={loading || busy} className="rounded-lg bg-slate-900 px-4 py-2 text-white disabled:opacity-60">
      {loading ? "Applying..." : "Apply Fix"}
    </button>
    {error ? <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p> : null}
    <div className="grid gap-4 md:grid-cols-3">
      <MetricCard title="Before Fairness" value={mitigation?.before?.toFixed?.(2) || "-"} />
      <MetricCard title="After Fairness" value={mitigation?.after?.toFixed?.(2) || "-"} />
      <MetricCard title="Improvement %" value={mitigation?.improvement_pct?.toFixed?.(2) || "-"} />
    </div>
  </section>
);

const ReportsPage = ({ onDownload, loading, error, busy }) => (
  <section className="space-y-4">
    <button onClick={onDownload} disabled={loading || busy} className="rounded-lg bg-slate-900 px-4 py-2 text-white disabled:opacity-60">
      <FiDownload className="mr-2 inline" />
      {loading ? "Generating..." : "Download Report"}
    </button>
    {error ? <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p> : null}
  </section>
);

const MetricCard = ({ title, value }) => (
  <div className="rounded-xl bg-white p-4 shadow">
    <p className="text-xs uppercase text-slate-500">{title}</p>
    <h3 className="text-2xl font-bold text-slate-800">{value}</h3>
  </div>
);

const ChartCard = ({ title, children }) => (
  <div className="rounded-xl bg-white p-4 shadow">
    <p className="mb-3 text-sm font-semibold text-slate-700">{title}</p>
    {children}
  </div>
);

const App = () => (
  <>
    <Toaster position="top-right" toastOptions={{ duration: 3000 }} />
    <Routes>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/signup" element={<AuthPage mode="signup" />} />
      <Route path="/forgot-password" element={<AuthPage mode="forgot" />} />
      <Route
        path="/*"
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      />
    </Routes>
  </>
);

export default App;
