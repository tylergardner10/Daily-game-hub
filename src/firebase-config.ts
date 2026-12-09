/*
  FIREBASE SETTINGS
  Where to find them: Firebase console > Project settings > Your apps > Web app > Config.
  These values are not secret (they ship to every visitor); access is controlled by firestore.rules.
  Set this to null to run the site on example data with no sign-in.
*/
import type { FirebaseOptions } from 'firebase/app';

export const firebaseConfig: FirebaseOptions | null = {
  apiKey: 'AIzaSyAwOQZfrGsSAvacL265Uu5CI1RnMr1kRbw',
  authDomain: 'daily-game-hub-14799.firebaseapp.com',
  projectId: 'daily-game-hub-14799',
  storageBucket: 'daily-game-hub-14799.firebasestorage.app',
  messagingSenderId: '880314836304',
  appId: '1:880314836304:web:a21e6be4d08af0c2033855',
};
