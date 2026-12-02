const API = 'php/api';
let map;
let allComplaints = [];

if (!document.querySelector('script[src*="site_footer.js"]')) {
    const footerScript = document.createElement('script');
    footerScript.src = 'js/site_footer.js';
    document.body.appendChild(footerScript);
}

async function init() {
    await loadStats();
    await loadComplaints();
    await loadHotspotMap();
    await loadAdminAccounts();
    await loadOfficerWardOptions();
    await loadOfficerAccounts();
    await loadFeedback();
}

async function loadFeedback() {
    const statGrid = document.getElementById('feedbackStatGrid');
    const pollBody = document.getElementById('pollResultsBody');
    const entriesList = document.getElementById('feedbackEntriesList');

    let res, data;
    try {
        res = await fetch(`${API}/get_feedback.php`);
        data = await res.json();
    } catch (err) {
        statGrid.innerHTML = '<p style="color:var(--muted);font-size:13px;">Couldn\'t load feedback data.</p>';
        return;
    }
    if (!res.ok) {
        statGrid.innerHTML = `<p style="color:var(--muted);font-size:13px;">${data.error || 'Couldn\'t load feedback data.'}</p>`;
        return;
    }

    statGrid.innerHTML = `
        <div class="stat-box"><b>${data.average_rating ?? '—'}</b><small>Average rating (out of 5) &middot; ${data.feedback_total} responses</small></div>
        <div class="stat-box"><b>${data.poll_total}</b><small>Poll responses collected</small></div>
    `;

    if (data.poll_results.length === 0) {
        pollBody.innerHTML = '<tr><td colspan="3" style="color:var(--muted);">No poll responses yet.</td></tr>';
    } else {
        pollBody.innerHTML = data.poll_results.map(p => {
            const pct = data.poll_total ? Math.round((p.count / data.poll_total) * 100) : 0;
            return `<tr><td>${p.topic}</td><td>${p.count}</td><td>${pct}%</td></tr>`;
        }).join('');
    }

    if (data.feedback_entries.length === 0) {
        entriesList.innerHTML = '<p style="color:var(--muted); font-size:13px;">No feedback submitted yet.</p>';
    } else {
        entriesList.innerHTML = data.feedback_entries.map(f => `
            <div class="feedback-entry">
                <div class="feedback-entry-top">
                    <span class="feedback-stars">${'★'.repeat(f.rating)}${'☆'.repeat(5 - f.rating)}</span>
                    <span class="feedback-entry-meta">${f.citizen_name || 'Anonymous'} &middot; ${new Date(f.created_at).toLocaleDateString()}</span>
                </div>
                ${f.comment ? `<p class="feedback-entry-comment">${f.comment}</p>` : ''}
            </div>
        `).join('');
    }
}

async function loadOfficerWardOptions() {
    const res = await fetch(`${API}/get_wards.php`);
    if (!res.ok) return;
    const data = await res.json();
    document.getElementById('officerWard').innerHTML =
        '<option value="">Select a ward</option>' +
        data.wards.map(w => `<option value="${w.id}">${w.ward_name} (${w.zone})</option>`).join('');
}

async function loadOfficerAccounts() {
    const res = await fetch(`${API}/officer_accounts.php`);
    if (!res.ok) return;
    const data = await res.json();
    document.getElementById('officerAccountsBody').innerHTML = data.officers.map(o => `
        <tr><td><strong>${o.name}</strong><br><small style="color:var(--muted);">${o.email}</small></td><td>${o.ward_name}</td><td>${o.open_ticket_count}</td><td>${new Date(o.created_at).toLocaleDateString()}</td></tr>
    `).join('') || '<tr><td colspan="4">No officer accounts found.</td></tr>';
}

