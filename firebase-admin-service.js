// Required modules
const path = require('path');

// Firebase Admin SDK import with error handling
let admin;
try {
  admin = require('firebase-admin');
} catch (error) {
  console.warn('Firebase Admin SDK not available from default location:', error.message);
  
  // Try alternative paths for packaged app
  const alternativePaths = [
    path.join(process.resourcesPath || '', 'node_modules', 'firebase-admin'),
    path.join(__dirname, '..', 'node_modules', 'firebase-admin'),
    path.join(process.cwd(), 'node_modules', 'firebase-admin')
  ];
  
  for (const altPath of alternativePaths) {
    try {
      console.log(`Trying alternative path: ${altPath}`);
      admin = require(altPath);
      console.log(`✅ Firebase Admin SDK loaded from: ${altPath}`);
      break;
    } catch (altError) {
      console.log(`❌ Failed to load from: ${altPath}`);
    }
  }
  
  if (!admin) {
    console.warn('Firebase Admin SDK not available from any location');
    admin = null;
  }
}
const fs = require('fs');

// Load Firebase configuration with multiple path fallback
function loadFirebaseConfig() {
  try {
    // Multiple possible paths for Firebase config
    const possiblePaths = [
      path.join(__dirname, 'firebase-config.json'),
      path.join(process.cwd(), 'firebase-config.json'),
      path.join(process.resourcesPath || '', 'app.asar', 'firebase-config.json'),
      path.join(process.resourcesPath || '', 'firebase-config.json'),
      path.join(__dirname, '..', 'firebase-config.json')
    ];
    
    console.log('🔍 Searching for Firebase config file...');
    console.log('Current working directory:', process.cwd());
    console.log('__dirname:', __dirname);
    console.log('process.resourcesPath:', process.resourcesPath || 'undefined');
    
    for (let i = 0; i < possiblePaths.length; i++) {
      const configPath = possiblePaths[i];
      console.log(`Checking path ${i + 1}/${possiblePaths.length}: ${configPath}`);
      
      if (fs.existsSync(configPath)) {
        console.log('✅ Firebase config file found at:', configPath);
        try {
          const configData = fs.readFileSync(configPath, 'utf8');
          const config = JSON.parse(configData);
          
          // Validate config has required fields
          if (config.project_id && config.private_key && config.client_email) {
            console.log('✅ Firebase config validated successfully');
            console.log('Project ID:', config.project_id);
            console.log('Client Email:', config.client_email);
            return config;
          } else {
            console.warn('⚠️ Firebase config file found but missing required fields');
          }
        } catch (parseError) {
          console.error('❌ Error parsing Firebase config:', parseError.message);
        }
      }
    }
    
    console.warn('⚠️ Firebase config file not found in any expected location');
    console.warn('Application will run in offline mode');
    return null;
    
  } catch (error) {
    console.error('❌ Error loading Firebase config:', error);
    return null;
  }
}

const serviceAccount = loadFirebaseConfig();

class FirebaseAdminService {
  constructor() {
    this.initialized = false;
    this.db = null;
  }

