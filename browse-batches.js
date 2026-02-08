// ========================================
// BROWSE BATCHES - STUDENT PURCHASE
// ========================================

import { auth, db, storage } from './firebase-config.js';
import { signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { 
    collection, 
    getDocs, 
    doc, 
    getDoc,
    addDoc,
    query,
    where,
    serverTimestamp 
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';
import { 
    ref, 
    uploadBytesResumable, 
    getDownloadURL 
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js';

let currentUser = null;
let selectedBatch = null;
let userPurchases = [];
let paymentQRUrl = '';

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
    
    // Pre-fill form with user data
    document.getElementById('buyerName').value = userData.name;
    document.getElementById('buyerEmail').value = userData.email;
    
    // Load user's existing purchases
    await loadUserPurchases();
    
    // Load payment QR code
    await loadPaymentQR();
    
    // Load batches
    loadBatches();
});

// ========================================
// Load Payment QR Code
// ========================================

async function loadPaymentQR() {
    try {
        const settingsDoc = await getDoc(doc(db, 'settings', 'payment'));
        
        if (settingsDoc.exists()) {
            const data = settingsDoc.data();
            paymentQRUrl = data.qrCodeUrl || '';
        }
    } catch (error) {
        console.error('Error loading payment QR:', error);
    }
}

// ========================================
// Load User Purchases
// ========================================

async function loadUserPurchases() {
    try {
        // Load approved purchases
        const purchasesQuery = query(
            collection(db, 'purchases'),
            where('userId', '==', currentUser.uid),
            where('status', '==', 'approved')
        );
        
        const snapshot = await getDocs(purchasesQuery);
        userPurchases = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));
        
    } catch (error) {
        console.error('Error loading purchases:', error);
    }
}

// ========================================
// Load Batches
// ========================================

async function loadBatches() {
    const container = document.getElementById('batchesContainer');
    container.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    
    try {
        const snapshot = await getDocs(collection(db, 'batches'));
        const batches = [];
        
        for (const docSnap of snapshot.docs) {
            const batchData = { id: docSnap.id, ...docSnap.data() };
            
            // Count resources
            const pdfsQuery = query(
                collection(db, 'pdfs'),
                where('batchId', '==', docSnap.id)
            );
            const pdfsSnapshot = await getDocs(pdfsQuery);
            
            const videosQuery = query(
                collection(db, 'videos'),
                where('batchId', '==', docSnap.id)
            );
            const videosSnapshot = await getDocs(videosQuery);
            
            batchData.pdfCount = pdfsSnapshot.size;
            batchData.videoCount = videosSnapshot.size;
            
            // Check if already purchased
            batchData.isPurchased = userPurchases.some(p => p.batchId === docSnap.id);
            
            batches.push(batchData);
        }
        
        if (batches.length === 0) {
            container.innerHTML = '<p style="text-align: center; color: var(--text-gray); padding: 2rem;">No batches available yet.</p>';
            return;
        }
        
        container.innerHTML = batches.map(batch => `
            <div class="batch-card ${batch.isPurchased ? 'purchased-batch' : ''}">
                ${batch.isPurchased ? '<div class="purchased-badge">✓ Purchased</div>' : ''}
                <div class="batch-header">
                    <h3>${batch.name}</h3>
                    <span class="batch-price">$${batch.price}</span>
                </div>
                <p class="batch-description">${batch.description}</p>
                <div class="batch-meta">
                    <span>📄 ${batch.pdfCount} PDFs</span>
                    <span>▶️ ${batch.videoCount} Videos</span>
                </div>
                ${batch.isPurchased 
                    ? '<button class="btn btn-secondary btn-block" disabled>Already Purchased</button>'
                    : `<button class="btn btn-primary btn-block" onclick="openPurchaseModal('${batch.id}', '${batch.name}', '${batch.description}', ${batch.price})">Purchase Now</button>`
                }
            </div>
        `).join('');
        
    } catch (error) {
        console.error('Error loading batches:', error);
        container.innerHTML = '<p style="text-align: center; color: var(--error);">Error loading batches</p>';
    }
}

// ========================================
// Purchase Modal
// ========================================