document.getElementById('officerRegisterForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msgEl = document.getElementById('officerRegisterMsg');
    const btn = e.currentTarget.querySelector('button');
    btn.disabled = true;
    msgEl.innerHTML = '<p class="info-msg">Creating officer account...</p>';

    const res = await fetch(`${API}/create_officer_account.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            name: document.getElementById('officerName').value,
            email: document.getElementById('officerEmail').value,
            phone: document.getElementById('officerPhone').value,
            password: document.getElementById('officerPassword').value,
            ward_id: document.getElementById('officerWard').value
        })
    });
    const data = await res.json();
    btn.disabled = false;

    if (!res.ok) {
        msgEl.innerHTML = `<p class="error-msg">${data.error}</p>`;
        return;
    }
    msgEl.innerHTML = `<p class="success-msg">${data.message}</p>`;
    e.currentTarget.reset();
    loadOfficerAccounts();
});

async function loadAdminAccounts() {
    const res = await fetch(`${API}/admin_accounts.php`);
    if (!res.ok) return;
    const data = await res.json();
    document.getElementById('adminAccountsBody').innerHTML = data.accounts.map(account => `
        <tr><td><strong>${account.name}</strong></td><td>${account.email}</td><td>${new Date(account.created_at).toLocaleDateString()}</td></tr>
    `).join('') || '<tr><td colspan="3">No municipal administrator accounts found.</td></tr>';
}

document.getElementById('adminRegisterForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const message = document.getElementById('adminRegisterMsg');
    const res = await fetch(`${API}/create_admin_account.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            name: document.getElementById('adminName').value,
            email: document.getElementById('adminEmail').value,
            phone: document.getElementById('adminPhone').value,
            password: document.getElementById('adminPassword').value
        })
    });
    const data = await res.json();
    if (!res.ok) {
        message.innerHTML = `<p class="error-msg">${data.error || 'Could not create account.'}</p>`;
        return;
    }
    message.innerHTML = `<p class="success-msg">${data.message}</p>`;
    e.target.reset();
    loadAdminAccounts();
});

async function loadStats() {
    const res = await fetch(`${API}/dashboard_stats.php`);
    if (res.status === 401) { window.location.href = 'index.html'; return; }
    if (res.status === 403) { alert('Admin access only'); window.location.href = 'index.html'; return; }
    const data = await res.json();

    const totalOpen = data.officer_workload.reduce((sum, o) => sum + o.open_ticket_count, 0);
    const totalResolved = data.ward_stats.reduce((sum, w) => sum + Number(w.resolved_count), 0);
    const totalComplaints = data.ward_stats.reduce((sum, w) => sum + Number(w.total_complaints), 0);
    const resolveRate = totalComplaints ? Math.round((totalResolved / totalComplaints) * 100) : 0;

    document.getElementById('statGrid').innerHTML = `
        <div class="stat-box">
            <div class="num">${data.officer_workload.length}</div>
            <div class="lbl">Active Officers</div>
        </div>
        <div class="stat-box">
            <div class="num">${totalOpen}</div>
            <div class="lbl">Open Tickets</div>
            <div class="trend" style="color:var(--signal-amber);"><span class="signal-dot dot-amber pulse"></span>Needs attention</div>
        </div>
        <div class="stat-box">
            <div class="num">${resolveRate}%</div>
            <div class="lbl">Resolution Rate</div>
            <div class="trend" style="color:var(--signal-green);"><span class="signal-dot dot-green"></span>${totalResolved} resolved total</div>
        </div>
        <div class="stat-box">
            <div class="num">${data.ward_stats.length}</div>
            <div class="lbl">Wards Covered</div>
        </div>
        <div class="stat-box">
            <div class="num">${data.sla_at_risk}</div>
            <div class="lbl">SLA at Risk</div>
            <div class="trend" style="color:var(--signal-red);"><span class="signal-dot dot-red"></span>Escalation watch</div>
        </div>
        <div class="stat-box">
            <div class="num">${data.escalated_count ?? 0}</div>
            <div class="lbl">Auto-escalated</div>
            <div class="trend" style="color:var(--signal-amber);"><span class="signal-dot dot-amber"></span>Open past SLA</div>
        </div>
    `;

    document.getElementById('wardStatsBody').innerHTML = data.ward_stats.map(w => `
        <tr>
            <td><strong>${w.ward_name}</strong></td>
            <td>${w.total_complaints}</td>
            <td>${w.resolved_count}</td>
            <td class="mono">${w.avg_resolution_hours ? w.avg_resolution_hours + ' hrs' : '—'}</td>
        </tr>
    `).join('');

    const ctx = document.getElementById('workloadChart');
    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: data.officer_workload.map(o => `${o.officer_name} (${o.ward_name})`),
            datasets: [{
                label: 'Open Tickets',
                data: data.officer_workload.map(o => o.open_ticket_count),
                backgroundColor: '#16607A',
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
        }
    });
}

