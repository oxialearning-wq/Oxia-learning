// ========================================
// ADMIN DASHBOARD LOGIC
// ========================================

import { auth, db, storage } from './firebase-config.js';
import { signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { 
    collection, 
    addDoc, 
    getDocs, 
    doc, 
    getDoc,
    updateDoc,
    deleteDoc,
    setDoc,
    query,
    where,
    serverTimestamp 
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';
import { 
    ref, 
    uploadBytesResumable, 
    getDownloadURL 
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js';

// ========================================
// Global Variables
// ========================================
let currentUser = null;

// ========================================
// Auth State Management
// ========================================

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = 'login.html';
        return;
    }
    
    currentUser = user;
    
    // Get user data
    const userDoc = await getDoc(doc(db, 'users', user.uid));
    
    if (!userDoc.exists()) {
        await signOut(auth);
        window.location.href = 'login.html';
        return;
    }
    
    const userData = userDoc.data();
    
    // Check if blocked
    if (userData.blocked) {
        alert('Your account has been blocked.');
        await signOut(auth);
        window.location.href = 'login.html';
        return;
    }
    
    // Check if student (redirect to student dashboard)
    if (userData.role !== 'admin') {
        window.location.href = 'student-dashboard.html';
        return;
    }
    
    // Update user info in sidebar
    document.getElementById('userName').textContent = userData.name;
    document.getElementById('userAvatar').textContent = userData.name.charAt(0).toUpperCase();
    
    // Load initial data
    loadAnalytics();
    loadBatchesForDropdown();
});

// ========================================
// Navigation
// ========================================

document.querySelectorAll('.sidebar-nav a').forEach(link => {
    link.addEventListener('click', (e) => {
        const section = link.getAttribute('data-section');
        
        if (section) {
            e.preventDefault();
            
            // Update active link
            document.querySelectorAll('.sidebar-nav a').forEach(l => l.classList.remove('active'));
            link.classList.add('active');
            
            // Hide all sections
            document.querySelectorAll('.dashboard-section').forEach(s => s.classList.add('hidden'));
            
            // Show selected section
            const sectionElement = document.getElementById(section + 'Section');
            if (sectionElement) {
                sectionElement.classList.remove('hidden');
            }
            
            // Update header and load data
            switch(section) {
                case 'analytics':
                    document.getElementById('sectionTitle').textContent = 'Analytics Dashboard';
                    document.getElementById('sectionSubtitle').textContent = 'Platform overview and statistics';
                    loadAnalytics();
                    break;
                case 'purchase-requests':
                    document.getElementById('sectionTitle').textContent = 'Purchase Requests';
                    document.getElementById('sectionSubtitle').textContent = 'Approve or reject student purchase requests';
                    loadPurchaseRequests();
                    break;
                case 'payment-settings':
                    document.getElementById('sectionTitle').textContent = 'Payment QR Settings';
                    document.getElementById('sectionSubtitle').textContent = 'Manage payment QR code';
                    loadPaymentSettings();
                    break;
                case 'content':
                    document.getElementById('sectionTitle').textContent = 'Content Management';
                    document.getElementById('sectionSubtitle').textContent = 'Upload and manage educational resources';
                    loadContentManagement();
                    break;
                case 'users':
                    document.getElementById('sectionTitle').textContent = 'User Management';
                    document.getElementById('sectionSubtitle').textContent = 'Manage platform users';
                    loadUsers();
                    break;
                case 'batches':
                    document.getElementById('sectionTitle').textContent = 'Batch Management';
                    document.getElementById('sectionSubtitle').textContent = 'Create and manage learning batches';
                    loadBatches();
                    break;
            }
        }
    });
});

// ========================================
// Analytics
// ========================================