  initialize() {
    try {
      console.log('🚀 Initializing Firebase Admin Service...');
      
      if (!admin) {
        console.warn('⚠️ Firebase Admin SDK not available. Running in offline mode.');
        return { success: false, error: 'Firebase Admin SDK not available. Running in offline mode.' };
      }

      if (!this.initialized) {
        // Check if service account is valid
        if (!serviceAccount) {
          console.warn('⚠️ Firebase config not found. Application running in offline mode.');
          console.warn('📝 To enable Firebase features:');
          console.warn('   1. Ensure firebase-config.json exists in the application directory');
          console.warn('   2. Verify the file contains valid service account credentials');
          console.warn('   3. Restart the application');
          return { success: false, error: 'Firebase config not found. Running in offline mode.' };
        }
        
        if (serviceAccount.project_id === 'your-project-id') {
          console.warn('⚠️ Firebase Admin SDK not configured. Please update firebase-config.json with your service account credentials.');
          return { success: false, error: 'Firebase not configured. Please update firebase-config.json with your service account credentials.' };
        }

        // Check if Firebase app is already initialized
        if (admin.apps.length === 0) {
          console.log('🔧 Initializing Firebase Admin SDK...');
          console.log('📊 Project ID:', serviceAccount.project_id);
          
          // Initialize Firebase Admin SDK
          admin.initializeApp({
            credential: admin.credential.cert(serviceAccount),
            databaseURL: `https://${serviceAccount.project_id}-default-rtdb.firebaseio.com`
          });
          
          console.log('✅ Firebase Admin SDK initialized');
        } else {
          console.log('♻️ Firebase Admin SDK already initialized');
        }
        
        console.log('🔗 Connecting to Firestore...');
        this.db = admin.firestore();
        this.initialized = true;
        console.log('✅ Firebase Admin SDK initialized successfully');
        console.log('🎉 Firebase connection established!');
      }
      return { success: true, message: 'Firebase Admin initialized successfully' };
    } catch (error) {
      console.error('❌ Firebase Admin initialization error:', error);
      console.error('🔍 Error details:', {
        message: error.message,
        code: error.code || 'unknown',
        stack: error.stack
      });
      
      // Provide helpful error messages
      let helpfulMessage = error.message;
      if (error.message.includes('private_key')) {
        helpfulMessage = 'Invalid private key in Firebase config. Please check your service account credentials.';
      } else if (error.message.includes('project_id')) {
        helpfulMessage = 'Invalid project ID in Firebase config. Please verify your project settings.';
      } else if (error.message.includes('network')) {
        helpfulMessage = 'Network error connecting to Firebase. Please check your internet connection.';
      }
      
      return { success: false, error: helpfulMessage };
    }
  }

