// ========================================
// AUTHENTICATION LOGIC
// Handles login and signup
// ========================================

import { auth, db } from './firebase-config.js';
import { 
    createUserWithEmailAndPassword, 
    signInWithEmailAndPassword,
    onAuthStateChanged 
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { 
    doc, 
    setDoc, 
    getDoc,
    serverTimestamp 
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';

// ========================================
// Helper Functions
// ========================================

function showError(message) {
    const errorDiv = document.getElementById('errorMessage');
    if (errorDiv) {
        errorDiv.textContent = message;
        errorDiv.classList.remove('hidden');
        setTimeout(() => {
            errorDiv.classList.add('hidden');
        }, 5000);
    }
}

function showSuccess(message) {
    const successDiv = document.getElementById('successMessage');
    if (successDiv) {
        successDiv.textContent = message;
        successDiv.classList.remove('hidden');
        setTimeout(() => {
            successDiv.classList.add('hidden');
        }, 3000);
    }
}

// ========================================
// Check if user is already logged in
// ========================================

onAuthStateChanged(auth, async (user) => {
    if (user) {
        // User is signed in, check their role and redirect
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        
        if (userDoc.exists()) {
            const userData = userDoc.data();
            
            // Check if user is blocked
            if (userData.blocked) {
                showError('Your account has been blocked. Please contact support.');
                await auth.signOut();
                return;
            }
            
            // Redirect based on role
            if (window.location.pathname.includes('login.html') || 
                window.location.pathname.includes('signup.html') ||
                window.location.pathname.includes('index.html') ||
                window.location.pathname === '/') {
                
                if (userData.role === 'admin') {
                    window.location.href = 'admin-dashboard.html';
                } else {
                    window.location.href = 'student-dashboard.html';
                }
            }
        }
    }
});

// ========================================
// Signup Logic
// ========================================

const signupForm = document.getElementById('signupForm');
if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const name = document.getElementById('name').value.trim();
        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;
        const role = document.getElementById('role').value;
        
        try {
            // Create user account
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;
            
            // Save user data to Firestore
            await setDoc(doc(db, 'users', user.uid), {
                name: name,
                email: email,
                role: role,
                blocked: false,
                createdAt: serverTimestamp()
            });
            
            showSuccess('Account created successfully! Redirecting...');
            
            // Redirect based on role
            setTimeout(() => {
                if (role === 'admin') {
                    window.location.href = 'admin-dashboard.html';
                } else {
                    window.location.href = 'student-dashboard.html';
                }
            }, 1500);
            
        } catch (error) {
            console.error('Signup error:', error);
            let errorMessage = 'Failed to create account. ';
            
            switch (error.code) {
                case 'auth/email-already-in-use':
                    errorMessage += 'This email is already registered.';
                    break;
                case 'auth/invalid-email':
                    errorMessage += 'Invalid email address.';
                    break;
                case 'auth/weak-password':
                    errorMessage += 'Password should be at least 6 characters.';
                    break;
                default:
                    errorMessage += error.message;
            }
            
            showError(errorMessage);
        }
    });
}

// ========================================
// Login Logic
// ========================================

const loginForm = document.getElementById('loginForm');
if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;
        
        try {
            // Sign in user
            const userCredential = await signInWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;
            
            // Get user data from Firestore
            const userDoc = await getDoc(doc(db, 'users', user.uid));
            
            if (!userDoc.exists()) {
                throw new Error('User data not found. Please contact support.');
            }
            
            const userData = userDoc.data();
            
            // Check if user is blocked
            if (userData.blocked) {
                await auth.signOut();
                showError('Your account has been blocked. Please contact support.');
                return;
            }
            
            showSuccess('Login successful! Redirecting...');
            
            // Redirect based on role
            setTimeout(() => {
                if (userData.role === 'admin') {
                    window.location.href = 'admin-dashboard.html';
                } else {
                    window.location.href = 'student-dashboard.html';
                }
            }, 1000);
            
        } catch (error) {
            console.error('Login error:', error);
            let errorMessage = 'Failed to login. ';
            
            switch (error.code) {
                case 'auth/user-not-found':
                case 'auth/wrong-password':
                    errorMessage += 'Invalid email or password.';
                    break;
                case 'auth/invalid-email':
                    errorMessage += 'Invalid email address.';
                    break;
                case 'auth/user-disabled':
                    errorMessage += 'This account has been disabled.';
                    break;
                default:
                    errorMessage += error.message;
            }
            
            showError(errorMessage);
        }
    });
}
