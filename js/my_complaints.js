const API = 'php/api';
let allComplaints = [];

function skeletonCards(count) {
    return Array.from({ length: count }).map(() => `
        <div class="ticket-skeleton">
            <div class="skeleton w-40"></div>
            <div class="skeleton w-70"></div>
            <div class="skeleton w-100"></div>
        </div>
    `).join('');
}

async function loadComplaints() {
    const container = document.getElementById('complaintsList');
    container.innerHTML = skeletonCards(3);

    let res;
    try {
        res = await fetch(`${API}/get_complaints.php`);
    } catch (err) {
        container.innerHTML = `
            <div class="empty-state card">
                <div class="icon"><i class="ti ti-wifi-off"></i></div>
                <p><strong>Couldn't load your complaints.</strong></p>
                <p>Check your connection and try again.</p>
                <button class="btn" style="margin-top:16px;" onclick="loadComplaints()"><i class="ti ti-refresh"></i> Retry</button>
            </div>`;
        return;
    }
    if (res.status === 401) { window.location.href = 'login.html?redirect=my_complaints.html'; return; }
    const data = await res.json();
    allComplaints = data.complaints;
    renderComplaints(allComplaints);
}

function renderComplaints(list) {
    const container = document.getElementById('complaintsList');

    if (allComplaints.length === 0) {
        container.innerHTML = `
            <div class="empty-state card">
                <div class="icon"><i class="ti ti-clipboard-text"></i></div>
                <p><strong>No complaints yet.</strong></p>
                <p>Report your first civic issue and track it right here.</p>
                <a href="report.html" class="btn" style="margin-top:16px;"><i class="ti ti-plus"></i> Report an Issue</a>
            </div>`;
        return;
    }

    if (list.length === 0) {
        container.innerHTML = `
            <div class="empty-state card">
                <div class="icon"><i class="ti ti-search-off"></i></div>
                <p><strong>No matching complaints.</strong></p>
                <p>Try a different search term or status filter.</p>
            </div>`;
        return;
    }

    container.innerHTML = list.map((c, i) => `
        <div class="ticket-card fade-in" style="animation-delay:${Math.min(i, 6) * 0.04}s">
            <div class="ticket-head">
                <div>
                    <span class="ticket-id">#${String(c.id).padStart(5, '0')}</span>
                    <h2>${c.category_name}</h2>
                </div>
                <span class="badge ${c.status.replace(' ', '-')}"><span class="signal-dot ${statusDot(c.status)}"></span>${c.status}</span>
            </div>
            <div class="citizen-ticket-info">
                <div class="ticket-meta">
                    <i class="ti ti-calendar"></i>
                    <span><strong>Reported:</strong> ${formatDateTime(c.created_at)}</span>
                    <span class="ticket-location">${c.ward_name}, ${c.zone}</span>
                    ${c.priority_count > 1 ? `<span class="priority-chip"><i class="ti ti-flame"></i> ${c.priority_count} reports merged</span>` : ''}
                    ${c.is_co_reporter ? `<span class="co-reporter-chip"><i class="ti ti-users"></i> You reported this too</span>` : ''}
                </div>
                ${c.updated_at ? `<div class="ticket-meta ticket-updated"><i class="ti ti-refresh"></i><span><strong>Last updated:</strong> ${formatDateTime(c.updated_at)}</span></div>` : ''}
                ${slaMarkup(c)}
            </div>

            ${c.photo_path ? `<img class="ticket-photo" src="${c.photo_path}" alt="Complaint photo" onerror="this.outerHTML='<div class=&quot;ticket-no-photo&quot;><i class=&quot;ti ti-photo-off&quot;></i> Photo unavailable</div>'">` : '<div class="ticket-no-photo"><i class="ti ti-edit"></i> Normal registration — no image attached</div>'}
            <p style="font-size:14px; color:var(--muted);">${c.description || '<em>No description provided</em>'}</p>

            ${statusProgressMarkup(c.status)}

            <div id="timeline-${c.id}"></div>
            <button class="secondary" onclick="toggleTimeline(${c.id})"><i class="ti ti-timeline"></i> View Timeline</button>

            ${c.status === 'Resolved' && c.is_co_reporter ? `
                <div style="margin-top:16px; padding-top:16px; border-top:1px solid var(--border);">
                    <label style="margin-top:0;">Officer's resolution photo</label>
                    <img class="ticket-photo" src="${c.resolution_photo}" alt="Resolution photo">
                    <p style="font-size:13px; color:var(--muted);">This ticket was opened by another citizen and your report was merged into it. The original reporter confirms the fix.</p>
                </div>
            ` : ''}
            ${c.status === 'Resolved' && !c.is_co_reporter ? `
                <div style="margin-top:16px; padding-top:16px; border-top:1px solid var(--border);">
                    <label style="margin-top:0;">Officer's resolution photo</label>
                    <img class="ticket-photo" src="${c.resolution_photo}" alt="Resolution photo">
                    <p style="font-size:12px; color:var(--muted); margin-bottom:8px;" class="mono">AI similarity score: ${c.similarity_score}</p>
                    <button onclick="confirmResolution(${c.id}, 'confirm', this)"><i class="ti ti-check"></i> Confirm Fixed</button>
                    <button class="danger" onclick="goToReopen(${c.id})"><i class="ti ti-x"></i> Not Fixed / Re-open</button>
                </div>
            ` : ''}
            ${['Confirmed', 'Resolved'].includes(c.status) ? `<div class="feedback-box"><strong>How was the resolution?</strong><div class="feedback-actions"><button type="button" class="secondary" onclick="sendFeedback(${c.id}, 5, this)"><i class="ti ti-thumb-up"></i> Satisfied</button><button type="button" class="secondary" onclick="sendFeedback(${c.id}, 2, this)"><i class="ti ti-thumb-down"></i> Needs attention</button></div></div>` : ''}
        </div>
    `).join('');
}

