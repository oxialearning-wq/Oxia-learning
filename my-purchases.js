// ========================================
// MY PURCHASES - TRACK PURCHASE STATUS
// ========================================

import { auth, db } from './firebase-config.js';
import { signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { 
    collection, 
    query, 
    where, 
    getDocs, 
    doc, 
    getDoc 
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';

let currentUser = null;

// ========================================
// Auth Check
// ========================================

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = 'login.html';
        return;
    }
    
    currentUser = user;
    
    const userDoc = await getDoc(doc(db, 'users', user.uid));
    
    if (!userDoc.exists()) {
        await signOut(auth);
        window.location.href = 'login.html';
        return;
    }
    
    const userData = userDoc.data();
    
    if (userData.blocked) {
        alert('Your account has been blocked.');
        await signOut(auth);
        window.location.href = 'login.html';
        return;
    }
    
    if (userData.role === 'admin') {
        window.location.href = 'admin-dashboard.html';
        return;
    }
    
    document.getElementById('userName').textContent = userData.name;
    document.getElementById('userAvatar').textContent = userData.name.charAt(0).toUpperCase();
    
    loadPurchases();
});

// ========================================
// Load All Purchases
// ========================================

async function loadPurchases() {
    await loadApprovedPurchases();
    await loadPendingRequests();
    await loadRejectedRequests();
}

// ========================================
// Load Approved Purchases
// ========================================

async function loadApprovedPurchases() {
    const container = document.getElementById('approvedPurchases');
    container.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    
    try {
        const purchasesQuery = query(
            collection(db, 'purchases'),
            where('userId', '==', currentUser.uid),
            where('status', '==', 'approved')
        );
        
        const snapshot = await getDocs(purchasesQuery);
        const purchases = [];
        
        for (const docSnap of snapshot.docs) {
            const purchase = { id: docSnap.id, ...docSnap.data() };
            
            // Get batch details
            const batchDoc = await getDoc(doc(db, 'batches', purchase.batchId));
            if (batchDoc.exists()) {
                purchase.batchDetails = batchDoc.data();
            }
            
            purchases.push(purchase);
        }
        
        if (purchases.length === 0) {
            container.innerHTML = '<p style="text-align: center; color: var(--text-gray); padding: 2rem;">No approved purchases yet.</p>';
            return;
        }
        
        container.innerHTML = purchases.map(purchase => `
            <div class="batch-card">
                <div class="batch-header">
                    <h3>${purchase.batchDetails?.name || 'Batch'}</h3>
                    <span class="status-badge status-active">Active</span>
                </div>
                <p class="batch-description">${purchase.batchDetails?.description || ''}</p>
                <div class="batch-meta">
                    <span>💰 $${purchase.amount}</span>
                    <span>📅 ${formatDate(purchase.purchasedAt || purchase.approvedAt)}</span>
                </div>
                <a href="student-dashboard.html#batches" class="btn btn-primary btn-block">Access Content</a>
            </div>
        `).join('');
        
    } catch (error) {
        console.error('Error loading approved purchases:', error);
        container.innerHTML = '<p style="text-align: center; color: var(--error);">Error loading purchases</p>';
    }
}

// ========================================
// Load Pending Requests
// ========================================

