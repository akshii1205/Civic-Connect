const API = 'php/api';
let allWards = [];
let allCategories = [];
let currentStep = 1;
let aiResult = null; // { category, category_id, confidence, low_confidence, reason }
let registrationMode = 'normal';

/* ---------- Wizard step navigation ---------- */
function goToStep(step) {
    if (registrationMode === 'normal' && step === 1) step = 2;
    if (step === 2 && registrationMode === 'image' && !document.getElementById('photo').files[0]) {
        showUploadRequiredHint('Upload a photo first.');
        return;
    }
    if (step === 2 && registrationMode === 'image' && (!aiResult || !aiResult.photo_verified)) {
        document.getElementById('aiSuggestBox').innerHTML = '<p class="error-msg"><i class="ti ti-shield-x"></i><span>Verify the photo before continuing. This prevents screenshots, logos, and unrelated images from becoming complaints.</span></p>';
        return;
    }
    if (step === 3) {
        if (!document.getElementById('categorySelect').value) {
            document.getElementById('lowConfidenceNotice').innerHTML = '<p class="error-msg"><i class="ti ti-alert-circle"></i><span>Choose a department/category manually before reviewing.</span></p>';
            goToStep(2);
            return;
        }
        if (!document.getElementById('problemSelect').value) {
            document.getElementById('lowConfidenceNotice').innerHTML = '<p class="error-msg"><i class="ti ti-alert-circle"></i><span>Choose the specific problem or service before reviewing.</span></p>';
            goToStep(2);
            return;
        }
    }
    if (step === 3) updateReviewSummary();

    document.querySelectorAll('.wizard-pane').forEach(p => p.classList.remove('active'));
    document.getElementById(`pane-${step}`).classList.add('active');

    [1, 2, 3].forEach(n => {
        const pill = document.getElementById(`stepPill-${n}`);
        if (!pill) return;
        pill.classList.remove('active', 'done');
        if (n < step) pill.classList.add('done');
        else if (n === step) pill.classList.add('active');
    });
    currentStep = step;
    window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.goToStep = goToStep;

function setRegistrationMode(mode) {
    registrationMode = mode === 'image' ? 'image' : 'normal';
    document.getElementById('registrationMode').value = registrationMode;
    document.querySelectorAll('.registration-mode-btn').forEach(button => button.classList.toggle('active', button.dataset.mode === registrationMode));
    document.querySelector('.image-processing-pane').classList.toggle('active', registrationMode === 'image');
    document.getElementById('stepPill-1').style.display = registrationMode === 'image' ? '' : 'none';
    document.getElementById('normalUploadSection').style.display = registrationMode === 'normal' ? '' : 'none';
    if (registrationMode === 'normal') {
        document.getElementById('processAiBtn').style.display = 'none';
        goToStep(2);
    } else {
        goToStep(1);
    }
}
document.querySelectorAll('.registration-mode-btn').forEach(button => button.addEventListener('click', () => setRegistrationMode(button.dataset.mode)));
setRegistrationMode('normal');

function showUploadRequiredHint(message = 'Upload a photo first.') {
    const zone = document.getElementById('uploadZone');
    zone.style.borderColor = 'var(--signal-red)';
    document.getElementById('aiSuggestBox').innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i><span>${message}</span></p>`;
    setTimeout(() => { zone.style.borderColor = ''; }, 900);
}

function updateReviewSummary() {
    const catBtn = document.querySelector('.category-option.selected');
    const category = catBtn ? catBtn.dataset.catName : 'Let AI decide';
    const wardSelect = document.getElementById('wardSelect');
    const wardLabel = wardSelect.options[wardSelect.selectedIndex]?.text || '—';
    const zoneSelect = document.getElementById('zoneSelect');
    const zoneLabel = zoneSelect.options[zoneSelect.selectedIndex]?.text || '—';
    const notes = document.getElementById('description').value || '—';

    document.getElementById('reviewCategory').textContent = category;
    document.getElementById('reviewProblem').textContent = document.getElementById('problemSelect').value || '—';
    document.getElementById('reviewLocation').textContent = `${wardLabel} - ${zoneLabel}`;
    document.getElementById('reviewNotes').textContent = notes;

    const landmark = document.getElementById('landmark').value;
    document.getElementById('reviewLandmarkRow').style.display = landmark ? '' : 'none';
    document.getElementById('reviewLandmark').textContent = landmark;

    const contactName = document.getElementById('contactPersonName').value;
    const contactPhone = document.getElementById('contactPersonPhone').value;
    document.getElementById('reviewContactRow').style.display = (contactName || contactPhone) ? '' : 'none';
    document.getElementById('reviewContact').textContent = [contactName, contactPhone].filter(Boolean).join(' · ');

    document.getElementById('reviewMode').textContent = document.getElementById('complaintMode').value;

    const lat = document.getElementById('latitude').value;
    const lng = document.getElementById('longitude').value;
    document.getElementById('reviewGpsRow').style.display = (lat && lng) ? '' : 'none';
    document.getElementById('reviewGps').textContent = (lat && lng) ? `${lat}, ${lng}` : '—';
}

/* ---------- AMC-style additional details: collapsible + GPS ---------- */
const toggleExtraBtn = document.getElementById('toggleExtraDetails');
const amcExtraFields = document.getElementById('amcExtraFields');
toggleExtraBtn.addEventListener('click', () => {
    const isOpen = amcExtraFields.style.display !== 'none';
    amcExtraFields.style.display = isOpen ? 'none' : 'block';
    toggleExtraBtn.classList.toggle('open', !isOpen);
});

/* ---------- Interactive map (Leaflet + OpenStreetMap, no API key needed) ---------- */
let reportMap = null;
let reportMarker = null;
const DEFAULT_CENTER = [23.0225, 72.5714]; // Ahmedabad, used until a ward is picked

function setLatLngFields(lat, lng) {
    document.getElementById('latitude').value = lat.toFixed(6);
    document.getElementById('longitude').value = lng.toFixed(6);
    const readout = document.getElementById('gpsCoordsReadout');
    document.getElementById('gpsCoordsText').textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    readout.style.display = 'flex';
    const resultEl = document.getElementById('gpsResult');
    if (resultEl) { resultEl.textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`; resultEl.classList.add('captured'); }
}

