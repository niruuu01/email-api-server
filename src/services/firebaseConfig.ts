// Firebase Configuration for Zaika Restaurant
import { initializeApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';
import { getAnalytics } from 'firebase/analytics';
import { firebaseConfigManager } from '../utils/firebaseConfigManager';

// Get Firebase configuration from the config manager
const firebaseConfig = firebaseConfigManager.getConfig();

// Validate configuration on startup
if (!firebaseConfigManager.validateConfig()) {
  console.error('❌ Invalid Firebase configuration detected');
}

console.log(`🔧 Firebase config loaded from: ${firebaseConfigManager.getConfigSource()}`);

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Realtime Database and get a reference to the service
export const database = getDatabase(app);

// Initialize Analytics (only in browser environment)
export const analytics = typeof window !== 'undefined' ? getAnalytics(app) : null;

export default app;
