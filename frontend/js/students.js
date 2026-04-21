document.addEventListener('DOMContentLoaded', async () => {
    const grid = document.getElementById('students-grid');
    
    try {
        const response = await fetch('/api/students');
        const students = await response.json();
        
        grid.innerHTML = '';
        
        if (students.length === 0) {
            grid.innerHTML = '<p style="color: var(--text-muted); grid-column: 1/-1; text-align: center;">No students registered yet.</p>';
            return;
        }
        
        // Render each student card
        students.forEach(s => {
            const card = document.createElement('div');
            card.className = 'student-card';
            
            // Assuming the first image is always 1.jpg
            // Uses fallback API to generate initials image if actual image is missing
            const imgSrc = `/faces/${s.id}/1.jpg`;
            
            card.innerHTML = `
                <img src="${imgSrc}" class="student-img" alt="${s.name}" onerror="this.src='https://ui-avatars.com/api/?name=${encodeURIComponent(s.name)}&background=2d3748&color=00ff88&size=200'">
                <div class="student-name">${s.name}</div>
                <div class="student-id">System ID: #${s.id}</div>
            `;
            
            grid.appendChild(card);
        });
        
    } catch (err) {
        console.error('Failed to fetch students', err);
        grid.innerHTML = '<p style="color: var(--error); grid-column: 1/-1; text-align: center;">Failed to load students. Please ensure the backend is running.</p>';
    }
});