async function loadPendingRequests() {
    const container = document.getElementById('pendingPurchases');
    container.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    
    try {
        const requestsQuery = query(
            collection(db, 'purchase-requests'),
            where('userId', '==', currentUser.uid),
            where('status', '==', 'pending')
        );
        
        const snapshot = await getDocs(requestsQuery);
        const requests = [];
        
        snapshot.forEach(doc => {
            requests.push({ id: doc.id, ...doc.data() });
        });
        
        if (requests.length === 0) {
            container.innerHTML = '<p style="text-align: center; color: var(--text-gray); padding: 2rem;">No pending requests.</p>';
            return;
        }
        
        container.innerHTML = requests.map(request => `
            <div class="content-item" style="margin-bottom: 1rem;">
                <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 1rem;">
                    <div>
                        <h4>📦 ${request.batchName}</h4>
                        <p style="color: var(--text-gray); font-size: 0.875rem; margin-top: 0.5rem;">
                            Requested on: ${formatDate(request.requestedAt)}
                        </p>
                    </div>
                    <span class="status-badge" style="background: #FEF3C7; color: #F59E0B;">⏳ Pending</span>
                </div>
                <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 1rem; padding: 1rem; background: var(--light-bg); border-radius: var(--radius-md);">
                    <div>
                        <p style="font-size: 0.875rem; color: var(--text-gray);">Amount</p>
                        <p style="font-weight: 600; color: var(--primary-dark);">$${request.amount}</p>
                    </div>
                    <div>
                        <p style="font-size: 0.875rem; color: var(--text-gray);">Status</p>
                        <p style="font-weight: 600; color: #F59E0B;">Under Review</p>
                    </div>
                    ${request.transactionId ? `
                    <div>
                        <p style="font-size: 0.875rem; color: var(--text-gray);">Transaction ID</p>
                        <p style="font-weight: 600; color: var(--primary-dark);">${request.transactionId}</p>
                    </div>
                    ` : ''}
                </div>
                ${request.paymentScreenshot ? `
                <a href="${request.paymentScreenshot}" target="_blank" class="btn btn-outline" style="margin-top: 1rem;">View Payment Screenshot</a>
                ` : ''}
            </div>
        `).join('');
        
    } catch (error) {
        console.error('Error loading pending requests:', error);
        container.innerHTML = '<p style="text-align: center; color: var(--error);">Error loading requests</p>';
    }
}

// ========================================
// Load Rejected Requests
// ========================================

async function loadRejectedRequests() {
    const container = document.getElementById('rejectedPurchases');
    container.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    
    try {
        const requestsQuery = query(
            collection(db, 'purchase-requests'),
            where('userId', '==', currentUser.uid),
            where('status', '==', 'rejected')
        );
        
        const snapshot = await getDocs(requestsQuery);
        const requests = [];
        
        snapshot.forEach(doc => {
            requests.push({ id: doc.id, ...doc.data() });
        });
        
        if (requests.length === 0) {
            container.innerHTML = '<p style="text-align: center; color: var(--text-gray); padding: 2rem;">No rejected requests.</p>';
            return;
        }
        
        container.innerHTML = requests.map(request => `
            <div class="content-item" style="margin-bottom: 1rem;">
                <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 1rem;">
                    <div>
                        <h4>📦 ${request.batchName}</h4>
                        <p style="color: var(--text-gray); font-size: 0.875rem; margin-top: 0.5rem;">
                            Requested on: ${formatDate(request.requestedAt)}
                        </p>
                    </div>
                    <span class="status-badge status-blocked">❌ Rejected</span>
                </div>
                ${request.rejectionReason ? `
                <div style="padding: 1rem; background: #FEE2E2; border-radius: var(--radius-md); margin-bottom: 1rem;">
                    <p style="font-size: 0.875rem; color: var(--error); font-weight: 600; margin-bottom: 0.5rem;">Rejection Reason:</p>
                    <p style="font-size: 0.875rem; color: var(--error);">${request.rejectionReason}</p>
                </div>
                ` : ''}
                <a href="browse-batches.html" class="btn btn-primary">Try Again</a>
            </div>
        `).join('');
        
    } catch (error) {
        console.error('Error loading rejected requests:', error);
        container.innerHTML = '<p style="text-align: center; color: var(--error);">Error loading requests</p>';
    }
}

// ========================================
// Format Date Helper
// ========================================

function formatDate(timestamp) {
    if (!timestamp) return 'N/A';
    
    // Handle Firestore timestamp
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    
    return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
}

// ========================================
// Logout
// ========================================

document.getElementById('logoutBtn').addEventListener('click', async (e) => {
    e.preventDefault();
    
    if (confirm('Are you sure you want to logout?')) {
        try {
            await signOut(auth);
            window.location.href = 'login.html';
        } catch (error) {
            console.error('Logout error:', error);
            alert('Error logging out. Please try again.');
        }
    }
});


