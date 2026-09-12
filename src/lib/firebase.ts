import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  projectId: "resolute-epoch-8sjh2",
  appId: "1:497560638925:web:8ce39246d29169a342a084",
  apiKey: "AIzaSyBHrFcYp4JP0Y2kJP5CcWHjHsdAj3kSlMc",
  authDomain: "resolute-epoch-8sjh2.firebaseapp.com",
  storageBucket: "resolute-epoch-8sjh2.firebasestorage.app",
  messagingSenderId: "497560638925"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, "ai-studio-597d7277-8e74-4a5c-878b-5afaa687b258");
export const auth = getAuth(app);
