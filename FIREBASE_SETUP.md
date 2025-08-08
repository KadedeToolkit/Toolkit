# Firebase Admin SDK Setup Guide

## Overview
KaDeDe Toolkit Launcher now uses Firebase Admin SDK for better compatibility with Electron and improved security. This guide will help you set up Firebase for your application.

## Prerequisites
1. A Firebase project
2. Firebase service account credentials

## Setup Steps

### 1. Create Firebase Project
1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Click "Add project" or select an existing project
3. Follow the setup wizard

### 2. Enable Firestore Database
1. In your Firebase project, go to "Firestore Database"
2. Click "Create database"
3. Choose "Start in test mode" for development (you can change this later)
4. Select a location for your database

### 3. Generate Service Account Key
1. In Firebase Console, go to Project Settings (gear icon)
2. Click on "Service accounts" tab
3. Click "Generate new private key"
4. Download the JSON file

### 4. Configure KaDeDe Toolkit
1. Open the downloaded JSON file
2. Copy the contents
3. Replace the contents of `firebase-config.json` in your KaDeDe Toolkit directory
4. Make sure all fields are properly filled:
   - `project_id`: Your Firebase project ID
   - `private_key`: Your private key (keep the \n characters)
   - `client_email`: Your service account email
   - Other fields from the downloaded JSON

### 5. Security Rules (Optional but Recommended)
For production use, update your Firestore security rules:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Allow read/write access to users collection
    match /users/{document} {
      allow read, write: if true; // Customize based on your needs
    }
  }
}
```

## Features Supported

The Firebase Admin SDK integration supports all the original features:

- ✅ Add users
- ✅ Get user by ID
- ✅ Get user by email
- ✅ Get all users
- ✅ Update user data
- ✅ Delete users
- ✅ Get users by role
- ✅ Get users by status
- ✅ Batch import users
- ✅ Check Firebase availability

## Troubleshooting

### Common Issues

1. **"Firebase not configured" error**
   - Make sure `firebase-config.json` contains valid credentials
   - Verify that `project_id` is not the default "your-project-id"

2. **Permission denied errors**
   - Check your Firestore security rules
   - Ensure your service account has the necessary permissions

3. **Network connectivity issues**
   - Verify internet connection
   - Check if your firewall allows Firebase connections

### Development vs Production

- **Development**: Use test mode Firestore rules for easier testing
- **Production**: Implement proper security rules and authentication

## Benefits of Firebase Admin SDK

1. **Better Electron Compatibility**: No more module loading issues
2. **Enhanced Security**: Server-side SDK with admin privileges
3. **Improved Performance**: Direct database access without client-side limitations
4. **Simplified Deployment**: No browser-specific dependencies

## File Structure

```
KaDeDe_Toolkit/
├── firebase-admin-service.js    # Firebase Admin SDK service
├── firebase-config.json         # Your Firebase credentials (keep private!)
├── FIREBASE_SETUP.md           # This guide
└── main.js                     # Main application file
```

## Important Security Notes

⚠️ **Never commit `firebase-config.json` to version control!**
⚠️ **Keep your service account credentials secure**
⚠️ **Use environment variables for production deployments**

For production deployments, consider using environment variables instead of the JSON file:

```javascript
// Example: Using environment variables
const serviceAccount = {
  type: "service_account",
  project_id: process.env.FIREBASE_PROJECT_ID,
  private_key_id: process.env.FIREBASE_PRIVATE_KEY_ID,
  private_key: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
  client_email: process.env.FIREBASE_CLIENT_EMAIL,
  // ... other fields
};
```