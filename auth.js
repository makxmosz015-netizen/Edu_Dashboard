// =========================================================
// auth.js
// Shared login helpers used by every page.
// =========================================================
import { auth, db, STUDENT_EMAIL_DOMAIN } from "./firebase-config.js";
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Turn what the person typed into an email.
// Teachers type a real email (has "@"). Students type an ID (no "@").
function toEmail(loginName) {
  const text = loginName.trim().toLowerCase();
  if (text.includes("@")) return text;
  return text + "@" + STUDENT_EMAIL_DOMAIN;
}

// Read the person's profile (role, name) from the database.
// The profile lives in:  users / (their unique id)
async function getProfile(uid) {
  const snapshot = await getDoc(doc(db, "users", uid));
  if (snapshot.exists()) return snapshot.data();
  return null;
}

// LOGIN: check password, then check the role matches.
export async function login(loginName, password, expectedRole) {
  const result = await signInWithEmailAndPassword(
    auth,
    toEmail(loginName),
    password
  );

  const profile = await getProfile(result.user.uid);

  if (!profile) {
    await signOut(auth);
    throw new Error("no-profile"); // login exists but no profile in the database
  }

  if (profile.active === false) {
    await signOut(auth);
    throw new Error("account-disabled"); // student has left school
  }

  if (profile.role !== expectedRole) {
    await signOut(auth); // wrong portal, so log them straight out
    throw new Error("wrong-role");
  }
  return profile;
}

// GUARD: put this at the top of a private page.
// Not logged in, or wrong role? They are sent back to the login page.
export function requireRole(role, onReady) {
  onAuthStateChanged(auth, async function (user) {
    if (!user) {
      window.location.href = "login.html";
      return;
    }

    const profile = await getProfile(user.uid);

    if (!profile || profile.active === false || profile.role !== role) {
      await signOut(auth);
      window.location.href = "login.html";
      return;
    }

    onReady(user, profile); // everything is fine, show the page
  });
}

// GUARD for pages that BOTH teachers and students may open
// (the report card page). Any logged-in person with a profile gets in.
export function requireLogin(onReady) {
  onAuthStateChanged(auth, async function (user) {
    if (!user) {
      window.location.href = "login.html";
      return;
    }

    const profile = await getProfile(user.uid);

    if (!profile || profile.active === false) {
      await signOut(auth);
      window.location.href = "login.html";
      return;
    }

    onReady(user, profile);
  });
}

// LOGOUT
export async function logout() {
  await signOut(auth);
  window.location.href = "login.html";
}
