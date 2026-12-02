const API = 'php/api';

['js/site_footer.js', 'js/auth_ui.js'].forEach(src => {
    if (document.querySelector(`script[src*="${src}"]`)) return;
    const script = document.createElement('script');
    script.src = src;
    document.body.appendChild(script);
});

document.getElementById('officerLoginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const message = document.getElementById('officerLoginMsg');
    const button = document.getElementById('officerLoginBtn');
    button.disabled = true;
    message.innerHTML = '<p class="info-msg">Verifying officer access...</p>';

    let response, data;
    try {
        response = await fetch(`${API}/officer_login.php`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: document.getElementById('officerLoginEmail').value,
                password: document.getElementById('officerLoginPassword').value
            })
        });
        data = await response.json();
    } catch (err) {
        button.disabled = false;
        message.innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i><span>Couldn't reach the server. Please try again.</span></p>`;
        return;
    }

    button.disabled = false;
    if (!response.ok) {
        message.innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i><span>${data.error || 'Officer access could not be verified.'}</span></p>`;
        return;
    }
    window.location.href = 'officer_dashboard.html';
});
