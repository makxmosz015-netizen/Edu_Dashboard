// =========================================================
// firebase-config.js
// Connects your website to Firebase.
// Paste YOUR values from the Firebase console where it says PASTE_HERE.
// (These values are not secret. Your security comes from firestore.rules.)
// =========================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "PASTE_HERE",
  authDomain: "PASTE_HERE",
  projectId: "PASTE_HERE",
  storageBucket: "PASTE_HERE",
  messagingSenderId: "PASTE_HERE",
  appId: "PASTE_HERE"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app); // handles logins
export const db = getFirestore(app); // the database

// Students log in with a Student ID, not an email.
// Firebase needs an email, so we quietly add this ending to the ID.
// Example: student ID "nwis001" becomes "nwis001@students.nwis.school"
export const STUDENT_EMAIL_DOMAIN = "students.nwis.school";