async function loadAnalytics() {
    try {
        // Get all users
        const usersSnapshot = await getDocs(collection(db, 'users'));
        document.getElementById('totalUsers').textContent = usersSnapshot.size;
        
        // Get all batches
        const batchesSnapshot = await getDocs(collection(db, 'batches'));
        document.getElementById('totalBatches').textContent = batchesSnapshot.size;
        
        // Get all purchases and calculate revenue
        const purchasesSnapshot = await getDocs(collection(db, 'purchases'));
        let totalRevenue = 0;
        purchasesSnapshot.forEach(doc => {
            const data = doc.data();
            totalRevenue += data.amount || 0;
        });
        document.getElementById('totalRevenue').textContent = `$${totalRevenue.toLocaleString()}`;
        
        // Get total resources (PDFs + Videos)
        const pdfsSnapshot = await getDocs(collection(db, 'pdfs'));
        const videosSnapshot = await getDocs(collection(db, 'videos'));
        document.getElementById('totalResources').textContent = pdfsSnapshot.size + videosSnapshot.size;
        
    } catch (error) {
        console.error('Error loading analytics:', error);
    }
}

// ========================================
// Content Management
// ========================================

// Toggle upload form
document.getElementById('toggleUploadForm').addEventListener('click', () => {
    const form = document.getElementById('uploadForm');
    form.classList.toggle('hidden');
});

// Switch between PDF and Video upload fields
document.getElementById('contentType').addEventListener('change', (e) => {
    const type = e.target.value;
    
    if (type === 'pdf') {
        document.getElementById('pdfUploadFields').classList.remove('hidden');
        document.getElementById('videoUploadFields').classList.add('hidden');
    } else {
        document.getElementById('pdfUploadFields').classList.add('hidden');
        document.getElementById('videoUploadFields').classList.remove('hidden');
    }
});

// Load batches for dropdown
async function loadBatchesForDropdown() {
    try {
        const snapshot = await getDocs(collection(db, 'batches'));
        const batches = [];
        
        snapshot.forEach(doc => {
            batches.push({ id: doc.id, ...doc.data() });
        });
        
        const options = batches.map(batch => 
            `<option value="${batch.id}">${batch.name}</option>`
        ).join('');
        
        document.getElementById('pdfBatchId').innerHTML = '<option value="">General Content</option>' + options;
        document.getElementById('videoBatchId').innerHTML = '<option value="">General Content</option>' + options;
        
    } catch (error) {
        console.error('Error loading batches for dropdown:', error);
    }
}

// Handle content upload
document.getElementById('contentUploadForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const contentType = document.getElementById('contentType').value;
    
    if (contentType === 'pdf') {
        await uploadPDF();
    } else {
        await uploadVideo();
    }
});

