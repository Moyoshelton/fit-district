import { Buffer } from "node:buffer";

export type EcoCashOutcome = "succeeded" | "failed" | "pending";

export type EcoCashApiResult = {
  httpStatus: number;
  body: Record<string, unknown>;
};

export type EcoCashCredentials = {
  baseUrl: string;
  authorization: string;
  merchantCode: string;
  merchantPin: string;
  merchantNumber: string;
  terminalId: string;
  location: string;
  superMerchantName: string;
  merchantName: string;
};

function requiredEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing server environment variable: ${name}`);
  return value;
}

export function getEcoCashCredentials(): EcoCashCredentials {
  const baseUrl =
    process.env.ECOCASH_EIP_BASE_URL?.trim() ||
    "https://developers.ecocash.co.zw/sandbox/payment/v1";

  const parsedBaseUrl = new URL(baseUrl);
  if (parsedBaseUrl.protocol !== "https:") {
    throw new Error("EcoCash EIP must use an HTTPS base URL.");
  }

  const isSandbox =
    parsedBaseUrl.hostname === "developers.ecocash.co.zw" &&
    parsedBaseUrl.pathname.startsWith("/sandbox/");
  const username = requiredEnv("ECOCASH_EIP_USERNAME");
  const password = requiredEnv("ECOCASH_EIP_PASSWORD");

  return {
    baseUrl: parsedBaseUrl.toString().replace(/\/$/, ""),
    authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`,
    merchantCode: requiredEnv("ECOCASH_EIP_MERCHANT_CODE"),
    merchantPin: requiredEnv("ECOCASH_EIP_MERCHANT_PIN"),
    merchantNumber: requiredEnv("ECOCASH_EIP_MERCHANT_NUMBER"),
    terminalId: process.env.ECOCASH_EIP_TERMINAL_ID?.trim() || (isSandbox ? "UAT00003" : requiredEnv("ECOCASH_EIP_TERMINAL_ID")),
    location: process.env.ECOCASH_EIP_LOCATION?.trim() || (isSandbox ? "Harare" : requiredEnv("ECOCASH_EIP_LOCATION")),
    superMerchantName: process.env.ECOCASH_EIP_SUPER_MERCHANT_NAME?.trim() || (isSandbox ? "ECOCASH" : requiredEnv("ECOCASH_EIP_SUPER_MERCHANT_NAME")),
    merchantName: process.env.ECOCASH_EIP_MERCHANT_NAME?.trim() || (isSandbox ? "UAT STORE 3" : requiredEnv("ECOCASH_EIP_MERCHANT_NAME")),
  };
}

export function normalizeEcoCashNumber(value: string) {
  const digits = value.replace(/[^0-9]/g, "");

  if (/^2637\d{8}$/.test(digits)) return digits.slice(3);
  if (/^07\d{8}$/.test(digits)) return digits.slice(1);
  if (/^7\d{8}$/.test(digits)) return digits;

  throw new Error("Enter a valid Zimbabwean EcoCash mobile number.");
}

export function centsToAmount(cents: number) {
  if (!Number.isSafeInteger(cents) || cents <= 0) {
    throw new Error("Payment amount must be a positive whole number of cents.");
  }
  return Number((cents / 100).toFixed(2));
}

export function classifyEcoCashOutcome(
  httpStatus: number,
  body: Record<string, unknown>,
): EcoCashOutcome {
  const operationStatus = String(
    body.transactionOperationStatus ?? body.status ?? body.statusMessage ?? body.text ?? "",
  ).toLowerCase();
  const responseCode = String(body.responseCode ?? body.statusCode ?? "").trim();
  const hasProviderReference =
    (typeof body.ecocashReference === "string" && body.ecocashReference.trim().length > 0) ||
    (typeof body.transactionId === "string" && body.transactionId.trim().length > 0);

  if (
    operationStatus.includes("fail") ||
    operationStatus.includes("declin") ||
    operationStatus.includes("reject") ||
    operationStatus.includes("insufficient")
  ) {
    return "failed";
  }

  // A 5xx response may follow an accepted charge. Never invite a second charge
  // until transaction lookup has established the provider's final outcome.
  if (httpStatus >= 500) return "pending";
  if (httpStatus >= 400) return "failed";

  const isFinalSuccess =
    operationStatus === "charged" || operationStatus === "success";
  const hasSuccessCode = responseCode === "00" || responseCode === "200";

  if (isFinalSuccess && hasSuccessCode && hasProviderReference) {
    return "succeeded";
  }

  if (responseCode !== "" && !hasSuccessCode) return "failed";

  return "pending";
}

