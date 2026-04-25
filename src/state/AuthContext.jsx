import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile
} from "firebase/auth";
import { auth, firebaseReady, googleProvider } from "../services/firebase";
import { upsertUserProfile } from "../services/firestore";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!firebaseReady || !auth) {
      // Demo fallback prevents blank UI when Firebase env vars are missing.
      setUser({
        uid: "local-demo-user",
        email: "demo@fairhire.local",
        displayName: "Demo User"
      });
      setLoading(false);
      return () => {};
    }
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
    return unsub;
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      firebaseReady,
      signup: async (name, email, password) => {
        if (!firebaseReady || !auth) {
          setUser({ uid: "local-demo-user", email, displayName: name || "Demo User" });
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        if (name) {
          await updateProfile(cred.user, { displayName: name });
        }
        await upsertUserProfile({ ...cred.user, displayName: name });
      },
      login: async (email, password) => {
        if (!firebaseReady || !auth) {
          setUser({ uid: "local-demo-user", email, displayName: "Demo User" });
          return;
        }
        const cred = await signInWithEmailAndPassword(auth, email, password);
        await upsertUserProfile(cred.user);
      },
      loginWithGoogle: async () => {
        if (!firebaseReady || !auth || !googleProvider) {
          setUser({ uid: "local-demo-user", email: "demo@fairhire.local", displayName: "Demo User" });
          return;
        }
        const cred = await signInWithPopup(auth, googleProvider);
        await upsertUserProfile(cred.user);
      },
      forgotPassword: async (email) => {
        if (!firebaseReady || !auth) return;
        return sendPasswordResetEmail(auth, email);
      },
      logout: async () => {
        if (!firebaseReady || !auth) {
          setUser(null);
          return;
        }
        return signOut(auth);
      }
    }),
    [loading, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
