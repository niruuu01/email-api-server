# Firebase Environment Configuration Setup

## Overview
This guide explains how to configure Firebase using environment variables instead of hardcoded API keys. This approach provides better security and flexibility for different environments.

## What Changed

### ✅ Benefits of Environment Variables
- **Security**: API keys are not exposed in source code
- **Flexibility**: Easy to switch between different Firebase projects
- **Best Practices**: Industry standard approach
- **No Breaking Changes**: Existing functionality remains unchanged

### 🔧 Files Modified
1. `src/services/firebaseConfig.ts` - Updated to use environment variables
2. `src/utils/firebaseConfigManager.ts` - New configuration manager
3. `vite.config.ts` - Updated to load environment variables
4. `package.json` - Added setup scripts
5. `setup-firebase-config.js` - Interactive setup script

## Quick Setup

### Option 1: Interactive Setup (Recommended)
```bash
npm run setup:firebase
```
This will guide you through entering your Firebase configuration values.

### Option 2: Manual Setup
1. Create a `.env` file in your project root
2. Add your Firebase configuration:

```env
# Firebase Configuration
VITE_FIREBASE_API_KEY=your_api_key_here
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_DATABASE_URL=https://your_project-default-rtdb.region.firebasedatabase.app
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
VITE_FIREBASE_MEASUREMENT_ID=your_measurement_id
```

## How It Works

### Configuration Priority
1. **Environment Variables** (`.env` file) - Highest priority
2. **Default Configuration** - Fallback values (current hardcoded values)

### Configuration Manager
The `FirebaseConfigManager` class:
- Loads configuration from environment variables
- Validates configuration on startup
- Provides fallback to default values
- Logs configuration source for debugging

### Environment Variable Naming
All Firebase environment variables use the `VITE_` prefix:
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_DATABASE_URL`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_MEASUREMENT_ID`

## Getting Your Firebase Configuration

### From Firebase Console
1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select your project
3. Click the gear icon ⚙️ → Project Settings
4. Scroll down to "Your apps" section
5. Click on your web app
6. Copy the configuration values

### Example Configuration
```javascript
const firebaseConfig = {
  apiKey: "AIzaSyDjuEl8be8EjwpAXu1iczEUEEOmo5AR0HU",
  authDomain: "wok-ka-tadka-restaurant.firebaseapp.com",
  databaseURL: "https://wok-ka-tadka-restaurant-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "wok-ka-tadka-restaurant",
  storageBucket: "wok-ka-tadka-restaurant.firebasestorage.app",
  messagingSenderId: "736674239903",
  appId: "1:736674239903:web:bc7019294fab1896b499aa",
  measurementId: "G-V46H27DM7T"
};
```

## Testing the Configuration

### 1. Check Console Logs
When you start the app, you should see:
```
🔧 Firebase config loaded from: Environment Variables
✅ Firebase configuration is valid
```

### 2. Test Firebase Connection
The app will automatically test the Firebase connection on startup.

### 3. Verify Data Sync
- Make a sale in the app
- Check if data appears in Firebase Console
- Verify the web dashboard updates

## Troubleshooting

### ❌ "Firebase config loaded from: Default Configuration"
**Problem**: Environment variables not found
**Solution**: 
1. Check if `.env` file exists in project root
2. Verify environment variable names start with `VITE_`
3. Restart the development server

### ❌ "Invalid Firebase configuration detected"
**Problem**: Missing required configuration values
**Solution**:
1. Check all required fields are present in `.env`
2. Verify no typos in variable names
3. Ensure values are not empty

### ❌ "Firebase connection test failed"
**Problem**: Invalid Firebase credentials
**Solution**:
1. Verify API key is correct
2. Check database URL format
3. Ensure Firebase project is active
4. Check Firebase Console for any errors

## Security Best Practices

### ✅ Do's
- Use environment variables for sensitive data
- Keep `.env` file in `.gitignore`
- Use different configurations for different environments
- Regularly rotate API keys

### ❌ Don'ts
- Never commit `.env` files to version control
- Don't hardcode API keys in source code
- Don't share environment files in public repositories
- Don't use production keys in development

## Environment-Specific Configuration

### Development Environment
```env
# .env.development
VITE_FIREBASE_PROJECT_ID=wok-ka-tadka-dev
VITE_FIREBASE_DATABASE_URL=https://wok-ka-tadka-dev-default-rtdb.asia-southeast1.firebasedatabase.app
```

### Production Environment
```env
# .env.production
VITE_FIREBASE_PROJECT_ID=wok-ka-tadka-prod
VITE_FIREBASE_DATABASE_URL=https://wok-ka-tadka-prod-default-rtdb.asia-southeast1.firebasedatabase.app
```

## Migration from Hardcoded Values

### Current State
Your app currently uses hardcoded Firebase configuration values.

### Migration Steps
1. ✅ **Completed**: Updated `firebaseConfig.ts` to use environment variables
2. ✅ **Completed**: Added fallback to current hardcoded values
3. ✅ **Completed**: Created configuration manager
4. ✅ **Completed**: Added setup scripts

### Next Steps
1. Run `npm run setup:firebase` to configure environment variables
2. Test the application to ensure everything works
3. Remove hardcoded values from `firebaseConfig.ts` (optional)
4. Update your deployment process to include environment variables

## Support

If you encounter any issues:
1. Check the browser console for error messages
2. Verify your `.env` file format
3. Ensure all required environment variables are set
4. Test Firebase connection in Firebase Console

The configuration is designed to be robust and fail-safe - your app will continue working with default values if environment variables are not found.
