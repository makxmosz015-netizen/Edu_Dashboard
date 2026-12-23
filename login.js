// =========================================================
// login.js - makes the login page work
// =========================================================
import { login } from "./auth.js";

const form = document.getElementById("login-form");
const nameLabel = document.getElementById("login-name-label");
const nameInput = document.getElementById("login-name");
const passwordInput = document.getElementById("password");
const message = document.getElementById("message");

// Change the label when Student / Teacher is picked
form.addEventListener("change", function (event) {
  if (event.target.name !== "role") return;

  if (event.target.value === "teacher" || event.target.value === "admin") {
    nameLabel.textContent = "Email address";
  } else if (event.target.value === "parent") {
    nameLabel.textContent = "Phone number";
  } else {
    nameLabel.textContent = "Student ID";
  }
  nameInput.value = "";
  message.textContent = "";
});

const FEES_MESSAGE = "Your school fees are not complete. Please pay the balance to the school to view your results.";
if (new URLSearchParams(window.location.search).has("fees")) message.textContent = FEES_MESSAGE;

// Turn Firebase's technical errors into plain English
function friendlyMessage(error, role) {
  if (error.message === "fees-owing") {
    return FEES_MESSAGE;
  }
  if (error.message === "account-disabled") {
    return "This account has been deactivated. Please contact the school.";
  }
  if (error.message === "no-profile") {
    return "This account is not set up yet. Please contact the school.";
  }
  if (error.message === "wrong-role") {
    return "This is not a " + role + " account. Pick the other option above.";
  }
  if (
    error.code === "auth/invalid-credential" ||
    error.code === "auth/invalid-email" ||
    error.code === "auth/user-not-found" ||
    error.code === "auth/wrong-password"
  ) {
    return "Wrong login details or password. Please try again.";
  }
  if (error.code === "auth/too-many-requests") {
    return "Too many attempts. Please wait a few minutes and try again.";
  }
  return "Something went wrong. Check your internet and try again.";
}

// When "Log In" is pressed
form.addEventListener("submit", async function (event) {
  event.preventDefault(); // stop the page reloading

  const role = form.elements.role.value;
  message.textContent = "";

  try {
    await login(nameInput.value, passwordInput.value, role);

    // Success: go to the right portal
    if (role === "admin") {
      window.location.href = "admin.html";
    } else if (role === "teacher") {
      window.location.href = "teacher.html";
    } else if (role === "parent") {
      window.location.href = "parent.html";
    } else {
      window.location.href = "student.html";
    }
  } catch (error) {
    message.textContent = friendlyMessage(error, role);
  }
});

// Opened from an ID card QR code: fill in who it is (password still needed)
const card = new URLSearchParams(window.location.search);
const cardRole = form.querySelector('input[name="role"][value="' + (card.get("role") || "").replace(/[^a-z]/g, "") + '"]');
if (cardRole && card.get("id")) {
  cardRole.checked = true;
  cardRole.dispatchEvent(new Event("change", { bubbles: true }));
  nameInput.value = card.get("id");
  passwordInput.focus();
}
