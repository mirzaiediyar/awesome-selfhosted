const params = new URLSearchParams(window.location.search);
const status = params.get("status");
const title = document.querySelector("#status-title");
const message = document.querySelector("#status-message");
const details = document.querySelector("#status-details");
const ref = document.querySelector("#ref");

if (status === "verified") {
  title.textContent = "پرداخت تأیید شد";
  message.textContent = "بانک پاسارگاد پرداخت را تأیید کرده است.";
  if (params.get("ref")) {
    ref.textContent = params.get("ref");
    details.hidden = false;
  }
} else if (status === "cancelled") {
  title.textContent = "پرداخت لغو شد";
  message.textContent = "کاربر از پرداخت منصرف شد یا درگاه پاسخ موفق برنگرداند.";
} else {
  title.textContent = "پرداخت ناموفق";
  message.textContent =
    params.get("error") || "تأیید نهایی پرداخت از طریق درگاه انجام نشد.";
}
