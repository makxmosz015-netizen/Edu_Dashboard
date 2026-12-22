// =========================================================
// auth.js
// Shared login helpers used by every page.
// =========================================================
import { auth, db, STUDENT_EMAIL_DOMAIN } from "./firebase-config.js";
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { feeKey, isBlocked } from "./fee-tools.js";

// Is this student locked out for unpaid fees?
async function feesBlocked(uid, profile) {
  if (profile.role !== "student") return false;
  try {
    const snapshot = await getDoc(doc(db, "fees", feeKey(uid, profile)));
    return snapshot.exists() && isBlocked(snapshot.data());
  } catch (error) {
    return false; // the database rules still refuse the report card
  }
}

// Turn what the person typed into an email.
// Teachers type a real email (has "@"). Students type an ID (no "@").
// Parents type their phone number.
function toEmail(loginName, role) {
  if (role === "parent") {
    let n = loginName.replace(/\D/g, "");
    if (n.length === 11 && n.startsWith("0")) n = "234" + n.slice(1);
    return n + "@parents." + STUDENT_EMAIL_DOMAIN;
  }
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
    toEmail(loginName, expectedRole),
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

  if (await feesBlocked(result.user.uid, profile)) {
    await signOut(auth);
    throw new Error("fees-owing");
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

    if (await feesBlocked(user.uid, profile)) {
      await signOut(auth);
      window.location.href = "login.html?fees=1";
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

    if (await feesBlocked(user.uid, profile)) {
      await signOut(auth);
      window.location.href = "login.html?fees=1";
      return;
    }

    onReady(user, profile);
  });
}

// CHANGE PASSWORD (for whoever is logged in).
// Firebase wants the current password again first, as a safety check.
export async function changePassword(currentPassword, newPassword) {
  const user = auth.currentUser;
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
}

// Plain-English message for a password error
export function passwordErrorMessage(error) {
  if (
    error.code === "auth/invalid-credential" ||
    error.code === "auth/wrong-password"
  ) {
    return "Your current password is wrong.";
  }
  if (error.code === "auth/weak-password") {
    return "The new password must be at least 6 characters.";
  }
  if (error.code === "auth/too-many-requests") {
    return "Too many attempts. Please wait a few minutes and try again.";
  }
  return "Could not change the password. Check your internet and try again.";
}

// LOGOUT
export async function logout() {
  await signOut(auth);
  window.location.href = "login.html";
}