const STATUS_GROUPS = {
    '': null,
    'Reported': ['Reported', 'Verified', 'Assigned', 'Flagged', 'Reopened'],
    'In Progress': ['In Progress'],
    'Resolved': ['Resolved', 'Confirmed'],
};

function applyFilters() {
    const q = document.getElementById('searchInput').value.trim().toLowerCase();
    const statusKey = document.querySelector('.filter-pill.active')?.dataset.status || '';
    const group = STATUS_GROUPS[statusKey];
    const filtered = allComplaints.filter(c => {
        const matchesQuery = !q || [c.id, c.category_name, c.ward_name, c.zone, c.description, c.landmark].join(' ').toLowerCase().includes(q);
        const matchesStatus = !group || group.includes(c.status);
        return matchesQuery && matchesStatus;
    });
    renderComplaints(filtered);
}

document.getElementById('searchInput').addEventListener('input', applyFilters);
document.querySelectorAll('.filter-pill').forEach(pill => {
    pill.addEventListener('click', () => {
        document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        applyFilters();
    });
});

function statusDot(status) {
    if (['Resolved', 'Confirmed'].includes(status)) return 'dot-green';
    if (['Flagged', 'Reopened'].includes(status)) return 'dot-red';
    if (['Assigned', 'In Progress'].includes(status)) return 'dot-amber pulse';
    return 'dot-blue';
}


function formatDateTime(dateStr) {
    if (!dateStr) return 'Not available';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    });
}

function getSlaDeadline(c) {
    if (!c.created_at || c.sla_days === null || c.sla_days === undefined || c.sla_days === '') return null;
    const created = new Date(c.created_at);
    const days = Number(c.sla_days);
    if (Number.isNaN(created.getTime()) || Number.isNaN(days)) return null;
    return new Date(created.getTime() + days * 86400000);
}

function slaMarkup(c) {
    const deadline = getSlaDeadline(c);
    if (!deadline) return '';

    const status = String(c.status || '');
    const now = new Date();
    const completed = ['Resolved', 'Confirmed'].includes(status);

    let cls = 'sla-on-track';
    let icon = 'ti-clock';
    let text = '';
    let detail = `Expected by ${formatDateTime(deadline)} · ${Number(c.sla_days)} day SLA`;

    if (completed) {
        const completedAt = c.updated_at ? new Date(c.updated_at) : now;
        if (!Number.isNaN(completedAt.getTime()) && completedAt <= deadline) {
            cls = 'sla-complete';
            icon = 'ti-circle-check';
            text = 'Resolved within expected time';
        } else {
            cls = 'sla-overdue';
            icon = 'ti-alert-circle';
            text = 'Resolved after expected time';
        }
    } else if (now > deadline) {
        cls = 'sla-overdue';
        icon = 'ti-alert-circle';
        const overdueDays = Math.max(1, Math.ceil((now - deadline) / 86400000));
        text = `Delayed by ${overdueDays} day${overdueDays === 1 ? '' : 's'}`;
    } else {
        const remaining = Math.max(0, Math.ceil((deadline - now) / 86400000));
        cls = remaining <= 1 ? 'sla-due-soon' : 'sla-on-track';
        icon = remaining <= 1 ? 'ti-hourglass-low' : 'ti-clock';
        text = remaining === 0 ? 'Due today' : `${remaining} day${remaining === 1 ? '' : 's'} remaining`;
    }

    return `
        <div class="citizen-sla ${cls}">
            <i class="ti ${icon}"></i>
            <div>
                <strong>${text}</strong>
                <span>${detail}</span>
            </div>
        </div>`;
}

