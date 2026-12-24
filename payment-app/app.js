const form = document.querySelector("#payment-form");
const amountInput = document.querySelector("#amount");
const error = document.querySelector("#error");
const submit = document.querySelector("#submit");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  error.textContent = "";
  submit.disabled = true;
  submit.textContent = "در حال ساخت درخواست...";

  try {
    const response = await fetch("/api/payments/create", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ amount: amountInput.value }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "امکان ساخت درخواست وجود ندارد.");
    window.location.assign(result.paymentUrl);
  } catch (requestError) {
    error.textContent = requestError.message;
  } finally {
    submit.disabled = false;
    submit.textContent = "ادامه به درگاه بانک پاسارگاد";
  }
});
