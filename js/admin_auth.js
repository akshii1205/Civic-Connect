const API = 'php/api';

['js/site_footer.js', 'js/auth_ui.js'].forEach(src => {
    if (document.querySelector(`script[src*="${src}"]`)) return;
    const script = document.createElement('script');
    script.src = src;
    document.body.appendChild(script);
});

document.getElementById('adminLoginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const message = document.getElementById('adminLoginMsg');
    const button = event.currentTarget.querySelector('button');
    button.disabled = true;
    message.innerHTML = '<p class="info-msg">Verifying municipal access...</p>';

    const response = await fetch(`${API}/admin_login.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            email: document.getElementById('adminLoginEmail').value,
            password: document.getElementById('adminLoginPassword').value
        })
    });
    const data = await response.json();
    button.disabled = false;
    if (!response.ok) {
        message.innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i><span>${data.error || 'Municipal access could not be verified.'}</span></p>`;
        return;
    }
    window.location.href = 'admin_dashboard.html';
});
