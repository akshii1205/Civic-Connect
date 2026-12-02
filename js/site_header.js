// Interactive header: transparent/blended at the top of the page,
// solidifies into a white bar with a shadow once the user scrolls.
(function () {
    const header = document.querySelector('.site-header');
    if (!header) return;

    // Login pages originally carried a shortened, differently aligned header.
    // Give them the same complete citizen navigation as the home page.
    const existingPills = header.querySelectorAll('.nav-pill');
    if (existingPills.length === 1) {
        header.innerHTML = `<nav class="topnav"><a href="index.html" class="brand"><span class="brand-mark"><i class="ti ti-home"></i></span><span>Civic Connect<small>Issue reporting</small></span></a><div class="nav-pill-group"><span class="nav-pill-indicator"></span><a href="index.html" class="nav-pill active">Home</a><a href="report.html" class="nav-pill">Complaint registration</a><a href="reopen_complaint.html" class="nav-pill">Re-open complaint</a><a href="my_complaints.html" class="nav-pill">Complaint status</a><a href="support.html" class="nav-pill">Support</a></div><div class="header-actions"><div class="login-dropdown"><button type="button" class="btn-signin login-dropdown-toggle" id="loginDropdownToggle">Sign in <i class="ti ti-chevron-down"></i></button><div class="login-dropdown-menu" id="loginDropdownMenu"><a href="login.html"><span class="ldm-icon citizen"><i class="ti ti-user"></i></span><span><b>Citizen Login</b><small>Report and track your complaints</small></span></a><a href="officer_login.html"><span class="ldm-icon officer"><i class="ti ti-tool"></i></span><span><b>Officer Login</b><small>Manage your ward's queue</small></span></a><a href="admin_login.html"><span class="ldm-icon admin"><i class="ti ti-shield-lock"></i></span><span><b>Admin Login</b><small>Corporation dashboard access</small></span></a></div></div></div></nav>`;
    }
    function onScroll() {
        if (window.scrollY > 12) header.classList.add('scrolled');
        else header.classList.remove('scrolled');
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
})();

['js/site_footer.js', 'js/weather.js', 'js/auth_ui.js'].forEach(src => {
    if (src === 'js/auth_ui.js' && !document.body.classList.contains('auth-page')) return;
    if (src === 'js/weather.js' && document.body.hasAttribute('data-no-weather')) return;
    if (document.querySelector(`script[src*="${src}"]`)) return;
    const script = document.createElement('script');
    script.src = src;
    document.body.appendChild(script);
});

if (!document.querySelector('script[src*="weather.js"]') && !document.body.hasAttribute('data-no-weather')) {
    const weatherScript = document.createElement('script');
    weatherScript.src = 'js/weather.js';
    document.body.appendChild(weatherScript);
}

if (!document.querySelector('script[src*="auth_modal.js"]')) {
    const authModalScript = document.createElement('script');
    authModalScript.src = 'js/auth_modal.js';
    document.body.appendChild(authModalScript);
}

// Sliding nav indicator — glides between pills the way iOS Camera's
// mode switcher glides between Photo/Video, instead of just swapping
// a background class instantly.
(function () {
    const group = document.querySelector('.nav-pill-group');
    if (!group) return;
    const indicator = group.querySelector('.nav-pill-indicator');
    const pills = Array.from(group.querySelectorAll('.nav-pill'));
    if (!indicator || pills.length === 0) return;

    function moveIndicatorTo(pill) {
        if (!pill) return;
        indicator.style.width = `${pill.offsetWidth}px`;
        indicator.style.transform = `translateX(${pill.offsetLeft - 4}px)`;
    }

    function activePill() {
        return group.querySelector('.nav-pill.active') || pills[0];
    }

    // Position instantly on load (no animation for the first paint),
    // then allow transitions for all subsequent moves.
    moveIndicatorTo(activePill());
    requestAnimationFrame(() => group.classList.add('ready'));

    pills.forEach(pill => {
        pill.addEventListener('mouseenter', () => moveIndicatorTo(pill));
    });
    group.addEventListener('mouseleave', () => moveIndicatorTo(activePill()));

    window.addEventListener('resize', () => moveIndicatorTo(
        group.querySelector('.nav-pill:hover') || activePill()
    ));
})();

// Consolidated login dropdown (Citizen / Officer / Admin)
(function () {
    const dropdown = document.querySelector('.login-dropdown');
    const toggle = document.getElementById('loginDropdownToggle');
    if (!dropdown || !toggle) return;

    toggle.addEventListener('click', (e) => {
        e.stopPropagation();
        dropdown.classList.toggle('open');
    });
    document.addEventListener('click', (e) => {
        if (!dropdown.contains(e.target)) dropdown.classList.remove('open');
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') dropdown.classList.remove('open');
    });
})();