async function loadComplaints() {
    const res = await fetch(`${API}/get_complaints.php`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not load complaints');
    allComplaints = data.complaints || [];
    populateComplaintFilters();
    renderComplaintsTable(allComplaints);
    renderAttentionPanel();
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>'"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch]));
}

function getSlaInfo(c) {
    if (!c.created_at || !c.sla_days) return {state:'unknown', label:'SLA unavailable'};
    if (['Resolved','Confirmed'].includes(c.status)) return {state:'closed', label:'Closed'};
    const deadline = new Date(new Date(c.created_at).getTime() + Number(c.sla_days) * 86400000);
    const hours = (deadline - Date.now()) / 3600000;
    if (hours < 0) return {state:'overdue', label:`${Math.ceil(Math.abs(hours) / 24)}d overdue`, deadline};
    if (hours <= 24) return {state:'soon', label:`Due in ${Math.max(1, Math.ceil(hours))}h`, deadline};
    return {state:'safe', label:`${Math.ceil(hours / 24)}d left`, deadline};
}

function populateComplaintFilters() {
    const statuses = [...new Set(allComplaints.map(c => c.status).filter(Boolean))].sort();
    const wards = [...new Map(allComplaints.map(c => [c.ward_id, c.ward_name])).entries()].sort((a,b)=>String(a[1]).localeCompare(String(b[1])));
    const categories = [...new Map(allComplaints.map(c => [c.category_id, c.category_name])).entries()].sort((a,b)=>String(a[1]).localeCompare(String(b[1])));
    document.getElementById('statusFilter').innerHTML = '<option value="">All statuses</option>' + statuses.map(v=>`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
    document.getElementById('wardFilter').innerHTML = '<option value="">All wards</option>' + wards.map(([id,name])=>`<option value="${escapeHtml(id)}">${escapeHtml(name)}</option>`).join('');
    document.getElementById('categoryFilter').innerHTML = '<option value="">All categories</option>' + categories.map(([id,name])=>`<option value="${escapeHtml(id)}">${escapeHtml(name)}</option>`).join('');
}

function getFilteredComplaints() {
    const q = document.getElementById('searchBox').value.trim().toLowerCase();
    const status = document.getElementById('statusFilter').value;
    const ward = document.getElementById('wardFilter').value;
    const category = document.getElementById('categoryFilter').value;
    const priority = document.getElementById('priorityFilter').value;
    const sla = document.getElementById('slaFilter').value;
    return allComplaints.filter(c => {
        const haystack = [c.category_name,c.problem,c.ward_name,c.citizen_name,c.area_text,c.landmark,c.id].join(' ').toLowerCase();
        const slaInfo = getSlaInfo(c);
        return (!q || haystack.includes(q)) && (!status || c.status === status) && (!ward || String(c.ward_id) === ward) && (!category || String(c.category_id) === category) && (!priority || (priority === 'high' ? Number(c.priority_count) > 1 : Number(c.priority_count) <= 1)) && (!sla || slaInfo.state === sla);
    });
}

function renderComplaintsTable(list) {
    const body = document.getElementById('complaintsBody');
    document.getElementById('complaintResultsMeta').textContent = `Showing ${list.length} of ${allComplaints.length} complaints`;
    body.innerHTML = list.map(c => {
        const sla = getSlaInfo(c);
        return `<tr>
            <td><button type="button" class="complaint-link" data-complaint-id="${escapeHtml(c.id)}">#${String(c.id).padStart(5, '0')}</button></td>
            <td>${escapeHtml(c.category_name)}</td><td>${escapeHtml(c.problem || '—')}</td><td>${escapeHtml(c.ward_name)}</td>
            <td><span class="badge ${escapeHtml(c.status.replace(/\s/g,'-'))}">${escapeHtml(c.status)}</span></td>
            <td>${Number(c.priority_count) > 1 ? `<span class="priority-chip">🔥 ${escapeHtml(c.priority_count)}</span>` : escapeHtml(c.priority_count)}</td>
            <td>${escapeHtml(c.citizen_name)}</td>
            <td><span class="sla-chip sla-${sla.state}">${escapeHtml(sla.label)}</span>${Number(c.sla_escalation_level) > 0 ? ` <span class="escalated-chip" title="Escalated automatically${Number(c.sla_escalation_level) > 1 ? ' and reassigned' : ''}"><i class="ti ti-alarm"></i>${Number(c.sla_escalation_level) > 1 ? ' L2' : ' L1'}</span>` : ''}</td>
        </tr>`;
    }).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:30px;">No matching complaints</td></tr>`;
}

function applyComplaintFilters() { renderComplaintsTable(getFilteredComplaints()); }
['searchBox','statusFilter','wardFilter','categoryFilter','priorityFilter','slaFilter'].forEach(id => document.getElementById(id)?.addEventListener(id === 'searchBox' ? 'input' : 'change', applyComplaintFilters));
document.getElementById('clearFiltersBtn')?.addEventListener('click', () => { ['searchBox','statusFilter','wardFilter','categoryFilter','priorityFilter','slaFilter'].forEach(id => document.getElementById(id).value=''); applyComplaintFilters(); });

document.getElementById('complaintsBody')?.addEventListener('click', e => { const btn=e.target.closest('[data-complaint-id]'); if(btn) openComplaintModal(btn.dataset.complaintId); });

document.getElementById('exportComplaintsBtn')?.addEventListener('click', () => {
    const rows = getFilteredComplaints();

    const cols = [
        'Complaint ID',
        'Category',
        'Problem',
        'Ward',
        'Status',
        'Priority Count',
        'Citizen Name',
        'Assigned Officer',
        'Created Date',
        'Created Day',
        'Created Time'
    ];

    const formatCreatedAt = (value) => {
        if (!value) return { date: '', day: '', time: '' };

        // MySQL normally returns: YYYY-MM-DD HH:MM:SS
        const normalized = String(value).trim().replace(' ', 'T');
        const date = new Date(normalized);

        if (Number.isNaN(date.getTime())) {
            // Fallback for a value that JavaScript cannot parse
            const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
            if (match) {
                const [, y, m, d, hh, mm, ss = '00'] = match;
                const fallback = new Date(Number(y), Number(m) - 1, Number(d));
                return {
                    date: `${d}-${m}-${y}`,
                    day: fallback.toLocaleDateString('en-IN', { weekday: 'long' }),
                    time: `${hh}:${mm}:${ss}`
                };
            }
            return { date: String(value), day: '', time: '' };
        }

        return {
            date: date.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' }),
            day: date.toLocaleDateString('en-IN', { weekday: 'long' }),
            time: date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })
        };
    };

    const csvEscape = value => `\"${String(value ?? '').replace(/\"/g, '\"\"')}\"`;

    const dataRows = rows.map(r => {
        const created = formatCreatedAt(r.created_at);
        return [
            r.id,
            r.category_name,
            r.problem,
            r.ward_name,
            r.status,
            r.priority_count,
            r.citizen_name,
            r.assigned_officer_name,
            created.date,
            created.day,
            created.time
        ].map(csvEscape).join(',');
    });

    const csv = [cols.map(csvEscape).join(','), ...dataRows].join('\r\n');
    const blob = new Blob(['\ufeff' + csv], {type:'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `civic-complaints-${new Date().toISOString().slice(0,10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
});

function renderAttentionPanel() {
    const counts = {overdue:0, soon:0, reopened:0, flagged:0, high:0};
    allComplaints.forEach(c => { const s=getSlaInfo(c).state; if(s==='overdue') counts.overdue++; if(s==='soon') counts.soon++; if(c.status==='Reopened') counts.reopened++; if(c.status==='Flagged') counts.flagged++; if(Number(c.priority_count)>1) counts.high++; });
    const grid=document.getElementById('attentionGrid');
    const cards=[['overdue','red','Overdue SLA'],['soon','amber','Due within 24h'],['reopened','blue','Reopened complaints'],['flagged','purple','Flagged for review'],['high','amber','High-priority complaints']];
    grid.innerHTML=cards.map(([key,cls,label])=>`<button type="button" class="attention-card ${cls}" data-attention="${key}"><span class="attention-num">${counts[key]}</span><span class="attention-label">${label}</span></button>`).join('');
    grid.querySelectorAll('[data-attention]').forEach(btn=>btn.addEventListener('click',()=>{
        const key=btn.dataset.attention; document.getElementById('complaints').scrollIntoView({behavior:'smooth'});
        document.getElementById('statusFilter').value = key==='reopened'?'Reopened':key==='flagged'?'Flagged':'';
        document.getElementById('priorityFilter').value = key==='high'?'high':'';
        document.getElementById('slaFilter').value = key==='overdue'?'overdue':key==='soon'?'soon':'';
        applyComplaintFilters();
    }));
}

async function openComplaintModal(id) {
    const modal=document.getElementById('complaintModal'); const content=document.getElementById('complaintModalContent'); modal.classList.add('open'); modal.setAttribute('aria-hidden','false'); content.innerHTML='<div class="modal-loading">Loading complaint details…</div>';
    try {
        const res=await fetch(`${API}/get_complaint.php?id=${encodeURIComponent(id)}`); const data=await res.json(); if(!res.ok) throw new Error(data.error || 'Could not load complaint');
        const c=data.complaint, sla=getSlaInfo(c), timeline=data.timeline||[];
        const photo=c.photo_path ? `<img class="detail-photo" src="${escapeHtml(c.photo_path)}" alt="Complaint photo">` : 'No complaint photo';
        const resolution=c.resolution_photo ? `<img class="detail-photo" src="${escapeHtml(c.resolution_photo)}" alt="Resolution photo">` : 'No resolution photo';
        content.innerHTML=`<div class="detail-header"><h2 id="complaintModalTitle">Complaint #${String(c.id).padStart(5,'0')}</h2><div class="detail-sub">${escapeHtml(c.category_name)} · ${escapeHtml(c.ward_name)} · Reported ${new Date(c.created_at).toLocaleString()}</div></div>
        <div class="detail-grid">
          <div class="detail-item"><small>Status</small><strong>${escapeHtml(c.status)}</strong></div><div class="detail-item"><small>SLA</small><span class="sla-chip sla-${sla.state}">${escapeHtml(sla.label)}</span></div>
          <div class="detail-item"><small>Priority / duplicate count</small><strong>${escapeHtml(c.priority_count)}</strong></div><div class="detail-item"><small>Assigned officer</small><strong>${escapeHtml(c.assigned_officer_name || 'Not assigned')}</strong></div>
          <div class="detail-item"><small>Citizen</small><strong>${escapeHtml(c.citizen_name)}</strong></div><div class="detail-item"><small>Contact</small><span>${escapeHtml(c.contact_person_phone || 'Not provided')}</span></div>
          <div class="detail-item"><small>Area / ward</small><span>${escapeHtml(c.area_text || '—')} · ${escapeHtml(c.ward_name)}</span></div><div class="detail-item"><small>Landmark</small><span>${escapeHtml(c.landmark || '—')}</span></div>
          <div class="detail-item detail-wide"><small>Description / problem</small><span>${escapeHtml(c.description || c.problem || '—')}</span></div>
          <div class="detail-item"><small>AI confidence</small><span>${c.ai_confidence != null ? escapeHtml(c.ai_confidence)+'%' : '—'}</span></div><div class="detail-item"><small>GPS</small><span>${c.latitude && c.longitude ? escapeHtml(c.latitude)+', '+escapeHtml(c.longitude) : 'Not available'}</span></div>
          <div class="detail-item"><small>Original photo</small>${photo}</div><div class="detail-item"><small>Resolution photo</small>${resolution}</div>
        </div>
        <h3>Complaint Timeline</h3><div class="timeline">${timeline.length ? timeline.map(t=>`<div class="timeline-item"><b>${escapeHtml(t.status)}</b><small>${new Date(t.created_at).toLocaleString()} · ${escapeHtml(t.actor || 'system')}</small><p>${escapeHtml(t.notes || '')}</p></div>`).join('') : '<div class="empty-attention">No status history recorded.</div>'}</div>`;
    } catch(err){ content.innerHTML=`<div class="modal-loading">${escapeHtml(err.message)}</div>`; }
}

document.querySelectorAll('[data-close-modal]').forEach(el=>el.addEventListener('click',()=>{const m=document.getElementById('complaintModal');m.classList.remove('open');m.setAttribute('aria-hidden','true');}));
document.addEventListener('keydown',e=>{if(e.key==='Escape') document.getElementById('complaintModal')?.classList.remove('open');});

async function loadHotspotMap() {
    // Ahmedabad city bounding box (roughly the municipal corporation
    // limits) — keeps the view on the city instead of the wider metro
    // region (Gandhinagar, Sanand, etc.) that Leaflet's default zoom
    // level was pulling in.
    const ahmedabadBounds = L.latLngBounds([22.93, 72.46], [23.13, 72.70]);

    map = L.map('mapEl', {
        maxBounds: ahmedabadBounds.pad(0.05),
        maxBoundsViscosity: 1.0,
        minZoom: 12
    }).fitBounds(ahmedabadBounds);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors'
    }).addTo(map);

    const res = await fetch(`${API}/hotspots.php`);
    const data = await res.json();

    // Every ward with at least one complaint gets a marker, so individual
    // complaints are visible on the map even before they build up into a
    // statistical hotspot.
    (data.ward_activity || []).forEach(w => {
        if (w.lat == null || w.lng == null) return;
        const marker = L.circleMarker([w.lat, w.lng], {
            radius: 6 + Math.min(w.complaint_count, 6) * 1.5,
            color: '#2563EB',
            fillColor: '#60A5FA',
            fillOpacity: 0.5,
            weight: 2
        }).addTo(map);
        marker.bindPopup(`<b>${w.ward_name}</b><br>${w.complaint_count} complaint${w.complaint_count === 1 ? '' : 's'}`);
    });

    // Hotspots (3+ of the same category in one ward) are drawn on top in
    // red/orange so they stand out from ordinary ward activity above.
    data.hotspots.forEach(h => {
        const marker = L.circleMarker([h.lat, h.lng], {
            radius: 8 + h.complaint_count * 2,
            color: '#D64550',
            fillColor: '#EE9B3A',
            fillOpacity: 0.55,
            weight: 2
        }).addTo(map);
        marker.bindPopup(`<b>${h.ward_name}</b><br>${h.category_name}<br>${h.complaint_count} complaints (hotspot)`);
    });

    if (data.hotspots.length === 0) {
        document.getElementById('mapEmptyState').innerHTML =
            '<p style="color:var(--muted); margin-top:10px; font-size:13px;">No repeat-category hotspots yet — need 3+ complaints of the same type in one ward to flag a pattern. Individual complaint locations are still shown above in blue.</p>';
    }
}