window.openPurchaseModal = function(batchId, name, description, price) {
    selectedBatch = { id: batchId, name, description, price };
    
    document.getElementById('modalBatchName').textContent = name;
    document.getElementById('modalBatchDescription').textContent = description;
    document.getElementById('modalBatchPrice').textContent = `$${price}`;
    document.getElementById('paymentAmount').textContent = `$${price}`;
    
    // Show step 1
    document.getElementById('step1').classList.remove('hidden');
    document.getElementById('step2').classList.add('hidden');
    document.getElementById('step3').classList.add('hidden');
    
    document.getElementById('purchaseModal').classList.add('active');
};

document.getElementById('closePurchaseModal').addEventListener('click', () => {
    document.getElementById('purchaseModal').classList.remove('active');
});

document.getElementById('purchaseModal').addEventListener('click', (e) => {
    if (e.target.id === 'purchaseModal') {
        document.getElementById('purchaseModal').classList.remove('active');
    }
});

// ========================================
// Step 1: Form Submission
// ========================================

document.getElementById('purchaseForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const name = document.getElementById('buyerName').value.trim();
    const email = document.getElementById('buyerEmail').value.trim();
    const phone = document.getElementById('buyerPhone').value.trim();
    
    if (!name || !email || !phone) {
        alert('Please fill in all required fields');
        return;
    }
    
    // Check if payment QR exists
    if (!paymentQRUrl) {
        alert('Payment QR code not configured. Please contact admin.');
        return;
    }
    
    // Store buyer info temporarily
    selectedBatch.buyerInfo = { name, email, phone };
    
    // Show payment QR
    document.getElementById('paymentQR').src = paymentQRUrl;
    
    // Move to step 2
    document.getElementById('step1').classList.add('hidden');
    document.getElementById('step2').classList.remove('hidden');
});

// ========================================
// Back to Form
// ========================================

document.getElementById('backToForm').addEventListener('click', () => {
    document.getElementById('step2').classList.add('hidden');
    document.getElementById('step1').classList.remove('hidden');
});

// ========================================
// Step 2: Payment Proof Submission
// ========================================

document.getElementById('paymentProofForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const screenshotFile = document.getElementById('paymentScreenshot').files[0];
    const transactionId = document.getElementById('transactionId').value.trim();
    
    if (!screenshotFile) {
        alert('Please upload payment screenshot');
        return;
    }
    
    try {
        const submitBtn = document.querySelector('#paymentProofForm button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Uploading...';
        
        // Upload screenshot to Firebase Storage
        const storageRef = ref(storage, `payment-proofs/${Date.now()}_${screenshotFile.name}`);
        const uploadTask = uploadBytesResumable(storageRef, screenshotFile);
        
        uploadTask.on('state_changed',
            (snapshot) => {
                const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                submitBtn.textContent = `Uploading... ${Math.round(progress)}%`;
            },
            (error) => {
                console.error('Upload error:', error);
                alert('Error uploading screenshot');
                submitBtn.disabled = false;
                submitBtn.textContent = 'Submit Purchase Request';
            },
            async () => {
                // Get download URL
                const screenshotUrl = await getDownloadURL(uploadTask.snapshot.ref);
                
                // Create purchase request in Firestore
                await addDoc(collection(db, 'purchase-requests'), {
                    userId: currentUser.uid,
                    batchId: selectedBatch.id,
                    batchName: selectedBatch.name,
                    amount: selectedBatch.price,
                    buyerName: selectedBatch.buyerInfo.name,
                    buyerEmail: selectedBatch.buyerInfo.email,
                    buyerPhone: selectedBatch.buyerInfo.phone,
                    paymentScreenshot: screenshotUrl,
                    transactionId: transactionId || '',
                    status: 'pending',
                    requestedAt: serverTimestamp()
                });
                
                submitBtn.disabled = false;
                submitBtn.textContent = 'Submit Purchase Request';
                
                // Show success
                document.getElementById('step2').classList.add('hidden');
                document.getElementById('step3').classList.remove('hidden');
                
                // Reset form
                document.getElementById('purchaseForm').reset();
                document.getElementById('paymentProofForm').reset();
            }
        );
        
    } catch (error) {
        console.error('Error submitting purchase:', error);
        alert('Error submitting purchase request');
    }
});

// ========================================
// Close Success Modal
// ========================================

document.getElementById('closeSuccessModal').addEventListener('click', () => {
    document.getElementById('purchaseModal').classList.remove('active');
    loadBatches(); // Reload to show pending status
});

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


