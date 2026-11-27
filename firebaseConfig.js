import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyDPzvLNsHlQ5dmaA3Y4rGItMN-1YaAmG7U",
  authDomain: "wishora-project.firebaseapp.com",
  projectId: "wishora-project",
  storageBucket: "wishora-project.firebasestorage.app",
  messagingSenderId: "349127070612",
  appId: "1:349127070612:web:41cd834dc942d2fbe9b581",
  measurementId: "G-0NN3BM9JHH"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