document.getElementById('logoutLink').addEventListener('click', async (e) => {
    e.preventDefault();
    await fetch(`${API}/logout.php`);
    window.location.href = 'index.html';
});

/* ---------- Sidebar active-state sync ---------- */
/* Sections all live on one scrollable page, so "active" needs to track
   both direct navigation (hash change / clicking a nav item) and manual
   scrolling between sections — previously this was hardcoded to
   Dashboard in the HTML and never updated. */
const navItems = Array.from(document.querySelectorAll('.sidebar a.navitem'));
const navSections = navItems
    .map(a => document.getElementById(a.getAttribute('href').slice(1)))
    .filter(Boolean);

function setActiveNav(hash) {
    navItems.forEach(a => a.classList.toggle('active', a.getAttribute('href') === hash));
}

navItems.forEach(a => a.addEventListener('click', () => setActiveNav(a.getAttribute('href'))));
window.addEventListener('hashchange', () => setActiveNav(window.location.hash));

if ('IntersectionObserver' in window && navSections.length) {
    const observer = new IntersectionObserver((entries) => {
        const visible = entries
            .filter(e => e.isIntersecting)
            .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActiveNav(`#${visible.target.id}`);
    }, { root: null, rootMargin: '-30% 0px -55% 0px', threshold: [0, 0.25, 0.5, 0.75, 1] });
    navSections.forEach(section => observer.observe(section));
}

setActiveNav(window.location.hash || '#overview');

init();