async function uploadPDF() {
    const title = document.getElementById('pdfTitle').value.trim();
    const file = document.getElementById('pdfFile').files[0];
    const batchId = document.getElementById('pdfBatchId').value;
    
    if (!title || !file) {
        alert('Please fill in all fields');
        return;
    }
    
    try {
        const submitBtn = document.querySelector('#contentUploadForm button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Uploading...';
        
        // Upload file to Firebase Storage
        const storageRef = ref(storage, `pdfs/${Date.now()}_${file.name}`);
        const uploadTask = uploadBytesResumable(storageRef, file);
        
        uploadTask.on('state_changed',
            (snapshot) => {
                const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                submitBtn.textContent = `Uploading... ${Math.round(progress)}%`;
            },
            (error) => {
                console.error('Upload error:', error);
                alert('Error uploading file');
                submitBtn.disabled = false;
                submitBtn.textContent = 'Upload Content';
            },
            async () => {
                // Get download URL
                const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
                
                // Save to Firestore
                const pdfData = {
                    title: title,
                    fileName: file.name,
                    fileUrl: downloadURL,
                    uploadedBy: currentUser.uid,
                    uploadedAt: serverTimestamp()
                };
                
                if (batchId) {
                    pdfData.batchId = batchId;
                }
                
                await addDoc(collection(db, 'pdfs'), pdfData);
                
                alert('PDF uploaded successfully!');
                document.getElementById('contentUploadForm').reset();
                submitBtn.disabled = false;
                submitBtn.textContent = 'Upload Content';
                
                loadContentManagement();
            }
        );
        
    } catch (error) {
        console.error('Error uploading PDF:', error);
        alert('Error uploading PDF');
    }
}

async function uploadVideo() {
    const title = document.getElementById('videoTitle').value.trim();
    const videoId = document.getElementById('videoId').value.trim();
    const batchId = document.getElementById('videoBatchId').value;
    
    if (!title || !videoId) {
        alert('Please fill in all fields');
        return;
    }
    
    try {
        const submitBtn = document.querySelector('#contentUploadForm button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Adding...';
        
        const videoData = {
            title: title,
            videoId: videoId,
            uploadedBy: currentUser.uid,
            uploadedAt: serverTimestamp()
        };
        
        if (batchId) {
            videoData.batchId = batchId;
        }
        
        await addDoc(collection(db, 'videos'), videoData);
        
        alert('Video added successfully!');
        document.getElementById('contentUploadForm').reset();
        submitBtn.disabled = false;
        submitBtn.textContent = 'Upload Content';
        
        loadContentManagement();
        
    } catch (error) {
        console.error('Error adding video:', error);
        alert('Error adding video');
    }
}

async function loadContentManagement() {
    await loadAdminPDFs();
    await loadAdminVideos();
}

async function loadAdminPDFs() {
    const container = document.getElementById('adminPdfsList');
    container.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    
    try {
        const snapshot = await getDocs(collection(db, 'pdfs'));
        const pdfs = [];
        
        snapshot.forEach(doc => {
            pdfs.push({ id: doc.id, ...doc.data() });
        });
        
        if (pdfs.length === 0) {
            container.innerHTML = '<p style="text-align: center; color: var(--text-gray); padding: 2rem;">No PDFs uploaded yet.</p>';
            return;
        }
        
        container.innerHTML = pdfs.map(pdf => `
            <div class="content-item">
                <h4>📄 ${pdf.title}</h4>
                <p>${pdf.fileName || 'PDF Document'}</p>
                <p style="font-size: 0.75rem; color: var(--text-gray);">
                    ${pdf.batchId ? 'Batch Specific' : 'General Content'}
                </p>
                <div class="content-actions">
                    <a href="${pdf.fileUrl}" target="_blank" class="btn btn-outline">View</a>
                    <button class="btn btn-danger" onclick="deletePDF('${pdf.id}')">Delete</button>
                </div>
            </div>
        `).join('');
        
    } catch (error) {
        console.error('Error loading PDFs:', error);
        container.innerHTML = '<p style="text-align: center; color: var(--error);">Error loading PDFs</p>';
    }
}

async function loadAdminVideos() {
    const container = document.getElementById('adminVideosList');
    container.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    
    try {
        const snapshot = await getDocs(collection(db, 'videos'));
        const videos = [];
        
        snapshot.forEach(doc => {
            videos.push({ id: doc.id, ...doc.data() });
        });
        
        if (videos.length === 0) {
            container.innerHTML = '<p style="text-align: center; color: var(--text-gray); padding: 2rem;">No videos uploaded yet.</p>';
            return;
        }
        
        container.innerHTML = videos.map(video => `
            <div class="content-item">
                <h4>▶️ ${video.title}</h4>
                <p>YouTube Video: ${video.videoId}</p>
                <p style="font-size: 0.75rem; color: var(--text-gray);">
                    ${video.batchId ? 'Batch Specific' : 'General Content'}
                </p>
                <div class="content-actions">
                    <a href="https://youtube.com/watch?v=${video.videoId}" target="_blank" class="btn btn-outline">Watch</a>
                    <button class="btn btn-danger" onclick="deleteVideo('${video.id}')">Delete</button>
                </div>
            </div>
        `).join('');
        
    } catch (error) {
        console.error('Error loading videos:', error);
        container.innerHTML = '<p style="text-align: center; color: var(--error);">Error loading videos</p>';
    }
}

// Delete functions
window.deletePDF = async function(pdfId) {
    if (!confirm('Are you sure you want to delete this PDF?')) return;
    
    try {
        await deleteDoc(doc(db, 'pdfs', pdfId));
        alert('PDF deleted successfully');
        loadAdminPDFs();
    } catch (error) {
        console.error('Error deleting PDF:', error);
        alert('Error deleting PDF');
    }
};

window.deleteVideo = async function(videoId) {
    if (!confirm('Are you sure you want to delete this video?')) return;
    
    try {
        await deleteDoc(doc(db, 'videos', videoId));
        alert('Video deleted successfully');
        loadAdminVideos();
    } catch (error) {
        console.error('Error deleting video:', error);
        alert('Error deleting video');
    }
};

// ========================================
// User Management
// ========================================

async function loadUsers() {
    const tbody = document.getElementById('usersTableBody');
    tbody.innerHTML = '<tr><td colspan="5" style="text-align: center;"><div class="loading"><div class="spinner"></div></div></td></tr>';
    
    try {
        const snapshot = await getDocs(collection(db, 'users'));
        const users = [];
        
        snapshot.forEach(doc => {
            users.push({ id: doc.id, ...doc.data() });
        });
        
        if (users.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--text-gray);">No users found</td></tr>';
            return;
        }
        
        tbody.innerHTML = users.map(user => `
            <tr>
                <td>${user.name}</td>
                <td>${user.email}</td>
                <td><span class="status-badge ${user.role === 'admin' ? 'status-blocked' : 'status-active'}">${user.role}</span></td>
                <td><span class="status-badge ${user.blocked ? 'status-blocked' : 'status-active'}">${user.blocked ? 'Blocked' : 'Active'}</span></td>
                <td>
                    ${user.id !== currentUser.uid ? `
                        <button class="btn ${user.blocked ? 'btn-secondary' : 'btn-danger'}" 
                                onclick="toggleUserBlock('${user.id}', ${!user.blocked})">
                            ${user.blocked ? 'Unblock' : 'Block'}
                        </button>
                    ` : '<em>You</em>'}
                </td>
            </tr>
        `).join('');
        
    } catch (error) {
        console.error('Error loading users:', error);
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--error);">Error loading users</td></tr>';
    }
}