async function requestEcoCash(
  path: string,
  init: RequestInit = {},
): Promise<EcoCashApiResult> {
  const credentials = getEcoCashCredentials();
  const response = await fetch(`${credentials.baseUrl}${path}`, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
    headers: {
      Authorization: credentials.authorization,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...init.headers,
    },
  });

  const responseText = await response.text();
  let body: Record<string, unknown> = {};

  if (responseText) {
    try {
      const parsed: unknown = JSON.parse(responseText);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      } else {
        body = { message: "EcoCash returned an unexpected response format." };
      }
    } catch {
      body = { message: "EcoCash returned a non-JSON response." };
    }
  }

  return { httpStatus: response.status, body };
}

export async function initiateEcoCashCharge(input: {
  clientCorrelator: string;
  referenceCode: string;
  endUserId: string;
  amountCents: number;
  currency: "USD";
}) {
  const credentials = getEcoCashCredentials();
  const amount = centsToAmount(input.amountCents);

  const payload = {
    clientCorrelator: input.clientCorrelator,
    referenceCode: input.referenceCode,
    tranType: "MER",
    endUserId: input.endUserId,
    paymentAmount: {
      charginginformation: {
        amount,
        currency: input.currency,
        description: `FIT DISTRICT order ${input.referenceCode}`,
      },
      chargeMetaData: {
        channel: "WEB",
        purchaseCategoryCode: "Online Payment",
        onBeHalfOf: "ECOCASH",
      },
    },
    merchantCode: credentials.merchantCode,
    merchantPin: credentials.merchantPin,
    merchantNumber: credentials.merchantNumber,
    countryCode: "ZW",
    terminalID: credentials.terminalId,
    location: credentials.location,
    superMerchantName: credentials.superMerchantName,
    merchantName: credentials.merchantName,
  };

  return requestEcoCash("/transactions/amount/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function lookupEcoCashTransaction(input: {
  endUserId: string;
  clientCorrelator: string;
}) {
  return requestEcoCash(
    `/${encodeURIComponent(input.endUserId)}/transactions/amount/${encodeURIComponent(input.clientCorrelator)}`,
    { method: "GET" },
  );
}

export function classifyEcoCashRefundOutcome(
  httpStatus: number,
  body: Record<string, unknown>,
): EcoCashOutcome {
  const operationStatus = String(
    body.transactionOperationStatus ?? body.status ?? body.statusMessage ?? "",
  ).toLowerCase();
  const responseCode = String(body.responseCode ?? body.statusCode ?? "").trim();
  const refundReference =
    typeof body.ecocashReference === "string" && body.ecocashReference.trim().length > 0;

  if (operationStatus === "refunded" && responseCode === "00" && refundReference) {
    return "succeeded";
  }

  // The lookup API's 888803 means no matching transaction was found. It is
  // not proof that a refund failed, so keep the refund pending for manual review.
  if (responseCode === "888803") return "pending";
  if (httpStatus >= 500) return "pending";
  if (httpStatus >= 400 || (responseCode !== "" && responseCode !== "00")) {
    return "failed";
  }

  if (operationStatus.includes("fail") || operationStatus.includes("reject")) {
    return "failed";
  }

  return "pending";
}

export async function initiateEcoCashRefund(input: {
  clientCorrelator: string;
  referenceCode: string;
  endUserId: string;
  originalEcoCashReference: string;
  amountCents: number;
  currency: "USD";
}) {
  const credentials = getEcoCashCredentials();
  const amount = centsToAmount(input.amountCents);

  const payload = {
    clientCorrelator: input.clientCorrelator,
    referenceCode: input.referenceCode,
    tranType: "REF",
    endUserId: input.endUserId,
    originalEcocashReference: input.originalEcoCashReference,
    paymentAmount: {
      charginginformation: {
        amount,
        currency: input.currency,
        description: `FIT DISTRICT refund ${input.referenceCode}`,
      },
      chargeMetaData: { channel: "WEB" },
    },
    merchantCode: credentials.merchantCode,
    merchantPin: credentials.merchantPin,
    merchantNumber: credentials.merchantNumber,
    countryCode: "ZW",
    terminalID: credentials.terminalId,
    location: credentials.location,
    superMerchantName: credentials.superMerchantName,
    merchantName: credentials.merchantName,
  };

  return requestEcoCash("/transactions/refund/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getEcoCashReference(body: Record<string, unknown>) {
  const reference = body.ecocashReference ?? body.transactionId;
  return typeof reference === "string" && reference.trim() ? reference.trim() : null;
}

export function safeEcoCashResponse(body: Record<string, unknown>) {
  return {
    transactionOperationStatus:
      typeof body.transactionOperationStatus === "string"
        ? body.transactionOperationStatus
        : typeof body.status === "string"
          ? body.status
          : null,
    responseCode:
      typeof body.responseCode === "string" || typeof body.responseCode === "number"
        ? String(body.responseCode)
        : null,
    ecocashReference: getEcoCashReference(body),
    statusMessage:
      typeof body.statusMessage === "string"
        ? body.statusMessage
        : typeof body.text === "string"
          ? body.text
          : null,
  };
}
