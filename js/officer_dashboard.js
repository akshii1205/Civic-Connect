const API = 'php/api';
let allComplaints = [];

if (!document.querySelector('script[src*="site_footer.js"]')) {
    const footerScript = document.createElement('script');
    footerScript.src = 'js/site_footer.js';
    document.body.appendChild(footerScript);
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>'"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch]));
}

function parseDbDate(value) {
    if (!value) return null;
    const normalized = String(value).trim().replace(' ', 'T');
    const date = new Date(normalized);
    return Number.isNaN(date.getTime()) ? null : date;
}

function formatDateTime(value) {
    const date = parseDbDate(value);
    if (!date) return 'Not available';
    return date.toLocaleString(undefined, {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
}

function formatDate(value) {
    const date = parseDbDate(value);
    if (!date) return 'Not available';
    return date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function calculateSla(c) {
    const created = parseDbDate(c.created_at);
    const slaDays = Number(c.sla_days);
    if (!created || !Number.isFinite(slaDays)) return { label: 'SLA not available', className: 'sla-neutral' };

    const deadline = new Date(created.getTime() + slaDays * 24 * 60 * 60 * 1000);
    const completed = ['Resolved', 'Confirmed'].includes(c.status);
    const updated = parseDbDate(c.updated_at);

    if (completed) {
        const onTime = updated ? updated.getTime() <= deadline.getTime() : true;
        return {
            label: onTime ? 'Resolved within SLA' : 'Resolved after SLA',
            className: onTime ? 'sla-good' : 'sla-overdue',
            deadline
        };
    }

    const diff = deadline.getTime() - Date.now();
    if (diff < 0) {
        const daysLate = Math.max(1, Math.ceil(Math.abs(diff) / (24 * 60 * 60 * 1000)));
        return { label: `Overdue by ${daysLate} day${daysLate === 1 ? '' : 's'}`, className: 'sla-overdue', deadline };
    }

    const hours = Math.floor(diff / (60 * 60 * 1000));
    if (hours < 24) return { label: `${Math.max(1, hours)} hour${hours === 1 ? '' : 's'} remaining`, className: 'sla-warning', deadline };
    const days = Math.ceil(diff / (24 * 60 * 60 * 1000));
    return { label: `${days} day${days === 1 ? '' : 's'} remaining`, className: 'sla-good', deadline };
}

function slaMarkup(c) {
    const sla = calculateSla(c);
    const deadline = sla.deadline ? formatDateTime(sla.deadline) : 'Not available';
    return `<div class="officer-sla ${sla.className}">
        <i class="ti ti-clock-exclamation"></i>
        <div><strong>${escapeHtml(sla.label)}</strong><small>SLA deadline: ${escapeHtml(deadline)}${c.sla_days != null ? ` · ${escapeHtml(c.sla_days)} day SLA` : ''}</small></div>
    </div>`;
}

async function checkSession() {
    const res = await fetch(`${API}/check_session.php`);
    const data = await res.json();
    if (!data.loggedIn || data.role !== 'officer') {
        window.location.href = 'officer_login.html';
        return;
    }
    document.getElementById('officerNameLabel').textContent = data.name;
}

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
                <p><strong>Couldn't load your assignments.</strong></p>
                <button class="btn" style="margin-top:16px;" onclick="loadComplaints()"><i class="ti ti-refresh"></i> Retry</button>
            </div>`;
        return;
    }
    if (res.status === 401 || res.status === 403) { window.location.href = 'officer_login.html'; return; }
    const data = await res.json();
    allComplaints = data.complaints || [];
    renderComplaints(allComplaints);
}

function renderComplaints(list) {
    const container = document.getElementById('complaintsList');

    if (allComplaints.length === 0) {
        container.innerHTML = `
            <div class="empty-state card">
                <div class="icon"><i class="ti ti-checkbox"></i></div>
                <p><strong>All caught up.</strong></p>
                <p>No complaints are currently assigned to you.</p>
            </div>`;
        return;
    }
    if (list.length === 0) {
        container.innerHTML = `
            <div class="empty-state card">
                <div class="icon"><i class="ti ti-search-off"></i></div>
                <p><strong>No matching assignments.</strong></p>
            </div>`;
        return;
    }

    container.innerHTML = list.map((c, i) => `
        <div class="ticket-card fade-in" style="animation-delay:${Math.min(i, 6) * 0.04}s">
            <div class="ticket-head">
                <div>
                    <span class="ticket-id">#${String(c.id).padStart(5, '0')}</span>
                    <h2>${escapeHtml(c.category_name)}</h2>
                    <p class="ticket-meta"><strong>Problem:</strong> ${escapeHtml(c.problem || 'Not specified')}</p>
                </div>
                <span class="badge ${String(c.status).replace(' ', '-')}" ><span class="signal-dot ${statusDot(c.status)}"></span>${escapeHtml(c.status)}</span>
            </div>
            <p class="ticket-meta">${escapeHtml(c.ward_name)} &middot; Reported by ${escapeHtml(c.citizen_name)} ${c.priority_count > 1 ? `&middot; <span class="priority-chip"><i class="ti ti-flame"></i> ${escapeHtml(c.priority_count)} reports</span>` : ''} ${Number(c.sla_escalation_level) > 0 ? `&middot; <span class="escalated-chip"><i class="ti ti-alarm"></i> SLA escalated</span>` : ''}</p>

            <div class="officer-meta-grid">
                <div><span>Reported</span><strong>${escapeHtml(formatDateTime(c.created_at))}</strong></div>
                <div><span>Last updated</span><strong>${escapeHtml(formatDateTime(c.updated_at))}</strong></div>
            </div>
            ${slaMarkup(c)}

            ${c.photo_path ? `<img class="ticket-photo" src="${escapeHtml(c.photo_path)}" alt="Complaint photo">` : '<div class="ticket-no-photo"><i class="ti ti-edit"></i> Normal registration — no image attached</div>'}
            <p style="font-size:14px; color:var(--muted);">${escapeHtml(c.description || 'No description provided')}</p>

            <div class="officer-card-actions">
                <button type="button" class="secondary" onclick="openComplaintDetails(${Number(c.id)})"><i class="ti ti-timeline-event"></i> View Details & Timeline</button>
                ${c.status === 'Assigned' ? `<button onclick="markInProgress(${Number(c.id)}, this)"><i class="ti ti-player-play"></i> Start Work</button>` : ''}
                ${['Assigned', 'In Progress', 'Flagged', 'Reopened'].includes(c.status) ? `<button type="button" class="secondary" onclick="toggleReassign(${Number(c.id)})"><i class="ti ti-arrows-exchange"></i> Reassign</button>` : ''}
            </div>
            <div class="reassign-panel" id="reassignPanel-${Number(c.id)}" style="display:none;"></div>

            ${(c.status === 'In Progress' || c.status === 'Flagged' || c.status === 'Reopened') ? `
                <div style="margin-top:16px; padding-top:16px; border-top:1px solid var(--border);">
                    <label style="margin-top:0;">Upload resolution (after) photo</label>
                    <div class="upload-zone" id="uploadZone-${Number(c.id)}" style="padding:20px;">
                        <div class="upload-icon"><i class="ti ti-cloud-upload"></i></div>
                        <div id="resFileLabel-${Number(c.id)}"><strong>Click to upload</strong> or drag an after-photo here</div>
                        <input type="file" id="resPhoto-${Number(c.id)}" accept="image/*" style="display:none;">
                    </div>
                    <img id="resPreview-${Number(c.id)}" style="display:none; max-width:200px; border-radius:10px; margin-top:12px;">
                    <button onclick="markResolved(${Number(c.id)})"><i class="ti ti-check"></i> Mark as Resolved</button>
                    <div id="resMsg-${Number(c.id)}"></div>
                </div>
            ` : ''}
        </div>
    `).join('');

    list.forEach(c => {
        const zone = document.getElementById(`uploadZone-${c.id}`);
        if (!zone) return;
        const input = document.getElementById(`resPhoto-${c.id}`);
        zone.addEventListener('click', () => input.click());
        input.addEventListener('change', () => showResPreview(c.id, input.files[0]));
        ['dragover', 'dragenter'].forEach(evt => zone.addEventListener(evt, e => { e.preventDefault(); zone.classList.add('dragover'); }));
        ['dragleave', 'drop'].forEach(evt => zone.addEventListener(evt, e => { e.preventDefault(); zone.classList.remove('dragover'); }));
        zone.addEventListener('drop', e => {
            const file = e.dataTransfer.files[0];
            if (file) { input.files = e.dataTransfer.files; showResPreview(c.id, file); }
        });
    });
}

function showResPreview(id, file) {
    if (!file) return;
    const preview = document.getElementById(`resPreview-${id}`);
    preview.src = URL.createObjectURL(file);
    preview.style.display = 'block';
    document.getElementById(`resFileLabel-${id}`).innerHTML = `<strong>${escapeHtml(file.name)}</strong> selected — click to change`;
}

const STATUS_GROUPS = {
    '': null,
    'Assigned': ['Assigned'],
    'In Progress': ['In Progress'],
    'Flagged': ['Flagged', 'Reopened'],
};

function applyFilters() {
    const q = document.getElementById('searchInput').value.trim().toLowerCase();
    const statusKey = document.querySelector('.filter-pill.active')?.dataset.status || '';
    const group = STATUS_GROUPS[statusKey];
    const filtered = allComplaints.filter(c => {
        const matchesQuery = !q || [c.category_name, c.problem, c.ward_name, c.citizen_name, c.description].join(' ').toLowerCase().includes(q);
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

function timelineStatusClass(status) {
    if (['Resolved', 'Confirmed'].includes(status)) return 'timeline-good';
    if (['Flagged', 'Reopened'].includes(status)) return 'timeline-alert';
    if (['Assigned', 'In Progress'].includes(status)) return 'timeline-active';
    return '';
}

async function openComplaintDetails(id) {
    const modal = document.getElementById('complaintDetailModal');
    const body = document.getElementById('detailModalBody');
    const title = document.getElementById('detailModalTitle');
    const idLabel = document.getElementById('detailModalId');
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    body.innerHTML = '<div class="detail-loading"><span class="spinner"></span> Loading complaint details...</div>';
    title.textContent = 'Complaint Details';
    idLabel.textContent = `#${String(id).padStart(5, '0')}`;

    try {
        const res = await fetch(`${API}/get_complaint.php?id=${encodeURIComponent(id)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not load complaint');
        const c = data.complaint;
        const timeline = data.timeline || [];
        title.textContent = c.category_name || 'Complaint Details';

        const locationText = [c.area_text, c.landmark].filter(Boolean).join(' · ') || 'Location details not provided';
        const mapLink = c.latitude && c.longitude ? `https://www.google.com/maps?q=${encodeURIComponent(c.latitude + ',' + c.longitude)}` : '';

        body.innerHTML = `
            <div class="detail-summary-grid">
                <div><span>Status</span><strong><span class="badge ${String(c.status).replace(' ', '-')}">${escapeHtml(c.status)}</span></strong></div>
                <div><span>Category</span><strong>${escapeHtml(c.category_name)}</strong></div>
                <div><span>Ward</span><strong>${escapeHtml(c.ward_name)}</strong></div>
                <div><span>Reported</span><strong>${escapeHtml(formatDateTime(c.created_at))}</strong></div>
                <div><span>Citizen</span><strong>${escapeHtml(c.citizen_name)}</strong></div>
                <div><span>Priority reports</span><strong>${escapeHtml(c.priority_count || 1)}</strong></div>
            </div>
            ${slaMarkup(c)}
            <div class="detail-section">
                <h3><i class="ti ti-file-description"></i> Complaint</h3>
                <p><strong>${escapeHtml(c.problem || 'General complaint')}</strong></p>
                <p class="detail-description">${escapeHtml(c.description || 'No description provided')}</p>
            </div>
            <div class="detail-section">
                <h3><i class="ti ti-map-pin"></i> Location</h3>
                <p>${escapeHtml(locationText)}</p>
                ${mapLink ? `<a class="detail-map-link" href="${mapLink}" target="_blank" rel="noopener"><i class="ti ti-map-2"></i> Open location in Maps</a>` : ''}
            </div>
            <div class="detail-section">
                <h3><i class="ti ti-timeline-event"></i> Status Timeline</h3>
                ${timeline.length ? `<ul class="timeline officer-timeline">${timeline.map(t => `
                    <li class="${timelineStatusClass(t.status)}">
                        <div class="status-name">${escapeHtml(t.status)}</div>
                        <div class="meta">${escapeHtml(formatDateTime(t.created_at))} · ${escapeHtml(t.actor || 'system')}</div>
                        ${t.notes ? `<div class="notes">${escapeHtml(t.notes)}</div>` : ''}
                    </li>`).join('')}</ul>` : '<p class="detail-empty">No status history is available yet.</p>'}
            </div>
        `;
    } catch (err) {
        body.innerHTML = `<div class="detail-error"><i class="ti ti-alert-circle"></i><strong>Could not load details.</strong><p>${escapeHtml(err.message)}</p></div>`;
    }
}

function closeComplaintDetails() {
    const modal = document.getElementById('complaintDetailModal');
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
}

document.querySelectorAll('[data-close-detail]').forEach(el => el.addEventListener('click', closeComplaintDetails));
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeComplaintDetails(); });

async function toggleReassign(id) {
    const panel = document.getElementById(`reassignPanel-${id}`);
    if (panel.style.display !== 'none') { panel.style.display = 'none'; return; }
    panel.style.display = 'block';
    panel.innerHTML = '<p class="info-msg"><i class="ti ti-loader"></i> Loading colleagues...</p>';

    let data;
    try {
        const res = await fetch(`${API}/reassign_complaint.php?complaint_id=${id}`);
        data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not load colleagues');
    } catch (err) {
        panel.innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i><span>${escapeHtml(err.message)}</span></p>`;
        return;
    }

    if (!data.officers.length) {
        panel.innerHTML = '<p class="error-msg"><i class="ti ti-alert-circle"></i><span>You are the only officer registered for this ward. Ask an administrator to add another officer or reassign this ticket.</span></p>';
        return;
    }
    panel.innerHTML = `
        <label style="margin-top:0;">Hand over to</label>
        <select id="reassignTarget-${id}">
            <option value="">Least-loaded colleague (automatic)</option>
            ${data.officers.map(o => `<option value="${Number(o.id)}">${escapeHtml(o.name)} — ${Number(o.open_ticket_count)} open</option>`).join('')}
        </select>
        <label>Why can't you resolve this? <span style="font-weight:400;color:var(--muted);">(shown to the next officer)</span></label>
        <textarea id="reassignReason-${id}" rows="2" maxlength="300" placeholder="e.g. Needs a drainage crew; I'm on leave until Monday"></textarea>
        <div class="officer-card-actions" style="margin-top:10px;">
            <button type="button" onclick="submitReassign(${id}, this)"><i class="ti ti-send"></i> Hand over ticket</button>
            <button type="button" class="secondary" onclick="toggleReassign(${id})">Cancel</button>
        </div>
        <div id="reassignMsg-${id}"></div>`;
}

async function submitReassign(id, btnEl) {
    const reason = document.getElementById(`reassignReason-${id}`).value.trim();
    const target = document.getElementById(`reassignTarget-${id}`).value;
    const msg = document.getElementById(`reassignMsg-${id}`);
    if (reason.length < 10) {
        msg.innerHTML = '<p class="error-msg"><i class="ti ti-alert-circle"></i><span>Please give a reason of at least 10 characters.</span></p>';
        return;
    }
    btnEl.disabled = true;
    try {
        const res = await fetch(`${API}/reassign_complaint.php`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ complaint_id: id, reason, target_officer_id: target || null })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Reassignment failed');
        msg.innerHTML = `<p class="success-msg"><i class="ti ti-check"></i><span>${escapeHtml(data.message)}</span></p>`;
        setTimeout(loadComplaints, 900);
    } catch (err) {
        msg.innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i><span>${escapeHtml(err.message)}</span></p>`;
        btnEl.disabled = false;
    }
}

async function markInProgress(id, btnEl) {
    btnEl.disabled = true;
    btnEl.innerHTML = '<span class="spinner"></span>';
    const formData = new FormData();
    formData.append('complaint_id', id);
    formData.append('status', 'In Progress');
    const res = await fetch(`${API}/update_status.php`, { method: 'POST', body: formData });
    const data = await res.json();
    if (!res.ok) alert(data.error || 'Something went wrong');
    loadComplaints();
}

async function markResolved(id) {
    const fileInput = document.getElementById(`resPhoto-${id}`);
    if (!fileInput.files[0]) { alert('Please select a resolution photo first'); return; }

    const formData = new FormData();
    formData.append('complaint_id', id);
    formData.append('status', 'Resolved');
    formData.append('resolution_photo', fileInput.files[0]);

    const msgEl = document.getElementById(`resMsg-${id}`);
    msgEl.innerHTML = '<p class="info-msg"><i class="ti ti-loader"></i> Verifying resolution photo against the original...</p>';

    const res = await fetch(`${API}/update_status.php`, { method: 'POST', body: formData });
    const data = await res.json();

    if (!res.ok) {
        msgEl.innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i> ${escapeHtml(data.message || data.error || 'Something went wrong')} <span class="mono">${data.similarity != null ? `(similarity: ${escapeHtml(data.similarity)})` : ''}</span></p>`;
    } else {
        msgEl.innerHTML = `<p class="success-msg"><i class="ti ti-check"></i> ${escapeHtml(data.message)} <span class="mono">${data.similarity != null ? `(similarity: ${escapeHtml(data.similarity)})` : ''}</span></p>`;
    }
    setTimeout(loadComplaints, 1200);
}

document.getElementById('logoutLink').addEventListener('click', async (e) => {
    e.preventDefault();
    await fetch(`${API}/logout.php`);
    window.location.href = 'officer_login.html';
});

checkSession();
loadComplaints();