window.toggleUserBlock = async function(userId, block) {
    const action = block ? 'block' : 'unblock';
    
    if (!confirm(`Are you sure you want to ${action} this user?`)) return;
    
    try {
        await updateDoc(doc(db, 'users', userId), {
            blocked: block
        });
        
        alert(`User ${action}ed successfully`);
        loadUsers();
        
    } catch (error) {
        console.error(`Error ${action}ing user:`, error);
        alert(`Error ${action}ing user`);
    }
};

// ========================================
// Batch Management
// ========================================

document.getElementById('createBatchBtn').addEventListener('click', () => {
    document.getElementById('batchModal').classList.add('active');
});

document.getElementById('closeBatchModal').addEventListener('click', () => {
    document.getElementById('batchModal').classList.remove('active');
});

document.getElementById('batchModal').addEventListener('click', (e) => {
    if (e.target.id === 'batchModal') {
        document.getElementById('batchModal').classList.remove('active');
    }
});

document.getElementById('batchForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const name = document.getElementById('batchName').value.trim();
    const description = document.getElementById('batchDescription').value.trim();
    const price = parseFloat(document.getElementById('batchPrice').value);
    
    try {
        await addDoc(collection(db, 'batches'), {
            name: name,
            description: description,
            price: price,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        });
        
        alert('Batch created successfully!');
        document.getElementById('batchForm').reset();
        document.getElementById('batchModal').classList.remove('active');
        
        loadBatches();
        loadBatchesForDropdown();
        
    } catch (error) {
        console.error('Error creating batch:', error);
        alert('Error creating batch');
    }
});

