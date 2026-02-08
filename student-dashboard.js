// ========================================
// STUDENT DASHBOARD LOGIC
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

// ========================================
// Global Variables
// ========================================
let currentUser = null;
let userPurchases = [];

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
        alert('Your account has been blocked. Please contact support.');
        await signOut(auth);
        window.location.href = 'login.html';
        return;
    }
    
    // Check if admin (redirect to admin dashboard)
    if (userData.role === 'admin') {
        window.location.href = 'admin-dashboard.html';
        return;
    }
    
    // Update user info in sidebar
    document.getElementById('userName').textContent = userData.name;
    document.getElementById('userAvatar').textContent = userData.name.charAt(0).toUpperCase();
    
    // Load user purchases
    await loadUserPurchases();
    
    // Load initial data
    loadOverviewData();
});

// ========================================
// Load User Purchases
// ========================================

async function loadUserPurchases() {
    try {
        const purchasesQuery = query(
            collection(db, 'purchases'),
            where('userId', '==', currentUser.uid)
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
            
            // Update header
            switch(section) {
                case 'overview':
                    document.getElementById('sectionTitle').textContent = 'Student Dashboard';
                    document.getElementById('sectionSubtitle').textContent = 'Welcome to your learning hub';
                    loadOverviewData();
                    break;
                case 'pdfs':
                    document.getElementById('sectionTitle').textContent = 'PDF Resources';
                    document.getElementById('sectionSubtitle').textContent = 'Access your study materials';
                    loadPDFs();
                    break;
                case 'videos':
                    document.getElementById('sectionTitle').textContent = 'Video Lessons';
                    document.getElementById('sectionSubtitle').textContent = 'Watch educational content';
                    loadVideos();
                    break;
                case 'batches':
                    document.getElementById('sectionTitle').textContent = 'My Batches';
                    document.getElementById('sectionSubtitle').textContent = 'Your purchased learning batches';
                    loadBatches();
                    break;
            }
        }
    });
});

// ========================================
// Load Overview Data
// ========================================

async function loadOverviewData() {
    try {
        // Count PDFs accessible to student
        const pdfsQuery = query(collection(db, 'pdfs'));
        const pdfsSnapshot = await getDocs(pdfsQuery);
        
        let accessiblePdfs = 0;
        pdfsSnapshot.forEach(doc => {
            const data = doc.data();
            if (!data.batchId || userPurchases.some(p => p.batchId === data.batchId)) {
                accessiblePdfs++;
            }
        });
        
        // Count Videos accessible to student
        const videosQuery = query(collection(db, 'videos'));
        const videosSnapshot = await getDocs(videosQuery);
        
        let accessibleVideos = 0;
        videosSnapshot.forEach(doc => {
            const data = doc.data();
            if (!data.batchId || userPurchases.some(p => p.batchId === data.batchId)) {
                accessibleVideos++;
            }
        });
        
        // Update stats
        document.getElementById('totalPdfs').textContent = accessiblePdfs;
        document.getElementById('totalVideos').textContent = accessibleVideos;
        document.getElementById('totalBatches').textContent = userPurchases.length;
        
    } catch (error) {
        console.error('Error loading overview:', error);
    }
}

// ========================================
// Load PDFs
// ========================================

async function loadPDFs() {
    const container = document.getElementById('pdfsList');
    container.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    
    try {
        const pdfsQuery = query(collection(db, 'pdfs'));
        const snapshot = await getDocs(pdfsQuery);
        
        const pdfs = [];
        snapshot.forEach(doc => {
            const data = doc.data();
            // Only show PDFs that are:
            // 1. Not assigned to any batch (general content), OR
            // 2. Assigned to a batch the user has purchased
            if (!data.batchId || userPurchases.some(p => p.batchId === data.batchId)) {
                pdfs.push({ id: doc.id, ...data });
            }
        });
        
        if (pdfs.length === 0) {
            container.innerHTML = '<p style="text-align: center; color: var(--text-gray); padding: 2rem;">No PDFs available yet.</p>';
            return;
        }
        
        container.innerHTML = pdfs.map(pdf => `
            <div class="content-item">
                <h4>📄 ${pdf.title}</h4>
                <p>${pdf.fileName || 'PDF Document'}</p>
                <div class="content-actions">
                    <a href="${pdf.fileUrl}" target="_blank" class="btn btn-primary">View PDF</a>
                    <a href="${pdf.fileUrl}" download class="btn btn-outline">Download</a>
                </div>
            </div>
        `).join('');
        
    } catch (error) {
        console.error('Error loading PDFs:', error);
        container.innerHTML = '<p style="text-align: center; color: var(--error);">Error loading PDFs</p>';
    }
}

