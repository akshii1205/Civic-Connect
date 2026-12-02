const API = 'php/api';

/* Parses a fetch response as JSON, but gives a clear diagnostic message
   instead of a raw "Unexpected token '<'" crash when the server returns
   an HTML error page (missing file, PHP fatal error, unrun migration). */
async function safeJson(res) {
    const text = await res.text();
    try {
        return JSON.parse(text);
    } catch (err) {
        console.error('Non-JSON response from server:', text.slice(0, 300));
        throw new Error('The server returned an unexpected response. Make sure the database migration has been run and all backend files are in place.');
    }
}

/* ---------- Star rating ---------- */
const stars = Array.from(document.querySelectorAll('#starRow i'));
let currentRating = 0;

function paintStars(val) {
    stars.forEach(s => {
        const active = Number(s.dataset.val) <= val;
        s.style.color = active ? 'var(--teal-700)' : 'var(--border)';
    });
}
stars.forEach(s => {
    s.addEventListener('mouseenter', () => paintStars(Number(s.dataset.val)));
    s.addEventListener('click', () => {
        currentRating = Number(s.dataset.val);
        document.getElementById('ratingValue').value = currentRating;
        paintStars(currentRating);
    });
});
document.getElementById('starRow').addEventListener('mouseleave', () => paintStars(currentRating));
paintStars(0);

/* ---------- Poll Feedback ---------- */
document.getElementById('pollForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msgEl = document.getElementById('pollMsg');
    const topic = document.getElementById('pollTopic').value;
    if (!topic) return;

    try {
        const res = await fetch(`${API}/submit_poll.php`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ topic })
        });
        const data = await safeJson(res);
        if (!res.ok) throw new Error(data.error);
        msgEl.innerHTML = `<p class="success-msg"><i class="ti ti-circle-check"></i><span>${data.message}</span></p>`;
        document.getElementById('pollForm').reset();
    } catch (err) {
        msgEl.innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i><span>${err.message || 'Something went wrong.'}</span></p>`;
    }
});

/* ---------- Customer Feedback ---------- */
document.getElementById('feedbackForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msgEl = document.getElementById('feedbackMsg');
    if (!currentRating) {
        msgEl.innerHTML = '<p class="error-msg"><i class="ti ti-alert-circle"></i><span>Please select a star rating.</span></p>';
        return;
    }

    try {
        const res = await fetch(`${API}/submit_general_feedback.php`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rating: currentRating, comment: document.getElementById('feedbackComment').value })
        });
        const data = await safeJson(res);
        if (!res.ok) throw new Error(data.error);
        msgEl.innerHTML = `<p class="success-msg"><i class="ti ti-circle-check"></i><span>${data.message}</span></p>`;
        document.getElementById('feedbackForm').reset();
        currentRating = 0;
        paintStars(0);
    } catch (err) {
        msgEl.innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i><span>${err.message || 'Something went wrong.'}</span></p>`;
    }
});
