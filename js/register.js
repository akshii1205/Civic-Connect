const API = 'php/api';

const registerForm = document.getElementById('registerForm');
const submitBtn = document.getElementById('registerSubmitBtn');

function setLoading(isLoading, label) {
    submitBtn.disabled = isLoading;
    submitBtn.classList.toggle('is-loading', isLoading);
    submitBtn.innerHTML = isLoading
        ? `<span class="spinner"></span><span class="btn-label">${label}</span>`
        : `<span class="btn-label">${label}</span>`;
}

registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('regName').value;
    const email = document.getElementById('regEmail').value;
    const phone = document.getElementById('regPhone').value;
    const password = document.getElementById('regPassword').value;

    setLoading(true, 'Creating account…');

    let res, data;
    try {
        res = await fetch(`${API}/register.php`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, phone, password })
        });
        data = await res.json();
    } catch (err) {
        setLoading(false, 'Create account');
        document.getElementById('registerMsg').innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i><span>Couldn't reach the server. Please try again.</span></p>`;
        return;
    }

    const msgEl = document.getElementById('registerMsg');
    if (!res.ok) {
        setLoading(false, 'Create account');
        msgEl.innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i><span>${data.error}</span></p>`;
    } else {
        setLoading(true, 'Redirecting…');
        msgEl.innerHTML = `<p class="success-msg"><i class="ti ti-circle-check"></i> Registered! Redirecting you to sign in...</p>`;
        registerForm.reset();
        setTimeout(() => { window.location.href = 'login.html'; }, 1200);
    }
});
