import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  projectId: "gallopx-auth-host",
  appId: "1:1028235890774:web:2715425ff11b274958abf7",
  apiKey: "AIzaSyAdW2O255NW9AIV63WXGG75pQw-ddMPMLM",
  // STAGING flag: VITE_FIREBASE_AUTH_DOMAIN (build arg) overrides; unset = original Firebase domain (prod unchanged).
  authDomain: (import.meta as any).env?.VITE_FIREBASE_AUTH_DOMAIN || "gallopx-auth-host.firebaseapp.com",
  storageBucket: "gallopx-auth-host.firebasestorage.app",
  messagingSenderId: "1028235890774",
};

// Initialize Firebase (Spark project — Hosting + Auth; default Firestore)
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
