(function () {
    const card = document.querySelector('.auth-card, .admin-login-card');
    if (!card) return;

    const form = card.querySelector('form');
    const isOfficer = form?.id === 'officerLoginForm';
    const isAdmin = form?.id === 'adminLoginForm';
    const isRegister = form?.id === 'registerForm';

    if (!card.querySelector('.auth-modal-head')) {
        const head = document.createElement('div');
        head.className = 'auth-modal-head';
        const title = isRegister ? 'Citizen Registration' : isOfficer ? 'Officer Login' : isAdmin ? 'Municipal Admin Login' : 'Citizen Login';
        const subtitle = isRegister ? 'Create your secure citizen account' : isOfficer ? 'Secure officer authentication portal' : isAdmin ? 'Restricted municipal access' : 'Secure authentication portal';
        head.innerHTML = `<span class="auth-modal-icon"><i class="ti ${isOfficer ? 'ti-tool' : isAdmin ? 'ti-shield-lock' : isRegister ? 'ti-user-plus' : 'ti-user-plus'}"></i></span><div><h1>${title}</h1><p>${subtitle}</p></div>`;
        card.prepend(head);

        const tabs = document.createElement('div');
        tabs.className = 'auth-modal-tabs';
        tabs.innerHTML = `<a href="officer_login.html" class="${isOfficer ? 'active' : ''}"><i class="ti ti-tool"></i> Officer Login</a><a href="login.html" class="${!isOfficer && !isAdmin ? 'active' : ''}"><i class="ti ti-user-plus"></i> Citizen Login</a><a href="admin_login.html" class="${isAdmin ? 'active' : ''}"><i class="ti ti-shield-lock"></i> Admin Login</a>`;
        card.insertBefore(tabs, form);
    }

    if (form && !form.querySelector('.captcha-row')) {
        const code = String(Math.floor(1000 + Math.random() * 9000));
        const row = document.createElement('div');
        row.className = 'captcha-row';
        row.innerHTML = `<input class="captcha-input" type="text" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="Enter Captcha" aria-label="Captcha" required><span class="captcha-code">${code}</span><button type="button" class="captcha-refresh" aria-label="Refresh captcha"><i class="ti ti-refresh"></i></button>`;
        const submit = form.querySelector('button[type="submit"]');
        form.insertBefore(row, submit);
        const codeEl = row.querySelector('.captcha-code');
        row.querySelector('.captcha-refresh').addEventListener('click', () => { codeEl.textContent = String(Math.floor(1000 + Math.random() * 9000)); row.querySelector('.captcha-input').value = ''; });
        form.addEventListener('submit', event => {
            if (row.querySelector('.captcha-input').value.trim() !== codeEl.textContent.trim()) {
                event.preventDefault();
                event.stopImmediatePropagation();
                row.classList.add('captcha-invalid');
                setTimeout(() => row.classList.remove('captcha-invalid'), 700);
            }
        }, true);
    }
})();