// ========================================
// Load Videos
// ========================================

async function loadVideos() {
    const container = document.getElementById('videosList');
    container.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    
    try {
        const videosQuery = query(collection(db, 'videos'));
        const snapshot = await getDocs(videosQuery);
        
        const videos = [];
        snapshot.forEach(doc => {
            const data = doc.data();
            if (!data.batchId || userPurchases.some(p => p.batchId === data.batchId)) {
                videos.push({ id: doc.id, ...data });
            }
        });
        
        if (videos.length === 0) {
            container.innerHTML = '<p style="text-align: center; color: var(--text-gray); padding: 2rem;">No videos available yet.</p>';
            return;
        }
        
        container.innerHTML = videos.map(video => `
            <div class="content-item">
                <h4>▶️ ${video.title}</h4>
                <p>YouTube Video Lesson</p>
                <div class="content-actions">
                    <button class="btn btn-primary" onclick="openVideoModal('${video.videoId}', '${video.title}')">
                        Watch Video
                    </button>
                </div>
            </div>
        `).join('');
        
    } catch (error) {
        console.error('Error loading videos:', error);
        container.innerHTML = '<p style="text-align: center; color: var(--error);">Error loading videos</p>';
    }
}

// ========================================
// Load Batches
// ========================================

async function loadBatches() {
    const container = document.getElementById('batchesList');
    container.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    
    try {
        if (userPurchases.length === 0) {
            container.innerHTML = '<p style="text-align: center; color: var(--text-gray); padding: 2rem;">You haven\'t purchased any batches yet.</p>';
            return;
        }
        
        const batches = [];
        
        for (const purchase of userPurchases) {
            const batchDoc = await getDoc(doc(db, 'batches', purchase.batchId));
            if (batchDoc.exists()) {
                // Count resources in this batch
                const pdfsQuery = query(
                    collection(db, 'pdfs'),
                    where('batchId', '==', purchase.batchId)
                );
                const pdfsSnapshot = await getDocs(pdfsQuery);
                
                const videosQuery = query(
                    collection(db, 'videos'),
                    where('batchId', '==', purchase.batchId)
                );
                const videosSnapshot = await getDocs(videosQuery);
                
                batches.push({
                    id: batchDoc.id,
                    ...batchDoc.data(),
                    pdfCount: pdfsSnapshot.size,
                    videoCount: videosSnapshot.size
                });
            }
        }
        
        container.innerHTML = batches.map(batch => `
            <div class="batch-card">
                <div class="batch-header">
                    <h3>${batch.name}</h3>
                    <span class="status-badge status-active">Active</span>
                </div>
                <p class="batch-description">${batch.description}</p>
                <div class="batch-meta">
                    <span>📄 ${batch.pdfCount} PDFs</span>
                    <span>▶️ ${batch.videoCount} Videos</span>
                </div>
            </div>
        `).join('');
        
    } catch (error) {
        console.error('Error loading batches:', error);
        container.innerHTML = '<p style="text-align: center; color: var(--error);">Error loading batches</p>';
    }
}

// ========================================
// Video Modal
// ========================================

window.openVideoModal = function(videoId, title) {
    const modal = document.getElementById('videoModal');
    const titleElement = document.getElementById('modalVideoTitle');
    const playerContainer = document.getElementById('videoPlayerContainer');
    
    titleElement.textContent = title;
    playerContainer.innerHTML = `
        <iframe 
            width="100%" 
            height="400" 
            src="https://www.youtube.com/embed/${videoId}" 
            frameborder="0" 
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
            allowfullscreen
            style="border-radius: var(--radius-md);">
        </iframe>
    `;
    
    modal.classList.add('active');
};

document.getElementById('closeVideoModal').addEventListener('click', () => {
    const modal = document.getElementById('videoModal');
    modal.classList.remove('active');
    document.getElementById('videoPlayerContainer').innerHTML = '';
});

// Close modal on outside click
document.getElementById('videoModal').addEventListener('click', (e) => {
    if (e.target.id === 'videoModal') {
        document.getElementById('videoModal').classList.remove('active');
        document.getElementById('videoPlayerContainer').innerHTML = '';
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
