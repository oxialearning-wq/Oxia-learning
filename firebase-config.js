// ========================================
// FIREBASE CONFIGURATION
// ========================================
// Replace these values with your Firebase project credentials
// Get these from Firebase Console > Project Settings > General

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';
import { getStorage } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js';

// Your web app's Firebase configuration

const firebaseConfig = {
  apiKey: "AIzaSyAs_pwE4TWSqhoIxHWQjUQnXy6iIUPzWw8",
  authDomain: "oxialearning-com.firebaseapp.com",
  projectId: "oxialearning-com",
  storageBucket: "oxialearning-com.firebasestorage.app",
  messagingSenderId: "1081825808979",
  appId: "1:1081825808979:web:51df9cced664fc6beeaca6",
  measurementId: "G-3WFLKLH86X"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase services
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

// ========================================
// FIRESTORE DATA STRUCTURE
// ========================================
/*
Collection: users
Document ID: {userId}
Fields:
  - name: string
  - email: string
  - role: "admin" | "student"
  - blocked: boolean
  - createdAt: timestamp

Collection: batches
Document ID: {batchId}
Fields:
  - name: string
  - description: string
  - price: number
  - createdAt: timestamp
  - updatedAt: timestamp

Collection: pdfs
Document ID: {pdfId}
Fields:
  - title: string
  - fileUrl: string
  - fileName: string
  - batchId: string (optional - if assigned to batch)
  - uploadedBy: string (userId)
  - uploadedAt: timestamp

Collection: videos
Document ID: {videoId}
Fields:
  - title: string
  - videoId: string (YouTube video ID)
  - batchId: string (optional)
  - uploadedBy: string (userId)
  - uploadedAt: timestamp

Collection: purchases
Document ID: {purchaseId}
Fields:
  - userId: string
  - batchId: string
  - purchasedAt: timestamp
  - amount: number
  - status: "approved"
  - approvedAt: timestamp

Collection: purchase-requests
Document ID: {requestId}
Fields:
  - userId: string
  - batchId: string
  - batchName: string
  - amount: number
  - buyerName: string
  - buyerEmail: string
  - buyerPhone: string
  - paymentScreenshot: string (URL)
  - transactionId: string (optional)
  - status: "pending" | "approved" | "rejected"
  - requestedAt: timestamp
  - approvedAt: timestamp (if approved)
  - rejectedAt: timestamp (if rejected)
  - rejectionReason: string (if rejected)

Collection: settings
Document ID: "payment"
Fields:
  - qrCodeUrl: string (Payment QR code image URL)
  - updatedAt: timestamp
*/

// ========================================
// FIRESTORE SECURITY RULES
// ========================================
/*
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    
    // Helper function to check if user is authenticated
    function isAuthenticated() {
      return request.auth != null;
    }
    
    // Helper function to check if user is admin
    function isAdmin() {
      return isAuthenticated() && 
             get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin';
    }
    
    // Helper function to check if user is not blocked
    function isNotBlocked() {
      return isAuthenticated() && 
             get(/databases/$(database)/documents/users/$(request.auth.uid)).data.blocked == false;
    }
    
    // Users collection
    match /users/{userId} {
      // Only allow read if authenticated and not blocked
      allow read: if isAuthenticated() && isNotBlocked();
      
      // Allow user to create their own document
      allow create: if isAuthenticated() && request.auth.uid == userId;
      
      // Only admin can update user documents (for blocking/unblocking)
      allow update: if isAdmin();
      
      // Only admin can delete
      allow delete: if isAdmin();
    }
    
    // Batches collection
    match /batches/{batchId} {
      // Anyone can read batches
      allow read: if isAuthenticated() && isNotBlocked();
      
      // Only admin can create, update, delete batches
      allow create, update, delete: if isAdmin();
    }
    
    // PDFs collection
    match /pdfs/{pdfId} {
      // Students can read PDFs if:
      // 1. PDF has no batchId (general content), OR
      // 2. User has purchased the batch
      allow read: if isAuthenticated() && isNotBlocked() && 
                    (resource.data.batchId == null || 
                     exists(/databases/$(database)/documents/purchases/$(request.auth.uid + '_' + resource.data.batchId)));
      
      // Only admin can create, update, delete PDFs
      allow create, update, delete: if isAdmin();
    }
    
    // Videos collection
    match /videos/{videoId} {
      // Same rules as PDFs
      allow read: if isAuthenticated() && isNotBlocked() && 
                    (resource.data.batchId == null || 
                     exists(/databases/$(database)/documents/purchases/$(request.auth.uid + '_' + resource.data.batchId)));
      
      // Only admin can create, update, delete videos
      allow create, update, delete: if isAdmin();
    }
    
    // Purchases collection
    match /purchases/{purchaseId} {
      // Users can read their own purchases
      allow read: if isAuthenticated() && isNotBlocked() && 
                    request.auth.uid == resource.data.userId;
      
      // Admin can read all purchases
      allow read: if isAdmin();
      
      // Only admin can create purchases (after approving requests)
      allow create: if isAdmin();
      
      // No one can update or delete purchases
      allow update, delete: if false;
    }
    
    // Purchase Requests collection
    match /purchase-requests/{requestId} {
      // Users can read their own requests
      allow read: if isAuthenticated() && isNotBlocked() && 
                    request.auth.uid == resource.data.userId;
      
      // Admin can read all requests
      allow read: if isAdmin();
      
      // Authenticated users can create purchase requests
      allow create: if isAuthenticated() && isNotBlocked();
      
      // Only admin can update requests (approve/reject)
      allow update: if isAdmin();
      
      // No one can delete requests
      allow delete: if false;
    }
    
    // Settings collection
    match /settings/{settingId} {
      // Anyone authenticated can read settings
      allow read: if isAuthenticated() && isNotBlocked();
      
      // Only admin can update settings
      allow create, update: if isAdmin();
      
      // No one can delete settings
      allow delete: if false;
    }
  }
}

// Storage Rules
service firebase.storage {
  match /b/{bucket}/o {
    match /pdfs/{allPaths=**} {
      // Only admin can upload
      allow write: if request.auth != null && 
                     get(/databases/(default)/documents/users/$(request.auth.uid)).data.role == 'admin';
      
      // Authenticated users can read
      allow read: if request.auth != null &&
                    get(/databases/(default)/documents/users/$(request.auth.uid)).data.blocked == false;
    }
    
    match /payment-proofs/{allPaths=**} {
      // Authenticated users can upload payment proofs
      allow write: if request.auth != null &&
                     get(/databases/(default)/documents/users/$(request.auth.uid)).data.blocked == false;
      
      // Admin can read payment proofs
      allow read: if request.auth != null && 
                    get(/databases/(default)/documents/users/$(request.auth.uid)).data.role == 'admin';
    }
    
    match /payment-qr/{allPaths=**} {
      // Only admin can upload QR code
      allow write: if request.auth != null && 
                     get(/databases/(default)/documents/users/$(request.auth.uid)).data.role == 'admin';
      
      // Everyone authenticated can read QR code
      allow read: if request.auth != null &&
                    get(/databases/(default)/documents/users/$(request.auth.uid)).data.blocked == false;
    }
  }
}
*/
