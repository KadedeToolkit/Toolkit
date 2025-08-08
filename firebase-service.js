// Firebase Database Service
const { ipcRenderer } = require('electron');

// Firebase imports - using require for Electron compatibility
const { initializeApp } = require('firebase/app');
const { 
    getFirestore, 
    collection, 
    doc, 
    addDoc, 
    updateDoc, 
    deleteDoc, 
    getDocs, 
    getDoc,
    query,
    where,
    orderBy,
    limit,
    onSnapshot
} = require('firebase/firestore');

// Firebase configuration
const firebaseConfig = {
    // TODO: Replace with your actual Firebase configuration
    apiKey: "AIzaSyCTrcl7MnCxQwKr7O7HJHq71U4rRCbBUYc",
    authDomain: "kadede-support-tools.firebaseapp.com",
    projectId: "kadede-support-tools",
    storageBucket: "kadede-support-tools.firebasestorage.app",
    messagingSenderId: "111449530540",
    appId: "1:111449530540:web:a22e3edc4951bf26133f09",
};

// Initialize Firebase
let app = null;
let db = null;
let isFirebaseInitialized = false;

// Initialize Firebase connection
function initializeFirebase() {
    try {
        if (!isFirebaseInitialized) {
            app = initializeApp(firebaseConfig);
            db = getFirestore(app);
            isFirebaseInitialized = true;
            console.log('Firebase initialized successfully');
        }
        return true;
    } catch (error) {
        console.error('Error initializing Firebase:', error);
        return false;
    }
}

// Check if Firebase is available
function isFirebaseAvailable() {
    return isFirebaseInitialized && db !== null;
}

// User Management Functions
class FirebaseUserService {
    constructor() {
        this.collectionName = 'users';
        this.initialized = false;
    }

    async init() {
        this.initialized = initializeFirebase();
        return this.initialized;
    }

    // Add a new user
    async addUser(userData) {
        try {
            if (!this.initialized) {
                throw new Error('Firebase not initialized');
            }

            const userDoc = {
                ...userData,
                createdDate: new Date().toISOString(),
                lastModified: new Date().toISOString()
            };

            const docRef = await addDoc(collection(db, this.collectionName), userDoc);
            console.log('User added with ID:', docRef.id);
            return { success: true, id: docRef.id };
        } catch (error) {
            console.error('Error adding user:', error);
            return { success: false, error: error.message };
        }
    }

    // Get all users
    async getAllUsers() {
        try {
            if (!this.initialized) {
                throw new Error('Firebase not initialized');
            }

            const querySnapshot = await getDocs(collection(db, this.collectionName));
            const users = [];
            
            querySnapshot.forEach((doc) => {
                users.push({
                    id: doc.id,
                    ...doc.data()
                });
            });

            return { success: true, data: users };
        } catch (error) {
            console.error('Error getting users:', error);
            return { success: false, error: error.message };
        }
    }

    // Get user by ID
    async getUserById(userId) {
        try {
            if (!this.initialized) {
                throw new Error('Firebase not initialized');
            }

            const docRef = doc(db, this.collectionName, userId);
            const docSnap = await getDoc(docRef);

            if (docSnap.exists()) {
                return { 
                    success: true, 
                    data: { id: docSnap.id, ...docSnap.data() } 
                };
            } else {
                return { success: false, error: 'User not found' };
            }
        } catch (error) {
            console.error('Error getting user:', error);
            return { success: false, error: error.message };
        }
    }

    // Update user
    async updateUser(userId, userData) {
        try {
            if (!this.initialized) {
                throw new Error('Firebase not initialized');
            }

            const userRef = doc(db, this.collectionName, userId);
            const updateData = {
                ...userData,
                lastModified: new Date().toISOString()
            };

            await updateDoc(userRef, updateData);
            console.log('User updated successfully');
            return { success: true };
        } catch (error) {
            console.error('Error updating user:', error);
            return { success: false, error: error.message };
        }
    }

    // Delete user
    async deleteUser(userId) {
        try {
            if (!this.initialized) {
                throw new Error('Firebase not initialized');
            }

            await deleteDoc(doc(db, this.collectionName, userId));
            console.log('User deleted successfully');
            return { success: true };
        } catch (error) {
            console.error('Error deleting user:', error);
            return { success: false, error: error.message };
        }
    }

    // Search users by email
    async getUserByEmail(email) {
        try {
            if (!this.initialized) {
                throw new Error('Firebase not initialized');
            }

            const q = query(
                collection(db, this.collectionName), 
                where('email', '==', email)
            );
            const querySnapshot = await getDocs(q);
            
            if (!querySnapshot.empty) {
                const doc = querySnapshot.docs[0];
                return { 
                    success: true, 
                    data: { id: doc.id, ...doc.data() } 
                };
            } else {
                return { success: false, error: 'User not found' };
            }
        } catch (error) {
            console.error('Error searching user by email:', error);
            return { success: false, error: error.message };
        }
    }

    // Get users by role
    async getUsersByRole(role) {
        try {
            if (!this.initialized) {
                throw new Error('Firebase not initialized');
            }

            const q = query(
                collection(db, this.collectionName), 
                where('role', '==', role)
            );
            const querySnapshot = await getDocs(q);
            const users = [];
            
            querySnapshot.forEach((doc) => {
                users.push({
                    id: doc.id,
                    ...doc.data()
                });
            });

            return { success: true, data: users };
        } catch (error) {
            console.error('Error getting users by role:', error);
            return { success: false, error: error.message };
        }
    }

    // Get users by status
    async getUsersByStatus(status) {
        try {
            if (!this.initialized) {
                throw new Error('Firebase not initialized');
            }

            const q = query(
                collection(db, this.collectionName), 
                where('status', '==', status)
            );
            const querySnapshot = await getDocs(q);
            const users = [];
            
            querySnapshot.forEach((doc) => {
                users.push({
                    id: doc.id,
                    ...doc.data()
                });
            });

            return { success: true, data: users };
        } catch (error) {
            console.error('Error getting users by status:', error);
            return { success: false, error: error.message };
        }
    }

    // Batch import users
    async batchImportUsers(usersArray) {
        try {
            if (!this.initialized) {
                throw new Error('Firebase not initialized');
            }

            const results = [];
            for (const userData of usersArray) {
                const result = await this.addUser(userData);
                results.push(result);
            }

            const successful = results.filter(r => r.success).length;
            const failed = results.filter(r => !r.success).length;

            return { 
                success: true, 
                imported: successful, 
                failed: failed,
                results: results 
            };
        } catch (error) {
            console.error('Error batch importing users:', error);
            return { success: false, error: error.message };
        }
    }
}

// Create and export service instance
const firebaseUserService = new FirebaseUserService();

// Export for use in renderer process
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        FirebaseUserService,
        firebaseUserService,
        initializeFirebase,
        isFirebaseAvailable
    };
}