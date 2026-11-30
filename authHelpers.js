export const COOLDOWN_SECONDS = 60;
export const MAX_CODE_ATTEMPTS = 5;
export const DEFAULT_COUNTRY_CODE = '+234';

export function normalizePhone(input, defaultCountryCode = DEFAULT_COUNTRY_CODE) {
  const raw = String(input || '').trim();
  if (!raw) return '';

  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (raw.startsWith('+')) return `+${digits}`;
  if (digits.startsWith('00')) return `+${digits.slice(2)}`;

  const countryCode = defaultCountryCode.replace('+', '');
  if (digits.startsWith(countryCode) && digits.length >= countryCode.length + 8) {
    return `+${digits}`;
  }
  if (digits.startsWith('0')) return `${defaultCountryCode}${digits.slice(1)}`;
  return `${defaultCountryCode}${digits}`;
}

export function isValidPhone(e164) {
  return /^\+[1-9]\d{7,14}$/.test(e164 || '');
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email || '').trim());
}

export function validatePassword(password) {
  if (!password || password.length < 8) {
    return 'Use at least 8 characters for your password.';
  }
  return '';
}

export function isFullyVerified(user, requirePhoneVerification = true) {
  if (!user) return false;
  if (!user.emailVerified) return false;
  if (!requirePhoneVerification) return true;

  const phoneLinked =
    !!user.phoneNumber ||
    (Array.isArray(user.providerData) && user.providerData.some((provider) => provider.providerId === 'phone'));
  return phoneLinked;
}

export function friendlyError(error) {
  const code = error && error.code ? String(error.code) : '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'That email is already registered. Try signing in instead.';
    case 'auth/invalid-email':
      return 'That email address doesn’t look right.';
    case 'auth/weak-password':
      return 'Choose a stronger password (at least 8 characters).';
    case 'auth/invalid-phone-number':
      return 'Enter a valid phone number, for example +2348012345678.';
    case 'auth/invalid-verification-code':
      return 'That code isn’t correct. Check it and try again.';
    case 'auth/code-expired':
    case 'auth/session-expired':
      return 'That code has expired. Request a new one.';
    case 'auth/credential-already-in-use':
      return 'That phone number is already linked to another account.';
    case 'auth/provider-already-linked':
      return 'A phone number is already linked to this account.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/quota-exceeded':
      return 'SMS limit reached. Please try again later.';
    case 'auth/billing-not-enabled':
      return 'SMS verification is temporarily unavailable because this Firebase project is not linked to Cloud Billing yet. You can continue on web after verifying your email.';
    case 'auth/network-request-failed':
      return 'Network problem. Check your connection and try again.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method or SMS to this region isn’t enabled in Firebase yet.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact support for help.';
    case 'auth/app-not-authorized':
      return 'This app is not authorized for Firebase Authentication. Check the Firebase app registration.';
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid':
      return 'Firebase rejected this app’s API key. Check the Firebase app configuration.';
    case 'DEVELOPER_ERROR':
      return 'Google sign-in is not configured for this app build. Check the Firebase OAuth client IDs, app ID, and signing certificate.';
    case 'auth/keychain-error':
      return 'iOS could not access secure sign-in storage. Reinstall a properly signed development build and try again.';
    case 'auth/requires-recent-login':
      return 'Please sign in again to continue.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'Email or password is incorrect.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists for this email with a different sign-in method. Sign in with that method instead.';
    case 'auth/user-not-found':
      return 'No account was found for that email.';
    default:
      return code
        ? `Sign-in failed with error code ${code}. Share this code with support.`
        : 'Something went wrong. Please try again.';
  }
}
