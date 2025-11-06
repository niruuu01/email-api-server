// Firebase Configuration Manager
// This utility helps manage Firebase configuration across different environments

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  databaseURL: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId: string;
}

export class FirebaseConfigManager {
  private static instance: FirebaseConfigManager;
  private config: FirebaseConfig;

  private constructor() {
    this.config = this.loadConfig();
  }

  static getInstance(): FirebaseConfigManager {
    if (!FirebaseConfigManager.instance) {
      FirebaseConfigManager.instance = new FirebaseConfigManager();
    }
    return FirebaseConfigManager.instance;
  }

  private loadConfig(): FirebaseConfig {
    // Try to load from environment variables first
    const envConfig = {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
      measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
    };

    // Check if all environment variables are present
    const hasAllEnvVars = Object.values(envConfig).every(value => value && value.trim() !== '');
    
    if (hasAllEnvVars) {
      console.log('✅ Firebase config loaded from environment variables');
      return envConfig as FirebaseConfig;
    }

    // Fallback to default configuration
    console.log('⚠️ Using default Firebase configuration (environment variables not found)');
    return {
      apiKey: "AIzaSyDjuEl8be8EjwpAXu1iczEUEEOmo5AR0HU",
      authDomain: "wok-ka-tadka-restaurant.firebaseapp.com",
      databaseURL: "https://wok-ka-tadka-restaurant-default-rtdb.asia-southeast1.firebasedatabase.app",
      projectId: "wok-ka-tadka-restaurant",
      storageBucket: "wok-ka-tadka-restaurant.firebasestorage.app",
      messagingSenderId: "736674239903",
      appId: "1:736674239903:web:bc7019294fab1896b499aa",
      measurementId: "G-V46H27DM7T"
    };
  }

  getConfig(): FirebaseConfig {
    return this.config;
  }

  // Method to update configuration at runtime (useful for testing)
  updateConfig(newConfig: Partial<FirebaseConfig>): void {
    this.config = { ...this.config, ...newConfig };
    console.log('🔄 Firebase configuration updated');
  }

  // Method to validate configuration
  validateConfig(): boolean {
    const requiredFields = ['apiKey', 'authDomain', 'databaseURL', 'projectId'];
    const missingFields = requiredFields.filter(field => !this.config[field as keyof FirebaseConfig]);
    
    if (missingFields.length > 0) {
      console.error('❌ Missing required Firebase configuration fields:', missingFields);
      return false;
    }
    
    console.log('✅ Firebase configuration is valid');
    return true;
  }

  // Method to get configuration source info
  getConfigSource(): string {
    const hasEnvVars = Object.values({
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    }).every(value => value && value.trim() !== '');

    return hasEnvVars ? 'Environment Variables' : 'Default Configuration';
  }
}

// Export singleton instance
export const firebaseConfigManager = FirebaseConfigManager.getInstance();
export default firebaseConfigManager;
