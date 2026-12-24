import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4173);
const publicUrl = (process.env.PUBLIC_URL || `http://localhost:${port}`).replace(/\/$/, "");
const terminalCode = process.env.PEP_TERMINAL_CODE || "";
const merchantCode = process.env.PEP_MERCHANT_CODE || "";
const pepApiBase = (process.env.PEP_API_BASE || "https://pep.shaparak.ir/Api/v1").replace(/\/$/, "");
const pepGatewayUrl = process.env.PEP_GATEWAY_URL || "https://pep.shaparak.ir/gateway/";

export function validateRialAmount(value) {
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) throw new Error("مبلغ باید عددی بدون اعشار باشد.");

  const amount = Number(text);
  if (!Number.isSafeInteger(amount) || amount < 1000) {
    throw new Error("حداقل مبلغ ۱٬۰۰۰ ریال است.");
  }
  return amount;
}

function json(response, status, body) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(body));
}

function redirect(response, location) {
  response.writeHead(302, { location });
  response.end();
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) body += chunk;
  if (body.length > 16384) throw new Error("Request body is too large.");
  return JSON.parse(body || "{}");
}

async function pepRequest(endpoint, body) {
  const response = await fetch(`${pepApiBase}${endpoint}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`درگاه PEP پاسخ HTTP ${response.status} داد.`);

  const payload = await response.json();
  if (payload?.IsSuccess === false || payload?.isSuccess === false) {
    throw new Error(payload.Message || payload.message || "درگاه درخواست را رد کرد.");
  }
  return payload;
}

async function createPayment(request, response) {
  if (!terminalCode || !merchantCode) {
    json(response, 503, { error: "شناسه پایانه و پذیرنده PEP تنظیم نشده‌اند." });
    return;
  }

  let body;
  try {
    body = await readJson(request);
  } catch {
    json(response, 400, { error: "درخواست JSON نامعتبر است." });
    return;
  }

  let amount;
  try {
    amount = validateRialAmount(body.amount);
  } catch (error) {
    json(response, 400, { error: error.message });
    return;
  }

  const invoiceNumber = `INV-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  const invoiceDate = new Date().toISOString();

  try {
    const payload = await pepRequest("/Payment/GetToken", {
      InvoiceNumber: invoiceNumber,
      InvoiceDate: invoiceDate,
      Amount: amount,
      TerminalCode: terminalCode,
      MerchantCode: merchantCode,
      RedirectAddress: `${publicUrl}/api/payments/callback`,
      Action: 1003,
    });

    const token = payload.Token || payload.token || payload.Data?.Token || payload.data?.token;
    if (!token) throw new Error("درگاه PEP توکن پرداخت را برنگرداند.");

    json(response, 200, {
      paymentUrl: `${pepGatewayUrl}?token=${encodeURIComponent(token)}`,
    });
  } catch (error) {
    json(response, 502, { error: error.message });
  }
}

async function paymentCallback(request, response) {
  const url = new URL(request.url, "http://localhost");
  const resultData =
    url.searchParams.get("ResultData") ||
    url.searchParams.get("resultData") ||
    url.searchParams.get("Result");

  if (!resultData) {
    redirect(response, "/payment-status.html?status=cancelled");
    return;
  }

  try {
    const payload = await pepRequest("/Payment/GetResult", {
      MerchantCode: merchantCode,
      TerminalCode: terminalCode,
      ResultData: resultData,
    });

    const successful =
      payload.IsSuccess === true ||
      payload.isSuccess === true ||
      payload.ResponseCode === 0 ||
      payload.responseCode === 0;

    if (successful) {
      const reference =
        payload.ReferenceNumber ||
        payload.referenceNumber ||
        payload.TransactionReferenceId ||
        payload.transactionReferenceId ||
        "";
      redirect(
        response,
        `/payment-status.html?status=verified&ref=${encodeURIComponent(reference)}`,
      );
      return;
    }

    redirect(response, "/payment-status.html?status=failed");
  } catch (error) {
    redirect(
      response,
      `/payment-status.html?status=failed&error=${encodeURIComponent(error.message)}`,
    );
  }
}

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

async function serveStatic(request, response) {
  const url = new URL(request.url, "http://localhost");
  const requested = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.resolve(__dirname, `.${requested}`);

  if (!filePath.startsWith(__dirname + path.sep)) {
    json(response, 403, { error: "Forbidden." });
    return;
  }

  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error("Not found.");
    const content = await readFile(filePath);
    response.writeHead(200, {
      "content-type": mimeTypes[path.extname(filePath)] || "application/octet-stream",
      "cache-control": "no-store",
    });
    response.end(content);
  } catch {
    json(response, 404, { error: "Not found." });
  }
}

export const server = http.createServer(async (request, response) => {
  if (request.method === "POST" && request.url === "/api/payments/create") {
    await createPayment(request, response);
    return;
  }
  if (request.method === "GET" && request.url.startsWith("/api/payments/callback")) {
    await paymentCallback(request, response);
    return;
  }
  if (request.method === "GET") {
    await serveStatic(request, response);
    return;
  }
  json(response, 405, { error: "Method not allowed." });
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(port, () => {
    console.log(`Pasargad PEP app: http://localhost:${port}`);
  });
}
