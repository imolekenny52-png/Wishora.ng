import { auth } from './firebaseConfig';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  PhoneAuthProvider,
  RecaptchaVerifier,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile
} from 'firebase/auth';

let recaptchaVerifier;
let recaptchaContainer;

export function getAuth() {
  return auth;
}

export {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  PhoneAuthProvider,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile
};

export function signInWithGoogle(authInstance) {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(authInstance, provider);
}

function clearRecaptchaVerifier() {
  if (recaptchaVerifier) {
    recaptchaVerifier.clear();
    recaptchaVerifier = null;
  }
  if (recaptchaContainer?.parentNode) {
    recaptchaContainer.parentNode.removeChild(recaptchaContainer);
  }
  recaptchaContainer = null;
}

function getRecaptchaVerifier(forceResend) {
  if (typeof document === 'undefined' || !document.body) {
    throw new Error('Phone verification requires a browser document.');
  }

  if (forceResend) clearRecaptchaVerifier();

  if (!recaptchaVerifier) {
    recaptchaContainer = document.createElement('div');
    recaptchaContainer.style.position = 'fixed';
    recaptchaContainer.style.bottom = '0';
    recaptchaContainer.style.right = '0';
    recaptchaContainer.style.zIndex = '1000';
    document.body.appendChild(recaptchaContainer);
    recaptchaVerifier = new RecaptchaVerifier(auth, recaptchaContainer, {
      size: 'invisible'
    });
  }

  return recaptchaVerifier;
}

export function startPhoneVerification(authInstance, phone, forceResend, callbacks) {
  const verifier = getRecaptchaVerifier(forceResend);
  const provider = new PhoneAuthProvider(authInstance);

  provider.verifyPhoneNumber(phone, verifier)
    .then((verificationId) => callbacks.onSent(verificationId))
    .catch((error) => {
      clearRecaptchaVerifier();
      callbacks.onError(error);
    });
}
