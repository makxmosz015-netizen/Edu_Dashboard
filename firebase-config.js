// firebase-config.js - connects the website to the RIGHT school's Firebase
//
// Every school has its own Firebase (see school-config.js). When a school types
// its PIN, the site remembers the school code, and from then on this file
// connects to that school's database only. Schools never see each other's data.
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export let auth = null;
export let db = null;

// Students log in with an ID; this ending turns it into an email
export let STUDENT_EMAIL_DOMAIN = "students.school";

// Connect to one school's Firebase. Returns false if the code is unknown.
export function useSchool(code) {
  const school = (window.SCHOOLS || {})[code];
  if (!school || !school.firebase) return false;

  const app = getApps().find(function (a) { return a.name === code; }) || initializeApp(school.firebase, code);
  auth = getAuth(app);
  db = getFirestore(app);
  STUDENT_EMAIL_DOMAIN = school.studentEmailDomain || ("students." + code + ".school");
  return true;
}

// Remember which school this browser belongs to (done after a correct PIN).
export function rememberSchool(code) {
  try { localStorage.setItem("edu-school-code", code); } catch (error) { /* ignore */ }
  window.SCHOOL_CODE = code;
}

if (window.SCHOOL_CODE) {
  useSchool(window.SCHOOL_CODE);
} else if (!document.documentElement.hasAttribute("data-home")) {
  // No school chosen yet: go to the home page to enter the PIN.
  window.location.replace("index.html");
}
