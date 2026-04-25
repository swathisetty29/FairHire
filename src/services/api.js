import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
});

export const uploadDataset = async (file, uid) => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("user_id", uid);
  const { data } = await api.post("/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" }
  });
  return data;
};

export const getBiasAnalysis = async () => (await api.get("/bias-analysis")).data;
export const trainModel = async (payload) => (await api.post("/train", payload)).data;
export const getFairness = async () => (await api.get("/fairness")).data;
export const mitigateBias = async (payload) => (await api.post("/mitigate", payload)).data;
export const getXai = async () => (await api.get("/xai")).data;
export const getDashboard = async () => (await api.get("/dashboard")).data;
export const getReportLink = async () => (await api.get("/report")).data;

export default api;
