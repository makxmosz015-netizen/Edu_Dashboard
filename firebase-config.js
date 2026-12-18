// firebase-config.js - connects the website to Firebase
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyC1snNPhdqyAGYc5DmcLCXbkMwKy_uldYA",
  authDomain: "school-results-7f5f1.firebaseapp.com",
  projectId: "school-results-7f5f1",
  storageBucket: "school-results-7f5f1.firebasestorage.app",
  messagingSenderId: "327579584222",
  appId: "1:327579584222:web:878fe1cc6aa022574c244f"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

// Students log in with an ID; this ending turns it into an email
export const STUDENT_EMAIL_DOMAIN = "students.nwis.school";
