// =========================================================
// home.js - the home page (index.html)
//   "Log In" opens the PIN pop-up first.
//     right PIN, subscription running  -> the login page
//     wrong PIN                        -> "Not subscribed" pop-up
//     right PIN, subscription ended    -> "Subscription expired" pop-up
// =========================================================
import { checkAccess, loadSubscription, evaluate, markPinOk } from "./subscription.js";

const $ = function (id) { return document.getElementById(id); };

const loginLink = $("login-link");
const pinDialog = $("pin-dialog");
const pinForm = $("pin-form");
const pinInput = $("pin-input");
const pinMessage = $("pin-message");
const resultDialog = $("result-dialog");

let wrongTries = 0;
let lockedUntil = 0;

function openPin() {
  pinMessage.textContent = "";
  pinInput.value = "";
  pinDialog.showModal();
  pinInput.focus();
}

function showResult(title, text, canRetry) {
  $("result-title").textContent = title;
  $("result-text").textContent = text;
  $("result-retry").hidden = !canRetry;
  resultDialog.showModal();
}

loginLink.addEventListener("click", function (event) {
  event.preventDefault();
  openPin();
});

pinForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  if (Date.now() < lockedUntil) {
    pinMessage.textContent = "Too many wrong tries. Please wait a minute.";
    return;
  }

  $("pin-submit").disabled = true;
  const answer = await checkAccess(pinInput.value);
  $("pin-submit").disabled = false;

  if (answer.result === "ok") {
    markPinOk();
    window.location.href = "login.html";
    return;
  }

  pinDialog.close();

  if (answer.result === "expired") {
    showResult(
      "Subscription expired",
      "Your school's subscription ended on " + answer.info.validUntil.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) +
        ". Please contact us on WhatsApp to renew.",
      false
    );
  } else if (answer.result === "error") {
    showResult("No connection", "We could not check your PIN. Please check your internet and try again.", true);
  } else {
    wrongTries++;
    if (wrongTries >= 5) {
      lockedUntil = Date.now() + 60000;
      wrongTries = 0;
    }
    showResult(
      "Not subscribed",
      "That PIN is not valid, so this school is not subscribed. To subscribe or to get your PIN, contact us on WhatsApp.",
      true
    );
  }
});

$("pin-cancel").addEventListener("click", function () { pinDialog.close(); });
$("result-close").addEventListener("click", function () { resultDialog.close(); });
$("result-retry").addEventListener("click", function () {
  resultDialog.close();
  openPin();
});

// Sent here from another page because the subscription ended
if (new URLSearchParams(window.location.search).get("expired")) {
  loadSubscription().then(function (result) {
    const info = evaluate(result.data);
    if (info.state === "expired") {
      showResult(
        "Subscription expired",
        "Your school's subscription has ended. Please contact us on WhatsApp to renew.",
        false
      );
    }
  });
}
