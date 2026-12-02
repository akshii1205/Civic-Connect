const API = 'php/api';
let foundComplaint = null;
let currentSecurityCode = '';

// If arriving from "Not Fixed / Re-open" on the Complaint status page,
// pre-fill the ticket number so the citizen only has to enter their
// mobile number to continue.
(function prefillTicketFromQuery() {
    const params = new URLSearchParams(window.location.search);
    const ticket = params.get('ticket');
    if (ticket) {
        document.getElementById('ticketId').value = `#${String(ticket).padStart(5, '0')}`;
        document.getElementById('mobileNo').focus();
    }
})();

document.getElementById('logoutLink').addEventListener('click', async (e) => {
    e.preventDefault();
    await fetch(`${API}/logout.php`);
    window.location.href = 'index.html';
});

function goToStep(step) {
    document.querySelectorAll('.wizard-pane').forEach(p => p.classList.remove('active'));
    document.getElementById(`pane-${step}`).classList.add('active');
    [1, 2, 3, 4].forEach(n => {
        const pill = document.getElementById(`stepPill-${n}`);
        pill.classList.remove('active', 'done');
        if (n < step) pill.classList.add('done');
        else if (n === step) pill.classList.add('active');
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.goToStep = goToStep;

/* ---------- Step 1: Identify ---------- */
document.getElementById('findRecordBtn').addEventListener('click', async () => {
    const msgEl = document.getElementById('identifyMsg');
    const ticketId = document.getElementById('ticketId').value.trim();
    const mobile = document.getElementById('mobileNo').value.trim();

    if (!ticketId || !mobile) {
        msgEl.innerHTML = '<p class="error-msg"><i class="ti ti-alert-circle"></i><span>Both fields are required.</span></p>';
        return;
    }

    const btn = document.getElementById('findRecordBtn');
    btn.disabled = true;
    btn.classList.add('is-loading');
    btn.innerHTML = '<span class="spinner"></span><span class="btn-label">Searching…</span>';
    msgEl.innerHTML = '';

    let res, data;
    try {
        res = await fetch(`${API}/find_complaint_for_reopen.php`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ticket_id: ticketId, mobile })
        });
        data = await res.json();
    } catch (err) {
        btn.disabled = false;
        btn.classList.remove('is-loading');
        btn.innerHTML = '<span class="btn-label"><i class="ti ti-search"></i> Next / Find Record</span>';
        msgEl.innerHTML = '<p class="error-msg"><i class="ti ti-alert-circle"></i><span>Couldn\'t reach the server. Please try again.</span></p>';
        return;
    }

    btn.disabled = false;
    btn.classList.remove('is-loading');
    btn.innerHTML = '<span class="btn-label"><i class="ti ti-search"></i> Next / Find Record</span>';

    if (!res.ok) {
        msgEl.innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i><span>${data.error}</span></p>`;
        return;
    }

    foundComplaint = data;
    generateSecurityCode();
    goToStep(2);
});

/* ---------- Step 2: Security code ---------- */
function generateSecurityCode() {
    currentSecurityCode = Math.random().toString(36).substring(2, 6).toUpperCase();
    document.getElementById('securityCode').textContent = currentSecurityCode;
    document.getElementById('securityInput').value = '';
    document.getElementById('securityError').innerHTML = '';
}
document.getElementById('refreshCodeBtn').addEventListener('click', generateSecurityCode);

document.getElementById('verifyCodeBtn').addEventListener('click', () => {
    const entered = document.getElementById('securityInput').value.trim().toUpperCase();
    if (entered !== currentSecurityCode) {
        document.getElementById('securityError').innerHTML =
            '<p class="error-msg"><i class="ti ti-alert-circle"></i><span>The code doesn\'t match. Please try again.</span></p>';
        return;
    }
    renderFoundComplaint();
    goToStep(3);
});

/* ---------- Step 3: Escalate ---------- */
function renderFoundComplaint() {
    if (!foundComplaint) return;
    const box = document.getElementById('foundComplaintSummary');
    box.innerHTML = `
        <div class="review-row"><span>Ticket</span><span class="ticket-id">#${String(foundComplaint.ticket_id).padStart(5, '0')}</span></div>
        <div class="review-row"><span>Category</span><span>${foundComplaint.category}</span></div>
        <div class="review-row"><span>Ward</span><span>${foundComplaint.ward}</span></div>
        <div class="review-row"><span>Status</span><span>${foundComplaint.status}</span></div>
        <div class="review-row"><span>Description</span><span>${foundComplaint.description || '—'}</span></div>
    `;
}

document.getElementById('escalateBtn').addEventListener('click', async () => {
    const msgEl = document.getElementById('escalateMsg');
    const reason = document.getElementById('reopenReason').value.trim();
    if (!reason) {
        msgEl.innerHTML = '<p class="error-msg"><i class="ti ti-alert-circle"></i><span>Please tell us why this needs to be re-opened.</span></p>';
        return;
    }

    const btn = document.getElementById('escalateBtn');
    btn.disabled = true;
    btn.classList.add('is-loading');
    btn.innerHTML = '<span class="spinner"></span><span class="btn-label">Escalating…</span>';

    let res, data;
    try {
        res = await fetch(`${API}/reopen_complaint.php`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                ticket_id: foundComplaint.ticket_id,
                mobile: document.getElementById('mobileNo').value.trim(),
                reason
            })
        });
        data = await res.json();
    } catch (err) {
        btn.disabled = false;
        btn.classList.remove('is-loading');
        btn.innerHTML = '<span class="btn-label"><i class="ti ti-arrow-up-circle"></i> Escalate Complaint</span>';
        msgEl.innerHTML = '<p class="error-msg"><i class="ti ti-alert-circle"></i><span>Couldn\'t reach the server. Please try again.</span></p>';
        return;
    }

    btn.disabled = false;
    btn.classList.remove('is-loading');
    btn.innerHTML = '<span class="btn-label"><i class="ti ti-arrow-up-circle"></i> Escalate Complaint</span>';

    if (!res.ok) {
        msgEl.innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i><span>${data.error}</span></p>`;
        return;
    }

    document.getElementById('reopenedTicketId').textContent = `#${String(data.ticket_id).padStart(5, '0')}`;
    goToStep(4);
});