function initReportMap() {
    if (reportMap) { reportMap.invalidateSize(); return; }

    reportMap = L.map('reportMap', { attributionControl: false }).setView(DEFAULT_CENTER, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(reportMap);

    reportMarker = L.marker(DEFAULT_CENTER, { draggable: true }).addTo(reportMap);
    reportMarker.on('dragend', () => {
        const pos = reportMarker.getLatLng();
        setLatLngFields(pos.lat, pos.lng);
    });

    reportMap.on('click', (e) => {
        reportMarker.setLatLng(e.latlng);
        setLatLngFields(e.latlng.lat, e.latlng.lng);
    });

    // Give Leaflet a tick to measure its container once the pane is visible
    setTimeout(() => reportMap.invalidateSize(), 150);
}

function centerMapOnWard(lat, lng) {
    if (!reportMap || !lat || !lng) return;
    const latlng = [parseFloat(lat), parseFloat(lng)];
    reportMap.setView(latlng, 15);
    reportMarker.setLatLng(latlng);
    setLatLngFields(latlng[0], latlng[1]);
}

document.getElementById('useLocationBtn').addEventListener('click', () => {
    const resultEl = document.getElementById('gpsResult');
    if (!navigator.geolocation) {
        resultEl.textContent = 'Geolocation not supported by this browser';
        return;
    }
    resultEl.textContent = 'Locating…';
    navigator.geolocation.getCurrentPosition(
        (pos) => {
            setLatLngFields(pos.coords.latitude, pos.coords.longitude);
            if (reportMap) {
                reportMap.setView([pos.coords.latitude, pos.coords.longitude], 16);
                reportMarker.setLatLng([pos.coords.latitude, pos.coords.longitude]);
            }
        },
        () => { resultEl.textContent = 'Could not get location — check browser permissions'; }
    );
});

function resetWizard() {
    const currentMode = registrationMode;
    document.getElementById('complaintForm').reset();
    document.getElementById('preview').style.display = 'none';
    document.getElementById('uploadText').innerHTML = '<strong>Drop a photo here</strong>';
    document.getElementById('aiSuggestBox').innerHTML = '';
    document.getElementById('lowConfidenceNotice').innerHTML = '';
    document.getElementById('processAiBtn').style.display = 'none';
    document.querySelectorAll('.category-option').forEach(el => el.classList.remove('selected'));
    document.getElementById('categorySelect').value = '';
    document.getElementById('problemSelect').innerHTML = '<option value="">Select a problem</option>';
    document.getElementById('gpsResult').textContent = 'Not captured';
    document.getElementById('gpsResult').classList.remove('captured');
    document.getElementById('amcExtraFields').style.display = 'none';
    document.getElementById('toggleExtraDetails').classList.remove('open');
    aiResult = null;
    setRegistrationMode(currentMode);
}
window.resetWizard = resetWizard;

/* ---------- Photo upload + preview + drag/drop ---------- */
const photoInput = document.getElementById('photo');
const uploadZone = document.getElementById('uploadZone');
const uploadText = document.getElementById('uploadText');
const processAiBtn = document.getElementById('processAiBtn');

function showPreview(file) {
    if (!file) return;
    const preview = document.getElementById('preview');
    preview.src = URL.createObjectURL(file);
    preview.style.display = 'block';
    preview.classList.add('fade-in');
    uploadText.innerHTML = `<strong>${file.name}</strong> selected — click to change`;

    // Reset any previous AI result since the photo changed
    aiResult = null;
    document.getElementById('aiSuggestBox').innerHTML = '';
    document.getElementById('lowConfidenceNotice').innerHTML = '';
    document.querySelectorAll('.category-option').forEach(el => el.classList.remove('selected'));
    document.getElementById('categorySelect').value = '';

    processAiBtn.style.display = 'inline-flex';
    processAiBtn.innerHTML = '<span class="btn-label"><i class="ti ti-sparkles"></i> Re-analyze</span>';

    // Verify/classify automatically — no need to click a button first.
    runAiClassification();
}

uploadZone.addEventListener('click', () => photoInput.click());
photoInput.addEventListener('change', (e) => showPreview(e.target.files[0]));
['dragover', 'dragenter'].forEach(evt => uploadZone.addEventListener(evt, (e) => { e.preventDefault(); uploadZone.classList.add('dragover'); }));
['dragleave', 'drop'].forEach(evt => uploadZone.addEventListener(evt, (e) => { e.preventDefault(); uploadZone.classList.remove('dragover'); }));
uploadZone.addEventListener('drop', (e) => {
    const file = e.dataTransfer.files[0];
    if (file) { photoInput.files = e.dataTransfer.files; showPreview(file); }
});

/* ---------- Plain photo upload for Normal Registration - no AI, just attaches the file ---------- */
const normalPhotoInput = document.getElementById('normalPhoto');
const normalUploadZone = document.getElementById('normalUploadZone');
const normalUploadText = document.getElementById('normalUploadText');

function showNormalPreview(file) {
    if (!file) return;
    const preview = document.getElementById('normalPreview');
    preview.src = URL.createObjectURL(file);
    preview.style.display = 'block';
    preview.classList.add('fade-in');
    normalUploadText.innerHTML = `<strong>${file.name}</strong> selected — click to change`;
}

normalUploadZone.addEventListener('click', () => normalPhotoInput.click());
normalPhotoInput.addEventListener('change', (e) => showNormalPreview(e.target.files[0]));
['dragover', 'dragenter'].forEach(evt => normalUploadZone.addEventListener(evt, (e) => { e.preventDefault(); normalUploadZone.classList.add('dragover'); }));
['dragleave', 'drop'].forEach(evt => normalUploadZone.addEventListener(evt, (e) => { e.preventDefault(); normalUploadZone.classList.remove('dragover'); }));
normalUploadZone.addEventListener('drop', (e) => {
    const file = e.dataTransfer.files[0];
    if (file) { normalPhotoInput.files = e.dataTransfer.files; showNormalPreview(file); }
});

/* ---------- Process with AI (auto-runs right after upload; button re-runs it) ---------- */
async function runAiClassification() {
    const box = document.getElementById('aiSuggestBox');
    processAiBtn.disabled = true;
    processAiBtn.classList.add('is-loading');
    processAiBtn.innerHTML = '<span class="spinner"></span><span class="btn-label">Analyzing photo…</span>';
    box.innerHTML = '<p class="info-msg"><i class="ti ti-loader-2"></i> Analyzing visual features…</p>';

    const formData = new FormData();
    formData.append('photo', photoInput.files[0]);

    let res, data;
    try {
        res = await fetch(`${API}/classify_preview.php`, { method: 'POST', body: formData });
        data = await res.json();
    } catch (err) {
        processAiBtn.disabled = false;
        processAiBtn.classList.remove('is-loading');
        processAiBtn.innerHTML = '<span class="btn-label"><i class="ti ti-sparkles"></i> Re-analyze</span>';
        box.innerHTML = '<p class="error-msg"><i class="ti ti-alert-circle"></i><span>Couldn\'t verify this photo. The complaint form cannot continue until the verification service approves it.</span></p>';
        return;
    }

    processAiBtn.disabled = false;
    processAiBtn.classList.remove('is-loading');
    processAiBtn.innerHTML = '<span class="btn-label"><i class="ti ti-sparkles"></i> Re-analyze</span>';

    if (!res.ok) {
        box.innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i><span>${data.error || 'AI service error.'}</span></p>`;
        return;
    }

    aiResult = data;

    if (!data.photo_verified) {
        box.innerHTML = `<p class="error-msg"><i class="ti ti-shield-x"></i><span>${data.verification_reason || data.reason || 'Photo verification failed.'}</span></p>`;
        return;
    }

    if (data.no_civic_issue) {
        box.innerHTML = `<p class="success-msg"><i class="ti ti-shield-check"></i><span>Photo verified. AI suggests <strong>No Civic Issue</strong> (${Math.round((data.confidence || 0) * 100)}% confidence). No visible civic problem was detected in this photo.</span></p>`;
        return;
    }

    if (data.low_confidence || !data.category_id) {
        box.innerHTML = `<p class="success-msg"><i class="ti ti-shield-check"></i><span>Photo verified. AI could not confidently choose a civic-issue category, so select the department and problem manually.</span></p>`;
        return;
    }

    box.innerHTML = `<p class="success-msg"><i class="ti ti-sparkles"></i><span>AI suggests <strong>${data.category}</strong> (${Math.round(data.confidence * 100)}% confidence). You can change this on the next step.</span></p>`;

    // Auto-select the matching visual category tile, if we have a name match
    const predictedName = (data.category || '').toLowerCase();
    const tile = Array.from(document.querySelectorAll('.category-option'))
        .find(el => el.dataset.catName.toLowerCase() === predictedName || el.dataset.catName.toLowerCase().includes(predictedName) || predictedName.includes(el.dataset.catName.toLowerCase()));
    if (tile) {
        document.querySelectorAll('.category-option').forEach(el => el.classList.remove('selected'));
        tile.classList.add('selected');
        document.getElementById('categorySelect').value = data.category_id;
        populateProblems(tile.dataset.catName);

        // Also auto-select a default Problem for that category, not just
        // the Category itself — the citizen can still change it.
        const defaultProblems = problemOptions[tile.dataset.catName];
        if (defaultProblems && defaultProblems.length) {
            document.getElementById('problemSelect').value = defaultProblems[0];
        }
        box.innerHTML += `<p class="info-msg" style="margin-top:6px;"><i class="ti ti-list-check" style="animation:none;"></i> <span>Problem set to "<strong>${defaultProblems ? defaultProblems[0] : ''}</strong>" — change it below if that's not quite right.</span></p>`;
    }
}

processAiBtn.addEventListener('click', runAiClassification);

/* ---------- Category grid (writes into hidden select for submit) ---------- */
document.querySelectorAll('.category-option').forEach(opt => {
    opt.addEventListener('click', () => {
        document.querySelectorAll('.category-option').forEach(o => o.classList.remove('selected'));
        opt.classList.add('selected');
        // A manual click always overrides whatever the AI suggested.
        const match = allCategories.find(c => c.name.toLowerCase() === opt.dataset.catName.toLowerCase());
        document.getElementById('categorySelect').value = match ? match.id : '';
        populateProblems(opt.dataset.catName);
        document.getElementById('lowConfidenceNotice').innerHTML = '';
    });
});

/* ---------- Load wards, grouped by zone ---------- */
async function loadWards() {
    let res;
    try {
        res = await fetch(`${API}/get_wards.php`);
    } catch (err) {
        document.getElementById('zoneSelect').innerHTML = '<option>Couldn\'t load zones</option>';
        document.getElementById('wardSelect').innerHTML = '<option>Couldn\'t load wards</option>';
        return;
    }
    if (res.status === 401) { window.location.href = 'login.html?redirect=report.html'; return; }
    const data = await res.json();
    allWards = data.wards;

    const zoneSelect = document.getElementById('zoneSelect');
    const zones = [...new Set(allWards.map(w => w.zone))];
    zoneSelect.innerHTML = zones.map(z => `<option value="${z}">${z}</option>`).join('');
    populateWardsForZone(zones[0]);
    zoneSelect.addEventListener('change', (e) => populateWardsForZone(e.target.value));

    document.getElementById('wardSelect').addEventListener('change', updateMapLabel);
    updateMapLabel();
}

function populateWardsForZone(zone) {
    const wardSelect = document.getElementById('wardSelect');
    const filtered = allWards.filter(w => w.zone === zone);
    wardSelect.innerHTML = filtered.map(w => `<option value="${w.id}">${w.ward_name}</option>`).join('');
    updateMapLabel();
}

function updateMapLabel() {
    const wardSelect = document.getElementById('wardSelect');
    const label = wardSelect.options[wardSelect.selectedIndex]?.text;
    document.getElementById('mapWardLabel').textContent = label || 'Select a ward';

    const selectedWard = allWards.find(w => String(w.id) === wardSelect.value);
    if (selectedWard && selectedWard.lat && selectedWard.lng) {
        centerMapOnWard(selectedWard.lat, selectedWard.lng);
    }
}

/* ---------- Load categories (kept in sync with the visual grid) ---------- */
async function loadCategories() {
    try {
        const res = await fetch(`${API}/get_categories.php`);
        const data = await res.json();
        allCategories = data.categories;
        const select = document.getElementById('categorySelect');
        select.innerHTML = '<option value="">Let AI decide</option>' +
            allCategories.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
    } catch (err) { /* category grid still works visually without server-side ids */ }
}

loadWards();
loadCategories();

// Guarded separately: if Leaflet fails to load (slow/blocked CDN) this
// must NOT be allowed to throw and halt the rest of the script - that
// was silently breaking ward loading and the category flow below it.
try {
    if (typeof L === 'undefined') {
        console.error('Leaflet did not load - map will stay as a placeholder.');
        document.getElementById('mapWardLabel').textContent = 'Map unavailable';
    } else {
        initReportMap();
    }
} catch (err) {
    console.error('Map init failed:', err);
}

const problemOptions = {
    'Road / Pothole': ['Pothole', 'Road surface damaged', 'Footpath damaged', 'Road sign or divider damaged'],
    'Garbage / Waste': ['Garbage not collected', 'Open dumping', 'Overflowing bin', 'Debris / construction waste'],
    'Streetlight': ['Streetlight not working', 'Pole damaged', 'New light required', 'Dark spot / insufficient lighting'],
    'Water Supply': ['No water supply', 'Low pressure', 'Water leakage', 'Dirty water', 'Illegal connection'],
    'Drainage': ['Drain blocked', 'Waterlogging / flooding', 'Open manhole', 'Sewer overflow'],
    'Public Property Damage': ['Public building damage', 'Bench / railing damaged', 'Bus stop damaged', 'Public asset vandalism'],
    'Stray Animals': ['Stray dog concern', 'Cattle on road', 'Animal rescue request'],
    'Encroachment': ['Road encroachment', 'Footpath encroachment', 'Illegal hoarding', 'Unauthorized construction'],
    'Sewerage': ['Sewer blockage', 'Sewer leakage', 'Manhole cover missing'],
    'Tree / Garden': ['Tree pruning', 'Fallen tree', 'Park maintenance', 'New plantation request'],
    'Traffic Signal': ['Signal not working', 'Timing issue', 'Damaged traffic sign'],
    'Public Toilet': ['Toilet closed', 'Cleaning required', 'Water unavailable'],
    'Mosquito / Vector Control': ['Mosquito breeding', 'Fogging request', 'Dead animal removal'],
    'Parking': ['Illegal parking', 'Parking obstruction', 'Parking sign required'],
    'Other Civic Services': ['Other civic issue']
};

function populateProblems(categoryName) {
    const select = document.getElementById('problemSelect');
    const options = problemOptions[categoryName] || ['Other civic issue'];
    select.innerHTML = '<option value="">Select a problem</option>' + options.map(problem => `<option value="${problem}">${problem}</option>`).join('');
}

/* ---------- Submit ---------- */
document.getElementById('complaintForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msgEl = document.getElementById('submitMsg');
    const submitBtn = document.getElementById('submitBtn');

    // If the citizen never manually picked a category AND either never ran
    // AI or AI came back low-confidence, stop them here with a clear nudge
    // instead of letting the server bounce it back as a 422.
    const manualCategory = document.getElementById('categorySelect').value;
    if (!manualCategory) {
        document.getElementById('lowConfidenceNotice').innerHTML =
            '<p class="error-msg"><i class="ti ti-alert-circle"></i><span>AI couldn\'t confidently identify this photo. Please choose a category above before submitting.</span></p>';
        goToStep(2);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
    }

    submitBtn.disabled = true;
    submitBtn.classList.add('is-loading');
    submitBtn.innerHTML = '<span class="spinner"></span><span class="btn-label">Submitting…</span>';
    msgEl.innerHTML = '<p class="info-msg"><i class="ti ti-loader-2"></i> Checking for duplicates nearby...</p>';

    const formData = new FormData();
    formData.append('registration_mode', registrationMode);
    formData.append('registration_type', registrationMode === 'image' ? 'Image Processing' : 'Normal Registration');
    if (registrationMode === 'image') formData.append('photo', document.getElementById('photo').files[0]);
    if (registrationMode === 'normal' && normalPhotoInput.files[0]) formData.append('photo', normalPhotoInput.files[0]);
    formData.append('ward_id', document.getElementById('wardSelect').value);
    formData.append('description', document.getElementById('description').value);
    formData.append('problem', document.getElementById('problemSelect').value);
    if (manualCategory) formData.append('category_id', manualCategory);
    formData.append('landmark', document.getElementById('landmark').value);
    formData.append('contact_person_name', document.getElementById('contactPersonName').value);
    formData.append('contact_person_phone', document.getElementById('contactPersonPhone').value);
    formData.append('complaint_mode', document.getElementById('complaintMode').value);
    formData.append('latitude', document.getElementById('latitude').value);
    formData.append('longitude', document.getElementById('longitude').value);

    let res, data;
    try {
        res = await fetch(`${API}/submit_complaint.php`, { method: 'POST', body: formData });
        data = await res.json();
    } catch (err) {
        submitBtn.disabled = false;
        submitBtn.classList.remove('is-loading');
        submitBtn.innerHTML = '<span class="btn-label"><i class="ti ti-send"></i> Submit ticket</span>';
        msgEl.innerHTML = '<p class="error-msg"><i class="ti ti-alert-circle"></i><span>Couldn\'t reach the server. Please check your connection and try again.</span></p>';
        return;
    }

    submitBtn.disabled = false;
    submitBtn.classList.remove('is-loading');
    submitBtn.innerHTML = '<span class="btn-label"><i class="ti ti-send"></i> Submit ticket</span>';

    if (!res.ok) {
        msgEl.innerHTML = `<p class="error-msg"><i class="ti ti-alert-circle"></i><span>${data.error}</span></p>`;
        return;
    }

    document.getElementById('successTicketId').textContent = `#${String(data.complaint_id).padStart(5, '0')}`;
    const successTitle = document.getElementById('successTitle');
    const successText = document.getElementById('successText');
    if (data.merged_with_other_citizen) {
        successTitle.textContent = 'Already reported nearby';
        successText.textContent = data.already_following
            ? "You've already added your report to this open ticket. You'll see its progress under My issues."
            : 'Someone has already reported this issue at this location. Your report was added to that ticket and raised its priority. You will be notified when it is resolved.';
    } else if (data.merged) {
        successTitle.textContent = 'Merged into your open ticket';
        successText.textContent = 'You already have an open ticket for this ward and category, so this report was merged into it.';
    } else {
        successTitle.textContent = 'Ticket opened';
        successText.textContent = "We've logged your report and will route it to the ward team. You'll see updates on My issues.";
    }
    goToStep(4);
});

document.getElementById('logoutLink').addEventListener('click', async (e) => {
    e.preventDefault();
    await fetch(`${API}/logout.php`);
    window.location.href = 'index.html';
});
