const API = 'php/api';

// If we were sent here because an unauthenticated visitor tried to reach
// a protected page, show a small note and remember where to send them
// back to after a successful login.
const params = new URLSearchParams(window.location.search);
const redirectTarget = params.get('redirect');
if (redirectTarget) {
    document.getElementById('redirectNote').innerHTML =
        '<p class="redirect-note"><i class="ti ti-info-circle"></i> Please log in to continue.</p>';
}

const loginForm = document.getElementById('loginForm');
const submitBtn = document.getElementById('loginSubmitBtn');

function setLoading(isLoading, label) {
    submitBtn.disabled = isLoading;
    submitBtn.classList.toggle('is-loading', isLoading);
    submitBtn.innerHTML = isLoading
        ? `<span class="spinner"></span><span class="btn-label">${label}</span>`
        : `<span class="btn-label">${label}</span>`;
}

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;

    setLoading(true, 'Signing in…');

    let res, data;
    try {
        res = await fetch(`${API}/login.php`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        data = await res.json();
    } catch (err) {
        setLoading(false, 'Sign in');
        document.getElementById('loginMsg').innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i><span>Couldn't reach the server. Please try again.</span></p>`;
        return;
    }

    if (!res.ok) {
        setLoading(false, 'Sign in');
        document.getElementById('loginMsg').innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i><span>${data.error}</span></p>`;
        return;
    }

    if (data.user.role === 'citizen') {
        setLoading(true, 'Redirecting…');
        window.location.href = redirectTarget || 'report.html';
    } else if (data.user.role === 'officer') {
        setLoading(false, 'Sign in');
        document.getElementById('loginMsg').innerHTML = '<p class="error-msg"><i class="ti ti-alert-circle"></i><span>Officers sign in through the <a href="officer_login.html">officer portal</a>, not here.</span></p>';
    } else if (data.user.role === 'admin') {
        setLoading(true, 'Redirecting…');
        window.location.href = 'admin_dashboard.html';
    }
});
