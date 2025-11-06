#!/usr/bin/env node

/**
 * Firebase Configuration Setup Script
 * This script helps you set up Firebase configuration using environment variables
 */

import fs from 'fs';
import path from 'path';
import readline from 'readline';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const question = (prompt) => {
  return new Promise((resolve) => {
    rl.question(prompt, resolve);
  });
};

const firebaseConfigTemplate = `# Firebase Configuration
# Generated on ${new Date().toISOString()}

VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_DATABASE_URL=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MEASUREMENT_ID=
`;

async function setupFirebaseConfig() {
  console.log('🔥 Firebase Configuration Setup');
  console.log('================================\n');
  
  console.log('This script will help you set up Firebase configuration using environment variables.');
  console.log('You can find these values in your Firebase Console > Project Settings > General.\n');

  const config = {};

  try {
    config.apiKey = await question('Enter your Firebase API Key: ');
    config.authDomain = await question('Enter your Firebase Auth Domain: ');
    config.databaseURL = await question('Enter your Firebase Database URL: ');
    config.projectId = await question('Enter your Firebase Project ID: ');
    config.storageBucket = await question('Enter your Firebase Storage Bucket: ');
    config.messagingSenderId = await question('Enter your Firebase Messaging Sender ID: ');
    config.appId = await question('Enter your Firebase App ID: ');
    config.measurementId = await question('Enter your Firebase Measurement ID (optional): ');

    // Create .env file content
    const envContent = `# Firebase Configuration
# Generated on ${new Date().toISOString()}

VITE_FIREBASE_API_KEY=${config.apiKey}
VITE_FIREBASE_AUTH_DOMAIN=${config.authDomain}
VITE_FIREBASE_DATABASE_URL=${config.databaseURL}
VITE_FIREBASE_PROJECT_ID=${config.projectId}
VITE_FIREBASE_STORAGE_BUCKET=${config.storageBucket}
VITE_FIREBASE_MESSAGING_SENDER_ID=${config.messagingSenderId}
VITE_FIREBASE_APP_ID=${config.appId}
VITE_FIREBASE_MEASUREMENT_ID=${config.measurementId}
`;

    // Write .env file
    fs.writeFileSync('.env', envContent);
    
    console.log('\n✅ Firebase configuration saved to .env file');
    console.log('📝 You can now restart your development server to use the new configuration');
    console.log('🔒 Your Firebase keys are now stored securely in environment variables');
    
  } catch (error) {
    console.error('❌ Error setting up Firebase configuration:', error);
  } finally {
    rl.close();
  }
}

// Run the setup if this script is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  setupFirebaseConfig();
}

export { setupFirebaseConfig };