async function loadBatches() {
    const container = document.getElementById('adminBatchesList');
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
            
            batches.push(batchData);
        }
        
        if (batches.length === 0) {
            container.innerHTML = '<p style="text-align: center; color: var(--text-gray); padding: 2rem;">No batches created yet.</p>';
            return;
        }
        
        container.innerHTML = batches.map(batch => `
            <div class="batch-card">
                <div class="batch-header">
                    <h3>${batch.name}</h3>
                    <span class="batch-price">$${batch.price}</span>
                </div>
                <p class="batch-description">${batch.description}</p>
                <div class="batch-meta">
                    <span>📄 ${batch.pdfCount} PDFs</span>
                    <span>▶️ ${batch.videoCount} Videos</span>
                </div>
                <button class="btn btn-danger btn-block" onclick="deleteBatch('${batch.id}')">
                    Delete Batch
                </button>
            </div>
        `).join('');
        
    } catch (error) {
        console.error('Error loading batches:', error);
        container.innerHTML = '<p style="text-align: center; color: var(--error);">Error loading batches</p>';
    }
}

window.deleteBatch = async function(batchId) {
    if (!confirm('Are you sure you want to delete this batch? This will not delete the content assigned to it.')) return;
    
    try {
        await deleteDoc(doc(db, 'batches', batchId));
        alert('Batch deleted successfully');
        loadBatches();
        loadBatchesForDropdown();
    } catch (error) {
        console.error('Error deleting batch:', error);
        alert('Error deleting batch');
    }
};

// ========================================
// Purchase Requests Management
// ========================================

async function loadPurchaseRequests() {
    const container = document.getElementById('purchaseRequestsList');
    container.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    
    try {
        const pendingQuery = query(
            collection(db, 'purchase-requests'),
            where('status', '==', 'pending')
        );
        
        const snapshot = await getDocs(pendingQuery);
        const requests = [];
        
        for (const docSnap of snapshot.docs) {
            const request = { id: docSnap.id, ...docSnap.data() };
            
            // Get user details
            const userDoc = await getDoc(doc(db, 'users', request.userId));
            if (userDoc.exists()) {
                request.userDetails = userDoc.data();
            }
            
            requests.push(request);
        }
        
        if (requests.length === 0) {
            container.innerHTML = '<p style="text-align: center; color: var(--text-gray); padding: 2rem;">No pending purchase requests.</p>';
            return;
        }
        
        container.innerHTML = requests.map(request => `
            <div class="content-item" style="margin-bottom: 1.5rem; border: 2px solid var(--border-color);">
                <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 1rem;">
                    <div>
                        <h4>💳 ${request.batchName}</h4>
                        <p style="color: var(--text-gray); font-size: 0.875rem; margin-top: 0.5rem;">
                            Requested by: ${request.buyerName} (${request.buyerEmail})
                        </p>
                    </div>
                    <span class="status-badge" style="background: #FEF3C7; color: #F59E0B;">Pending</span>
                </div>
                
                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; padding: 1rem; background: var(--light-bg); border-radius: var(--radius-md); margin-bottom: 1rem;">
                    <div>
                        <p style="font-size: 0.875rem; color: var(--text-gray);">Amount</p>
                        <p style="font-weight: 600; color: var(--success);">$${request.amount}</p>
                    </div>
                    <div>
                        <p style="font-size: 0.875rem; color: var(--text-gray);">Phone</p>
                        <p style="font-weight: 600;">${request.buyerPhone}</p>
                    </div>
                    <div>
                        <p style="font-size: 0.875rem; color: var(--text-gray);">Date</p>
                        <p style="font-weight: 600;">${formatDate(request.requestedAt)}</p>
                    </div>
                    ${request.transactionId ? `
                    <div style="grid-column: span 3;">
                        <p style="font-size: 0.875rem; color: var(--text-gray);">Transaction ID</p>
                        <p style="font-weight: 600;">${request.transactionId}</p>
                    </div>
                    ` : ''}
                </div>
                
                ${request.paymentScreenshot ? `
                <a href="${request.paymentScreenshot}" target="_blank" class="btn btn-outline" style="margin-bottom: 1rem;">View Payment Screenshot</a>
                ` : ''}
                
                <div style="display: flex; gap: 1rem;">
                    <button class="btn btn-primary" onclick="approvePurchase('${request.id}', '${request.userId}', '${request.batchId}', ${request.amount})">
                        ✓ Approve Purchase
                    </button>
                    <button class="btn btn-danger" onclick="rejectPurchase('${request.id}')">
                        ✗ Reject
                    </button>
                </div>
            </div>
        `).join('');
        
    } catch (error) {
        console.error('Error loading purchase requests:', error);
        container.innerHTML = '<p style="text-align: center; color: var(--error);">Error loading requests</p>';
    }
}

