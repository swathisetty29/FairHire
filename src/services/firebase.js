import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyCual7cWZZPRopVz-S5ByDncBBSiXVVH80",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "fairhire-ai-e1a01.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "fairhire-ai-e1a01",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "fairhire-ai-e1a01.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "965235782476",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:965235782476:web:c443fd7730d84d0b6255e9",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-RYMDJ9PRNY"
};

const requiredKeys = ["apiKey", "authDomain", "projectId", "appId"];
export const firebaseReady = requiredKeys.every((key) => Boolean(firebaseConfig[key]));

let auth = null;
let db = null;
let googleProvider = null;

if (firebaseReady) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  googleProvider = new GoogleAuthProvider();
}

export { auth, db, googleProvider };