  async addUser(userData) {
    try {
      if (!this.initialized) {
        const initResult = this.initialize();
        if (!initResult.success) {
          return initResult;
        }
      }

      const docRef = await this.db.collection('users').add({
        ...userData,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      return { 
        success: true, 
        id: docRef.id,
        message: 'User added successfully' 
      };
    } catch (error) {
      console.error('Error adding user:', error);
      return { success: false, error: error.message };
    }
  }

  async getUser(userId) {
    try {
      if (!this.initialized) {
        const initResult = this.initialize();
        if (!initResult.success) {
          return initResult;
        }
      }

      const doc = await this.db.collection('users').doc(userId).get();
      
      if (!doc.exists) {
        return { success: false, error: 'User not found' };
      }

      return { 
        success: true, 
        data: { id: doc.id, ...doc.data() }
      };
    } catch (error) {
      console.error('Error getting user:', error);
      return { success: false, error: error.message };
    }
  }

  async getAllUsers() {
    try {
      if (!this.initialized) {
        const initResult = this.initialize();
        if (!initResult.success) {
          return initResult;
        }
      }

      const snapshot = await this.db.collection('users').get();
      const users = [];
      
      snapshot.forEach(doc => {
        users.push({ id: doc.id, ...doc.data() });
      });

      return { success: true, data: users };
    } catch (error) {
      console.error('Error getting all users:', error);
      return { success: false, error: error.message };
    }
  }

  async updateUser(userId, updateData) {
    try {
      if (!this.initialized) {
        const initResult = this.initialize();
        if (!initResult.success) {
          return initResult;
        }
      }

      await this.db.collection('users').doc(userId).update({
        ...updateData,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      return { success: true, message: 'User updated successfully' };
    } catch (error) {
      console.error('Error updating user:', error);
      return { success: false, error: error.message };
    }
  }

  async deleteUser(userId) {
    try {
      if (!this.initialized) {
        const initResult = this.initialize();
        if (!initResult.success) {
          return initResult;
        }
      }

      await this.db.collection('users').doc(userId).delete();
      return { success: true, message: 'User deleted successfully' };
    } catch (error) {
      console.error('Error deleting user:', error);
      return { success: false, error: error.message };
    }
  }

  async getUserByEmail(email) {
    try {
      if (!this.initialized) {
        const initResult = this.initialize();
        if (!initResult.success) {
          return initResult;
        }
      }

      const snapshot = await this.db.collection('users').where('email', '==', email).get();
      
      if (snapshot.empty) {
        return { success: false, error: 'User not found' };
      }

      const doc = snapshot.docs[0];
      return { 
        success: true, 
        data: { id: doc.id, ...doc.data() }
      };
    } catch (error) {
      console.error('Error getting user by email:', error);
      return { success: false, error: error.message };
    }
  }

  async getUsersByRole(role) {
    try {
      if (!this.initialized) {
        const initResult = this.initialize();
        if (!initResult.success) {
          return initResult;
        }
      }

      const snapshot = await this.db.collection('users').where('role', '==', role).get();
      const users = [];
      
      snapshot.forEach(doc => {
        users.push({ id: doc.id, ...doc.data() });
      });

      return { success: true, data: users };
    } catch (error) {
      console.error('Error getting users by role:', error);
      return { success: false, error: error.message };
    }
  }

  async getUsersByStatus(status) {
    try {
      if (!this.initialized) {
        const initResult = this.initialize();
        if (!initResult.success) {
          return initResult;
        }
      }

      const snapshot = await this.db.collection('users').where('status', '==', status).get();
      const users = [];
      
      snapshot.forEach(doc => {
        users.push({ id: doc.id, ...doc.data() });
      });

      return { success: true, data: users };
    } catch (error) {
      console.error('Error getting users by status:', error);
      return { success: false, error: error.message };
    }
  }

  async batchImportUsers(usersArray) {
    try {
      if (!this.initialized) {
        const initResult = this.initialize();
        if (!initResult.success) {
          return initResult;
        }
      }

      const batch = this.db.batch();
      const results = [];

      usersArray.forEach((userData, index) => {
        const docRef = this.db.collection('users').doc();
        batch.set(docRef, {
          ...userData,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        results.push({ id: docRef.id, index });
      });

      await batch.commit();
      return { 
        success: true, 
        message: `Successfully imported ${usersArray.length} users`,
        data: results
      };
    } catch (error) {
      console.error('Error batch importing users:', error);
      return { success: false, error: error.message };
    }
  }

  async checkAvailability() {
    try {
      if (!admin) {
        return { 
          available: false, 
          error: 'Firebase Admin SDK module not found. Please install firebase-admin package.',
          suggestion: 'Run: npm install firebase-admin'
        };
      }

      if (!this.initialized) {
        const initResult = this.initialize();
        if (!initResult.success) {
          return { available: false, error: initResult.error };
        }
      }

      // Test connection by trying to read from a collection
      await this.db.collection('users').limit(1).get();
      return { 
        available: true, 
        message: 'Firebase connection successful',
        projectId: serviceAccount?.project_id
      };
    } catch (error) {
      console.error('Firebase availability check failed:', error);
      return { 
        available: false, 
        error: error.message,
        details: 'Failed to connect to Firebase. Check your internet connection and Firebase configuration.'
      };
    }
  }

  async testConnection() {
    console.log('🧪 Testing Firebase connection...');
    const result = await this.checkAvailability();
    
    if (result.available) {
      console.log('✅ Firebase connection successful!');
      console.log(`📊 Project ID: ${result.projectId}`);
      console.log('🔥 Firebase services are ready!');
    } else {
      console.log('❌ Firebase connection failed:');
      console.log(`🚨 Error: ${result.error}`);
      if (result.suggestion) {
        console.log(`💡 Suggestion: ${result.suggestion}`);
      }
      if (result.details) {
        console.log(`📝 Details: ${result.details}`);
      }
      console.log('⚠️ Application will continue in offline mode');
      console.log('📋 Some features may not be available without Firebase connection');
    }
    
    return result;
  }
}

module.exports = new FirebaseAdminService();