import {
  getAuth as getNativeAuth,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendEmailVerification,
  sendPasswordResetEmail,
  reload,
  updateProfile,
  verifyPhoneNumber,
  PhoneAuthProvider,
  linkWithCredential
} from '@react-native-firebase/auth';

if (__DEV__) {
  getNativeAuth().settings.appVerificationDisabledForTesting = true;
}

export const getAuth = getNativeAuth;
export {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendEmailVerification,
  sendPasswordResetEmail,
  reload,
  updateProfile,
  PhoneAuthProvider,
  linkWithCredential
};

export function startPhoneVerification(auth, phone, forceResend, callbacks) {
  verifyPhoneNumber(auth, phone, 60, forceResend).on(
    'state_changed',
    (snapshot) => {
      if (snapshot.state === 'sent') {
        callbacks.onSent(snapshot.verificationId);
      } else if (snapshot.state === 'verified') {
        callbacks.onVerified(snapshot);
      } else if (snapshot.state === 'error') {
        callbacks.onError(snapshot.error);
      }
    },
    callbacks.onError
  );
}
