// Firebase Configuration
// Import the functions you need from the SDKs you need
import { initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getAuth, connectAuthEmulator } from 'firebase/auth';

// Your web app's Firebase configuration
// For Firebase JS SDK v9-compat and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyCTrcl7MnCxQwKr7O7HJHq71U4rRCbBUYc",
  authDomain: "kadede-support-tools.firebaseapp.com",
  projectId: "kadede-support-tools",
  storageBucket: "kadede-support-tools.firebasestorage.app",
  messagingSenderId: "111449530540",
  appId: "1:111449530540:web:a22e3edc4951bf26133f09",
  measurementId: "G-SJ7PE241H7"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Cloud Firestore and get a reference to the service
const db = getFirestore(app);

// Initialize Firebase Authentication and get a reference to the service
const auth = getAuth(app);

// For development, you can use Firebase emulators
// Uncomment these lines if you want to use local emulators
// if (location.hostname === 'localhost') {
//   connectFirestoreEmulator(db, 'localhost', 8080);
//   connectAuthEmulator(auth, 'http://localhost:9099');
// }

export { db, auth };
export default app;