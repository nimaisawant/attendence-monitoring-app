const video = document.getElementById('webcam');
const canvas = document.getElementById('canvas');
const scanBtn = document.getElementById('scan-btn');
const statusBox = document.getElementById('status-box');
const statusIcon = document.getElementById('status-icon');
const statusText = document.getElementById('status-text');
const videoWrapper = document.querySelector('.video-wrapper');

// Access Webcam
async function setupCamera() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: 640, height: 480, facingMode: 'user' }
        });
        video.srcObject = stream;
        
        return new Promise((resolve) => {
            video.onloadedmetadata = () => {
                resolve(video);
            };
        });
    } catch (err) {
        console.error("Camera access failed:", err);
        setStatus("error", "Camera Access Denied", "❌");
    }
}

function setStatus(type, text, icon) {
    statusBox.className = `status-box ${type}`;
    statusText.innerText = text;
    statusIcon.innerText = icon;
}

// Convert video frame to Blob
function captureFrame() {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    
    // We reverse the canvas horizontally if we want to send it mirrored, 
    // or keep it normal. DeepFace handles either, but natural picture is better.
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
}

// Perform scan via python API
async function scanFace() {
    // Start UI Animation
    videoWrapper.classList.add('scanning');
    setStatus("idle", "Scanning face...", "🔄");
    scanBtn.disabled = true;
    
    try {
        const blob = await captureFrame();
        const formData = new FormData();
        formData.append("file", blob, "scan.jpg");
        
        const response = await fetch('/api/attendance/scan', {
            method: 'POST',
            body: formData
        });
        
        const data = await response.json();
        
        if (response.ok && data.status === "success") {
            setStatus("success", `${data.student.name} - Marked`, "✅");
        } else {
            setStatus("error", data.message || "Face not recognized. Try again.", "❌");
        }
    } catch (err) {
        console.error(err);
        setStatus("error", "Network connection failed.", "🔌");
    } finally {
        videoWrapper.classList.remove('scanning');
        scanBtn.disabled = false;
        
        // Reset status after a few seconds if it was an error or success
        setTimeout(() => {
            if (!videoWrapper.classList.contains('scanning')) {
                setStatus("idle", "Ready for next scan...", "⏳");
            }
        }, 4000);
    }
}

// Init
setupCamera().then(() => {
    scanBtn.addEventListener('click', scanFace);
});