window.approvePurchase = async function(requestId, userId, batchId, amount) {
    if (!confirm('Are you sure you want to approve this purchase?')) return;
    
    try {
        // Create approved purchase
        await addDoc(collection(db, 'purchases'), {
            userId: userId,
            batchId: batchId,
            amount: amount,
            status: 'approved',
            purchasedAt: serverTimestamp(),
            approvedAt: serverTimestamp()
        });
        
        // Update request status
        await updateDoc(doc(db, 'purchase-requests', requestId), {
            status: 'approved',
            approvedAt: serverTimestamp()
        });
        
        alert('Purchase approved successfully!');
        loadPurchaseRequests();
        loadAnalytics(); // Refresh revenue
        
    } catch (error) {
        console.error('Error approving purchase:', error);
        alert('Error approving purchase');
    }
};

window.rejectPurchase = async function(requestId) {
    const reason = prompt('Enter rejection reason (optional):');
    
    if (reason === null) return; // User cancelled
    
    try {
        await updateDoc(doc(db, 'purchase-requests', requestId), {
            status: 'rejected',
            rejectionReason: reason || 'No reason provided',
            rejectedAt: serverTimestamp()
        });
        
        alert('Purchase request rejected');
        loadPurchaseRequests();
        
    } catch (error) {
        console.error('Error rejecting purchase:', error);
        alert('Error rejecting purchase');
    }
};

function formatDate(timestamp) {
    if (!timestamp) return 'N/A';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// ========================================
// Payment QR Settings
// ========================================

async function loadPaymentSettings() {
    try {
        const settingsDoc = await getDoc(doc(db, 'settings', 'payment'));
        
        if (settingsDoc.exists()) {
            const data = settingsDoc.data();
            if (data.qrCodeUrl) {
                document.getElementById('currentQRDisplay').innerHTML = `
                    <img src="${data.qrCodeUrl}" alt="Payment QR Code" style="max-width: 300px; width: 100%; border-radius: var(--radius-md);">
                `;
            }
        }
    } catch (error) {
        console.error('Error loading payment settings:', error);
    }
}

document.getElementById('paymentQRForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const file = document.getElementById('paymentQRFile').files[0];
    
    if (!file) {
        alert('Please select a QR code image');
        return;
    }
    
    try {
        const submitBtn = document.querySelector('#paymentQRForm button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Uploading...';
        
        // Upload to Firebase Storage
        const storageRef = ref(storage, `payment-qr/qr-code.png`);
        const uploadTask = uploadBytesResumable(storageRef, file);
        
        uploadTask.on('state_changed',
            (snapshot) => {
                const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                submitBtn.textContent = `Uploading... ${Math.round(progress)}%`;
            },
            (error) => {
                console.error('Upload error:', error);
                alert('Error uploading QR code');
                submitBtn.disabled = false;
                submitBtn.textContent = 'Upload QR Code';
            },
            async () => {
                const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
                
                // Save to Firestore
                await setDoc(doc(db, 'settings', 'payment'), {
                    qrCodeUrl: downloadURL,
                    updatedAt: serverTimestamp()
                });
                
                alert('Payment QR code updated successfully!');
                submitBtn.disabled = false;
                submitBtn.textContent = 'Upload QR Code';
                document.getElementById('paymentQRFile').value = '';
                
                loadPaymentSettings();
            }
        );
        
    } catch (error) {
        console.error('Error uploading QR code:', error);
        alert('Error uploading QR code');
    }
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
