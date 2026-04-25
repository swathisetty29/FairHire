import {
  collection,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  doc,
  addDoc,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { db, storage } from "../firebase";

function withId(docSnapshot) {
  return {
    id: docSnapshot.id,
    ...docSnapshot.data(),
  };
}

function subscribeToQuery(queryRef, onData, onError) {
  return onSnapshot(
    queryRef,
    (snapshot) => {
      onData(snapshot.docs.map(withId));
    },
    onError
  );
}

export async function saveResumeForUser(uid, file, resumeText, skills = []) {
  const safeName = `${Date.now()}-${file.name.replace(/\s+/g, "_")}`;
  const storageRef = ref(storage, `resumes/${uid}/${safeName}`);
  await uploadBytes(storageRef, file);

  const resumeURL = await getDownloadURL(storageRef);

  await setDoc(
    doc(db, "users", uid),
    {
      resumeURL,
      resumeText,
      skills: Array.isArray(skills) ? skills : [],
      resumeUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  return { resumeURL, resumeText, skills };
}

export async function createJob(payload) {
  const refDoc = await addDoc(collection(db, "jobs"), {
    title: payload.title,
    skills: payload.skills,
    description: payload.description,
    createdBy: payload.createdBy,
    createdAt: serverTimestamp(),
  });

  return refDoc.id;
}

export function subscribeToUsers(onData, onError) {
  return subscribeToQuery(collection(db, "users"), onData, onError);
}

export function subscribeToJobs(onData, onError) {
  return subscribeToQuery(collection(db, "jobs"), onData, onError);
}

export function subscribeToRecruiterJobs(recruiterUid, onData, onError) {
  const jobsQuery = query(collection(db, "jobs"), where("createdBy", "==", recruiterUid));
  return subscribeToQuery(jobsQuery, onData, onError);
}

export function subscribeToApplications(onData, onError) {
  return subscribeToQuery(collection(db, "applications"), onData, onError);
}

export function subscribeToApplicationsByUser(userId, onData, onError) {
  const appQuery = query(collection(db, "applications"), where("userId", "==", userId));
  return subscribeToQuery(appQuery, onData, onError);
}

export async function createApplication(payload) {
  const applicationId = `${payload.userId}_${payload.jobId}`;
  await setDoc(
    doc(db, "applications", applicationId),
    {
      userId: payload.userId,
      jobId: payload.jobId,
      resumeURL: payload.resumeURL,
      createdAt: serverTimestamp(),
      timestamp: serverTimestamp(),
      decision: "pending",
      matchScore: Number(payload.matchScore || 0),
      reasoning: String(payload.reasoning || ""),
      missingSkills: Array.isArray(payload.missingSkills) ? payload.missingSkills : [],
      biasFlags: payload.biasFlags || [],
      resumeText: payload.resumeText || "",
    },
    { merge: true }
  );

  return applicationId;
}

export async function updateApplicationDecision(applicationId, decision) {
  await setDoc(
    doc(db, "applications", applicationId),
    {
      decision,
      decisionUpdatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}
