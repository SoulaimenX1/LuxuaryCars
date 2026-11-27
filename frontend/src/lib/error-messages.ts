/**
 * LUXURYCARS — Centralized User-Facing Error Translation
 *
 * Converts HTTP status codes, backend machine codes, and raw network exceptions
 * into calm, accurate, actionable copy without leaking stack traces, SQL, or secrets.
 */

export interface UserFacingError {
  title: string;
  message: string;
  nextAction?: string;
  code?: string;
  status?: number;
}

const TECHNICAL_NOISE_PATTERNS = [
  /QueryFailedError/i,
  /SQLSTATE/i,
  /\b(SELECT|INSERT|UPDATE|DELETE)\b[\s\S]+\bFROM\b/i,
  /at\s+\S+\s+\(.+:\d+:\d+\)/,
  /ECONNREFUSED|ENOTFOUND|ETIMEDOUT/i,
  /^Internal Server Error$/i,
  /^Forbidden$/i,
  /^Bad Request$/i,
  /^Unauthorized$/i,
  /^Not Found$/i,
  /^Conflict$/i,
  /^Too Many Requests$/i,
  /^HTTP\s+\d{3}$/i,
  /^Request failed\s*\(HTTP\s*\d{3}\)\.?$/i,
];

function isCleanHumanMessage(raw?: string | null): raw is string {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 260) return false;
  return !TECHNICAL_NOISE_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function extractRawDetails(payload: unknown): {
  rawMessage?: string;
  code?: string;
  status?: number;
} {
  if (typeof payload === 'string') {
    return { rawMessage: payload };
  }
  if (payload instanceof Error) {
    return {
      rawMessage: payload.message,
      code: (payload as { code?: string }).code,
      status: (payload as { status?: number }).status,
    };
  }
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    const rawMsg = Array.isArray(record.message)
      ? record.message.filter((v): v is string => typeof v === 'string').join(' ')
      : typeof record.message === 'string'
        ? record.message
        : typeof record.error === 'string'
          ? record.error
          : undefined;
    return {
      rawMessage: rawMsg,
      code: typeof record.code === 'string' ? record.code : undefined,
      status: typeof record.statusCode === 'number' ? record.statusCode : undefined,
    };
  }
  return {};
}

export function toUserFacingError(
  input: unknown,
  options?: {
    fallbackTitle?: string;
    fallbackMessage?: string;
    status?: number;
  },
): UserFacingError {
  const { rawMessage, code, status: payloadStatus } = extractRawDetails(input);
  const status = options?.status ?? payloadStatus;
  const normalizedCode = (code ?? '').toUpperCase().trim();
  const rawUpper = (rawMessage ?? '').toUpperCase().trim();

  if (
    normalizedCode === 'EMAIL_VERIFICATION_REQUIRED' ||
    rawUpper.includes('EMAIL_VERIFICATION_REQUIRED')
  ) {
    return {
      title: 'Verify your email address',
      message: 'Please verify your email before making a reservation.',
      nextAction: 'Open Verify Email or check your inbox for the confirmation link.',
      code: 'EMAIL_VERIFICATION_REQUIRED',
      status: status ?? 403,
    };
  }

  if (
    normalizedCode === 'ADMIN_MFA_STEP_UP_REQUIRED' ||
    rawUpper.includes('ADMIN_MFA_STEP_UP_REQUIRED')
  ) {
    return {
      title: 'Identity verification required',
      message:
        'Your administrator session is in read-only mode. Verify your identity to make changes.',
      nextAction: 'Verify with a Passkey or an unused Emergency Recovery Code.',
      code: 'ADMIN_MFA_STEP_UP_REQUIRED',
      status: 403,
    };
  }

  if (
    normalizedCode === 'FRESH_PASSKEY_REQUIRED' ||
    rawUpper.includes('FRESH_PASSKEY_REQUIRED')
  ) {
    return {
      title: 'Fresh Passkey verification required',
      message:
        'For security-sensitive changes, please complete a fresh Windows Hello or Passkey check.',
      code: 'FRESH_PASSKEY_REQUIRED',
      status: 403,
    };
  }

  if (
    normalizedCode === 'MFA_RATE_LIMITED' ||
    normalizedCode === 'MFA_IP_RATE_LIMITED' ||
    status === 429
  ) {
    return {
      title: 'Too many attempts',
      message: isCleanHumanMessage(rawMessage)
        ? rawMessage
        : 'Too many attempts were made in a short period. Please wait a moment and try again.',
      code: code ?? 'RATE_LIMITED',
      status: 429,
    };
  }

  if (input instanceof TypeError && /fetch|network/i.test(input.message)) {
    return {
      title: 'Connection unavailable',
      message:
        'We could not reach LuxuryCars right now. Check your internet connection and try again.',
    };
  }

  if (status === 401) {
    return {
      title: 'Session expired',
      message: isCleanHumanMessage(rawMessage)
        ? rawMessage
        : 'Your session is no longer active. Please sign in again to continue.',
      status: 401,
      code,
    };
  }

  if (status === 403) {
    return {
      title: 'Access restricted',
      message: isCleanHumanMessage(rawMessage)
        ? rawMessage
        : 'Administrator verification is required to perform this action.',
      status: 403,
      code,
    };
  }

  if (status === 404) {
    return {
      title: 'Record not found',
      message: isCleanHumanMessage(rawMessage)
        ? rawMessage
        : 'The requested item could not be found or is no longer available.',
      status: 404,
      code,
    };
  }

  if (status === 409) {
    return {
      title: 'Action conflict',
      message: isCleanHumanMessage(rawMessage)
        ? rawMessage
        : 'This item changed state or conflicts with an existing booking. Refresh and try again.',
      status: 409,
      code,
    };
  }

  if (status === 413) {
    return {
      title: 'File too large',
      message: 'The selected file exceeds the upload limit. Please choose a smaller image.',
      status: 413,
    };
  }

  if (status === 400 || status === 422) {
    return {
      title: 'Please review your information',
      message: isCleanHumanMessage(rawMessage)
        ? rawMessage
        : 'Some required details are missing or invalid.',
      status,
      code,
    };
  }

  if (typeof status === 'number' && status >= 500) {
    return {
      title: 'Something went wrong',
      message: "We couldn't complete your request. Please try again.",
      status,
      code,
    };
  }

  if (isCleanHumanMessage(rawMessage)) {
    return {
      title: options?.fallbackTitle ?? 'Unable to complete the request',
      message: rawMessage,
      status,
      code,
    };
  }

  return {
    title: options?.fallbackTitle ?? 'Something went wrong',
    message:
      options?.fallbackMessage ??
      "We couldn't complete your request. Please try again.",
    status,
    code,
  };
}

export function extractErrorMessage(
  input: unknown,
  options?: { fallback?: string; status?: number },
): string {
  return toUserFacingError(input, {
    fallbackMessage: options?.fallback,
    status: options?.status,
  }).message;
}

export async function readApiError(
  response: Response,
  fallbackMessage?: string,
): Promise<UserFacingError> {
  const payload = await response.json().catch(() => null);
  return toUserFacingError(payload, {
    status: response.status,
    fallbackMessage,
  });
}

export async function readApiErrorMessage(
  response: Response,
  fallbackMessage?: string,
): Promise<string> {
  const err = await readApiError(response, fallbackMessage);
  return err.message;
}
