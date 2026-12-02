const API = 'php/api';

let allWards = [];
let allZones = [];

async function loadWardList() {
    const tabsEl = document.getElementById('zoneTabs');
    const sectionsEl = document.getElementById('zoneSections');

    let res, data;
    try {
        res = await fetch(`${API}/get_wards_public.php`);
        data = await res.json();
    } catch (err) {
        sectionsEl.innerHTML = '<p style="color:var(--muted); font-size:13px;">Couldn\'t load ward data. Please try again.</p>';
        return;
    }
    if (!res.ok) {
        sectionsEl.innerHTML = `<p style="color:var(--muted); font-size:13px;">${data.error || 'Couldn\'t load ward data.'}</p>`;
        return;
    }

    allWards = data.wards;
    allZones = [...new Set(allWards.map(w => w.zone))];

    document.getElementById('totalZonesStat').textContent = allZones.length;
    document.getElementById('totalWardsStat').textContent = allWards.length;

    renderWardList('');

    const searchInput = document.getElementById('wardSearchInput');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => renderWardList(e.target.value));
    }
}

function renderWardList(query) {
    const tabsEl = document.getElementById('zoneTabs');
    const sectionsEl = document.getElementById('zoneSections');
    const noResultsEl = document.getElementById('wardNoResults');

    const q = (query || '').trim().toLowerCase();

    // A zone matches if its own name matches, or any ward inside it matches.
    const zones = allZones.filter(zone => {
        if (zone.toLowerCase().includes(q)) return true;
        return allWards.some(w => w.zone === zone && w.ward_name.toLowerCase().includes(q));
    });

    if (q && zones.length === 0) {
        tabsEl.innerHTML = '';
        sectionsEl.innerHTML = '';
        if (noResultsEl) noResultsEl.style.display = '';
        return;
    }
    if (noResultsEl) noResultsEl.style.display = 'none';

    tabsEl.innerHTML = zones.map(z => `<a href="#zone-${slug(z)}" class="wardlist-tab">${z}</a>`).join('');

    sectionsEl.innerHTML = zones.map((zone, i) => {
        // If the zone name itself matches the query, show all its wards;
        // otherwise show only the wards within it that match.
        const zoneNameMatches = zone.toLowerCase().includes(q);
        const zoneWards = allWards.filter(w => w.zone === zone && (zoneNameMatches || w.ward_name.toLowerCase().includes(q)));
        return `
        <section class="wardlist-zone-section" id="zone-${slug(zone)}">
            <div class="wardlist-zone-head">
                <span class="wardlist-zone-num">${String(i + 1).padStart(2, '0')}</span>
                <div><h2>${zone}</h2><small>${zoneWards.length} WARD${zoneWards.length === 1 ? '' : 'S'} MAPPED</small></div>
            </div>
            <div class="wardlist-ward-grid">
                ${zoneWards.map(w => `
                    <div class="wardlist-ward-card">
                        <span class="wardlist-ward-icon"><i class="ti ti-building-community"></i></span>
                        <div><b>${w.ward_name}</b><small>Ward office, ${w.ward_name}, ${zone} Zone</small></div>
                    </div>
                `).join('')}
            </div>
        </section>`;
    }).join('');
}

function slug(text) {
    return text.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

loadWardList();
