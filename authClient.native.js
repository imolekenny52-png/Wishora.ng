import {
  getAuth as getNativeAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithCredential,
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
import { GoogleSignin, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';
import googleServices from './google-services.json';

const googleWebClientId = googleServices.client
  ?.flatMap((client) => client.oauth_client || [])
  .find((client) => client.client_type === 3)?.client_id;

if (googleWebClientId) {
  GoogleSignin.configure({ webClientId: googleWebClientId });
}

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

export async function signInWithGoogle(auth) {
  if (!googleWebClientId) {
    throw new Error('Google Sign-In is missing its web OAuth client ID in google-services.json.');
  }

  try {
    if (Platform.OS === 'android') {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    }

    const response = await GoogleSignin.signIn();
    if (response.type === 'cancelled') return null;

    const { idToken } = response.data;
    if (!idToken) {
      throw new Error('Google did not return an ID token. Check the app OAuth configuration.');
    }

    return signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
  } catch (error) {
    if (isErrorWithCode(error) && error.code === statusCodes.SIGN_IN_CANCELLED) return null;
    throw error;
  }
}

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
