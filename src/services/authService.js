import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase";

function normalizeRole(role) {
  return role === "recruiter" ? "recruiter" : "candidate";
}

function toNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function signupUser(payload) {
  const { email, password, role, fullName, gender, collegeTier, yearsExperience, skills } = payload;
  const credential = await createUserWithEmailAndPassword(auth, email, password);

  const profile = {
    uid: credential.user.uid,
    email: credential.user.email,
    role: normalizeRole(role),
    fullName: fullName?.trim() || "",
    gender: gender || "undisclosed",
    collegeTier: collegeTier || "undisclosed",
    yearsExperience: toNumber(yearsExperience),
    skills: Array.isArray(skills)
      ? skills.filter(Boolean)
      : String(skills || "")
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(db, "users", credential.user.uid), profile, { merge: true });
  return profile;
}

export async function ensureUserProfile(uid, email, role = "candidate") {
  await setDoc(
    doc(db, "users", uid),
    {
      uid,
      email: email || "",
      role: normalizeRole(role),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export function loginUser(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export function logoutUser() {
  return signOut(auth);
}

export function subscribeToAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

export function subscribeToUserProfile(uid, onData, onError) {
  return onSnapshot(
    doc(db, "users", uid),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }

      onData({
        uid: snapshot.id,
        ...snapshot.data(),
      });
    },
    onError
  );
}

export async function updateUserProfile(uid, payload) {
  await setDoc(
    doc(db, "users", uid),
    {
      ...payload,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}
