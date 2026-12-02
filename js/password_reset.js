// Drives both forgot_password.html and reset_password.html
const API = 'php/api';

function setBtn(btn, loading, label) {
    btn.disabled = loading;
    btn.classList.toggle('is-loading', loading);
    btn.innerHTML = loading
        ? `<span class="spinner"></span><span class="btn-label">${label}</span>`
        : `<span class="btn-label">${label}</span>`;
}

function showMsg(el, kind, text) {
    const icon = kind === 'error' ? 'ti-alert-circle' : 'ti-circle-check';
    el.innerHTML = `<p class="${kind}-msg"><i class="ti ${icon}"></i><span></span></p>`;
    el.querySelector('span').textContent = text;   // textContent: server text is never parsed as HTML
}

async function postJson(endpoint, body) {
    const res = await fetch(`${API}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    return { ok: res.ok, data: await res.json() };
}

// forgot_password.html: step 1 verifies email + mobile, step 2 sets the new password
const forgotForm = document.getElementById('forgotForm');
if (forgotForm) {
    const btn = document.getElementById('forgotSubmitBtn');
    const msg = document.getElementById('forgotMsg');
    const pwForm = document.getElementById('newPasswordForm');
    const pwBtn = document.getElementById('fpSubmitBtn');
    const pwMsg = document.getElementById('fpMsg');
    let resetToken = '';   // kept in memory only

    forgotForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        setBtn(btn, true, 'Verifying…');
        try {
            const { ok, data } = await postJson('forgot_password.php', {
                email: document.getElementById('forgotEmail').value,
                phone: document.getElementById('forgotPhone').value
            });
            if (!ok) {
                showMsg(msg, 'error', data.error);
                setBtn(btn, false, 'Verify details');
                return;
            }
            resetToken = data.token;
            forgotForm.style.display = 'none';
            document.getElementById('forgotIntro').textContent = data.message;
            pwForm.style.display = 'block';
            document.getElementById('fpNewPassword').focus();
        } catch (err) {
            showMsg(msg, 'error', "Couldn't reach the server. Please try again.");
            setBtn(btn, false, 'Verify details');
        }
    });

    pwForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const password = document.getElementById('fpNewPassword').value;
        if (password !== document.getElementById('fpConfirmPassword').value) {
            showMsg(pwMsg, 'error', 'The two passwords do not match.');
            return;
        }
        setBtn(pwBtn, true, 'Updating…');
        try {
            const { ok, data } = await postJson('reset_password.php', { token: resetToken, password });
            if (!ok) {
                showMsg(pwMsg, 'error', data.error);
                setBtn(pwBtn, false, 'Update password');
                return;
            }
            showMsg(pwMsg, 'success', data.message + ' Redirecting to sign in…');
            pwForm.reset();
            setTimeout(() => { window.location.href = 'index.html?login=citizen'; }, 1800);
        } catch (err) {
            showMsg(pwMsg, 'error', "Couldn't reach the server. Please try again.");
            setBtn(pwBtn, false, 'Update password');
        }
    });
}

const resetForm = document.getElementById('resetForm');
if (resetForm) {
    const btn = document.getElementById('resetSubmitBtn');
    const msg = document.getElementById('resetMsg');
    const token = new URLSearchParams(location.search).get('token') || '';
    if (!token) {
        showMsg(msg, 'error', 'This reset link is incomplete. Please request a new one.');
        btn.disabled = true;
    }
    resetForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const password = document.getElementById('newPassword').value;
        if (password !== document.getElementById('confirmPassword').value) {
            showMsg(msg, 'error', 'The two passwords do not match.');
            return;
        }
        setBtn(btn, true, 'Updating…');
        try {
            const { ok, data } = await postJson('reset_password.php', { token, password });
            if (!ok) {
                showMsg(msg, 'error', data.error);
                setBtn(btn, false, 'Update password');
                return;
            }
            showMsg(msg, 'success', data.message + ' Redirecting to sign in…');
            resetForm.reset();
            setTimeout(() => { window.location.href = 'index.html?login=citizen'; }, 1800);
        } catch (err) {
            showMsg(msg, 'error', "Couldn't reach the server. Please try again.");
            setBtn(btn, false, 'Update password');
        }
    });
}
