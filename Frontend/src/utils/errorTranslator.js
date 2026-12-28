// Maps backend API error strings/codes or runtime error codes into translated i18n keys

const BACKEND_MESSAGE_KEY_MAP = [
  { match: /invalid username or password|invalid credentials/i, key: 'errors:invalidCredentials' },
  { match: /username already exists|user already exists/i, key: 'errors:userExists' },
  { match: /user not found/i, key: 'errors:userNotFound' },
  { match: /meeting not found/i, key: 'errors:meetingNotFound' },
  { match: /password required|requires a password/i, key: 'errors:passwordRequired' },
  { match: /incorrect password|wrong password/i, key: 'errors:incorrectPassword' },
  { match: /only the host can end/i, key: 'errors:hostOnlyEnd' },
  { match: /meeting is full/i, key: 'errors:meetingFull' },
  { match: /meeting access grant expired|access expired|re-enter the meeting password/i, key: 'errors:grantExpired' },
  { match: /private meeting/i, key: 'errors:meetingPrivate' },
  { match: /not in a meeting|join the meeting first/i, key: 'errors:notInMeeting' },
  { match: /too many authentication attempts/i, key: 'errors:authRateLimited' },
  { match: /too many requests|rate limit exceeded/i, key: 'errors:rateLimited' },
  { match: /invalid message format/i, key: 'errors:invalidMessageFormat' },
  { match: /not authenticated|authentication required|invalid token|token expired|unauthorized/i, key: 'errors:sessionExpired' },
  { match: /ai service timeout|request timeout/i, key: 'errors:aiTimeout' },
  { match: /ai service|ai model|unavailable/i, key: 'chatbot:errors.serviceUnavailable' },
  { match: /network error|failed to fetch/i, key: 'chatbot:errors.networkOffline' },
  { match: /failed to create meeting/i, key: 'home:errors.createFailed' },
  { match: /failed to join meeting/i, key: 'home:errors.joinFailed' },
  { match: /access validation failed/i, key: 'errors:accessValidationFailed' },
  { match: /failed to get meeting info/i, key: 'errors:getMeetingInfoFailed' },
  { match: /login failed/i, key: 'errors:loginFailed' },
  { match: /registration failed/i, key: 'errors:registerFailed' },
];

export const translateErrorMessage = (rawMessage, t, fallbackKey = 'errors:unexpectedError') => {
  if (!rawMessage || typeof rawMessage !== 'string') {
    return t(fallbackKey);
  }

  // Exact match by code token
  const codeMap = {
    RATE_LIMIT_EXCEEDED: 'errors:rateLimited',
    MEETING_FULL: 'errors:meetingFull',
    MEETING_NOT_FOUND: 'errors:meetingNotFound',
    MEETING_PRIVATE: 'errors:meetingPrivate',
    MEETING_GRANT_EXPIRED: 'errors:grantExpired',
  };

  if (codeMap[rawMessage]) {
    return t(codeMap[rawMessage]);
  }

  for (const entry of BACKEND_MESSAGE_KEY_MAP) {
    if (entry.match.test(rawMessage)) {
      return t(entry.key);
    }
  }

  return t(fallbackKey);
};

export const translateAxiosOrHttpError = (err, t, fallbackKey = 'errors:unexpectedError') => {
  const backendCode = err?.response?.data?.code;
  if (backendCode) {
    const mapped = translateErrorMessage(backendCode, t, '');
    if (mapped) return mapped;
  }

  if (err?.response?.status === 401) {
    const msg = err?.response?.data?.message || '';
    return translateErrorMessage(msg, t, 'errors:sessionExpired');
  }

  if (err?.response?.status === 429) {
    return t('errors:rateLimited');
  }

  if (!err?.response && err?.message) {
    return translateErrorMessage(err.message, t, 'chatbot:errors.networkOffline');
  }

  const backendMsg = err?.response?.data?.message || err?.message || '';
  return translateErrorMessage(backendMsg, t, fallbackKey);
};