function statusProgressMarkup(status) {
    const steps = ['Reported', 'Assigned', 'In Progress', 'Resolved', 'Confirmed'];
    const current = String(status || 'Reported');

    if (current === 'Reopened') {
        return `
            <div class="citizen-progress">
                <div class="progress-heading"><span>Complaint progress</span><b class="progress-current reopened">Re-opened</b></div>
                <div class="progress-steps">
                    ${steps.map((s, i) => `<div class="progress-step ${i === 0 ? 'done' : ''}"><span class="progress-dot">${i === 0 ? '✓' : ''}</span><small>${s}</small></div>`).join('')}
                </div>
                <div class="progress-reopened"><i class="ti ti-rotate-2"></i> This complaint was re-opened and requires further action.</div>
            </div>`;
    }

    if (current === 'Flagged') {
        return `
            <div class="citizen-progress">
                <div class="progress-heading"><span>Complaint progress</span><b class="progress-current flagged">Flagged for review</b></div>
                <div class="progress-reopened"><i class="ti ti-flag"></i> Your complaint is currently under review.</div>
            </div>`;
    }

    const order = { Reported: 0, Verified: 1, Assigned: 1, 'In Progress': 2, Resolved: 3, Confirmed: 4 };
    const currentIndex = order[current] ?? 0;

    return `
        <div class="citizen-progress">
            <div class="progress-heading"><span>Complaint progress</span><b class="progress-current">${current}</b></div>
            <div class="progress-steps">
                ${steps.map((s, i) => {
                    const done = i < currentIndex || (current === 'Confirmed' && i <= currentIndex);
                    const active = i === currentIndex;
                    return `<div class="progress-step ${done ? 'done' : ''} ${active ? 'active' : ''}">
                        <span class="progress-dot">${done ? '✓' : active ? '•' : ''}</span>
                        <small>${s}</small>
                    </div>`;
                }).join('')}
            </div>
        </div>`;
}

function timeAgo(dateStr) {
    const diff = (Date.now() - new Date(dateStr)) / 1000;
    if (diff < 3600) return Math.floor(diff / 60) + ' min ago';
    if (diff < 86400) return Math.floor(diff / 3600) + ' hr ago';
    return Math.floor(diff / 86400) + ' day(s) ago';
}

async function toggleTimeline(id) {
    const el = document.getElementById(`timeline-${id}`);
    if (el.innerHTML !== '') { el.innerHTML = ''; return; }

    el.innerHTML = `<div class="skeleton w-70" style="margin-top:14px;"></div>`;
    const res = await fetch(`${API}/get_complaint.php?id=${id}`);
    const data = await res.json();

    el.innerHTML = `<ul class="timeline">` + data.timeline.map(t => `
        <li>
            <div class="status-name">${t.status}</div>
            <div class="meta mono">${t.actor} &middot; ${formatDateTime(t.created_at)}</div>
            ${t.notes ? `<div class="notes">${t.notes}</div>` : ''}
        </li>
    `).join('') + `</ul>`;
}

async function confirmResolution(id, action, btnEl) {
    const originalHTML = btnEl.innerHTML;
    btnEl.disabled = true;
    btnEl.innerHTML = '<span class="spinner"></span>';

    const res = await fetch(`${API}/confirm_resolution.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ complaint_id: id, action, reason: '' })
    });
    const data = await res.json();
    alert(data.message || data.error);
    loadComplaints();
}

// "Not Fixed / Re-open" now sends the citizen straight to the
// Re-open Complaint wizard with the ticket number pre-filled,
// instead of asking for a reason in a browser prompt() dialog.
function goToReopen(id) {
    window.location.href = `reopen_complaint.html?ticket=${id}`;
}
window.goToReopen = goToReopen;

async function sendFeedback(id, rating, btnEl) {
    btnEl.disabled = true;
    const comment = prompt('Optional note for the ward team:') || '';
    const res = await fetch(`${API}/feedback.php`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ complaint_id:id, rating, comment }) });
    const data = await res.json();
    alert(data.message || data.error || 'Feedback saved');
    if (res.ok) btnEl.closest('.feedback-box').innerHTML = '<p class="success-msg"><i class="ti ti-check"></i> Thank you — your feedback has been recorded.</p>';
    else btnEl.disabled = false;
}

document.getElementById('logoutLink').addEventListener('click', async (e) => {
    e.preventDefault();
    await fetch(`${API}/logout.php`);
    window.location.href = 'index.html';
});

loadComplaints();
