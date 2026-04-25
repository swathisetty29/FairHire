import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db, firebaseReady } from "./firebase";

export const upsertUserProfile = async (user) => {
  if (!firebaseReady || !db) return;
  await setDoc(
    doc(db, "users", user.uid),
    {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || "",
      lastLoginAt: serverTimestamp()
    },
    { merge: true }
  );
};

export const saveReportMeta = async (uid, payload) => {
  if (!firebaseReady || !db) return;
  const id = `${uid}_${Date.now()}`;
  await setDoc(doc(db, "reports", id), {
    ...payload,
    uid,
    createdAt: serverTimestamp()
  });
};
