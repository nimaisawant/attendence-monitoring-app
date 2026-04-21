const form = document.getElementById('register-form');
const regStatus = document.getElementById('reg-status');
const tableBody = document.getElementById('attendance-table-body');
const fileInput = document.getElementById('student-photos');
const gallery = document.getElementById('gallery');
const submitBtn = form.querySelector('button[type="submit"]');

// Display thumbnails when files are selected
fileInput.addEventListener('change', () => {
    gallery.innerHTML = '';
    const files = Array.from(fileInput.files);
    
    if (files.length > 0) {
        files.forEach(file => {
            const imgElement = document.createElement('img');
            imgElement.src = URL.createObjectURL(file);
            imgElement.style.width = '23%';
            imgElement.style.height = '60px'; // fixed height for consistency
            imgElement.style.objectFit = 'cover';
            imgElement.style.borderRadius = '6px';
            gallery.appendChild(imgElement);
        });
    }
});

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const files = fileInput.files;
    
    if(files.length < 3) {
        regStatus.innerHTML = '<span style="color: var(--error)">❌ Please select at least 3 photos.</span>';
        return;
    }
    
    if(files.length > 5) {
        regStatus.innerHTML = '<span style="color: var(--error)">❌ Please select a maximum of 5 photos.</span>';
        return;
    }
    
    const name = document.getElementById('student-name').value;
    
    regStatus.innerHTML = '<span style="color: var(--primary)">Uploading and generating face embedding... ⏳</span>';
    submitBtn.disabled = true;
    
    const formData = new FormData();
    formData.append('name', name);
    Array.from(files).forEach((file, index) => {
        formData.append('files', file);
    });
    
    try {
        const response = await fetch('/api/students', {
            method: 'POST',
            body: formData
        });
        
        const data = await response.json();
        
        if (response.ok) {
            regStatus.innerHTML = `<span style="color: var(--success)">✅ Registered ${data.name} successfully with ${data.photos_saved} photos!</span>`;
            form.reset();
            gallery.innerHTML = '';
            submitBtn.disabled = false;
        } else {
            regStatus.innerHTML = `<span style="color: var(--error)">❌ Failed: ${data.detail || data.message}</span>`;
            submitBtn.disabled = false;
        }
    } catch(err) {
        regStatus.innerHTML = `<span style="color: var(--error)">❌ Network error.</span>`;
        submitBtn.disabled = false;
    }
});

// Fetch Attendance Logs every 5 seconds
async function fetchLogs() {
    try {
        const response = await fetch('/api/attendance');
        const records = await response.json();
        
        tableBody.innerHTML = '';
        
        if(records.length === 0) {
            tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">No recent check-ins.</td></tr>';
            return;
        }

        records.forEach(r => {
            const tr = document.createElement('tr');
            
            // Format timestamp nicely
            const d = new Date(r.timestamp + "Z"); // SQLite CURRENT_TIMESTAMP is UTC
            const timeString = d.toLocaleString();

            tr.innerHTML = `
                <td style="color: var(--primary)">#${r.id}</td>
                <td style="font-weight: 600;">${r.name}</td>
                <td style="color: var(--text-muted)">${timeString}</td>
            `;
            tableBody.appendChild(tr);
        });
    } catch (err) {
        console.error("Failed to fetch logs", err);
    }
}

// Initial fetch and interval
fetchLogs();
setInterval(fetchLogs, 5000);
