// Guards citizen-only pages (report, re-open complaint, my complaints).
// Runs before the rest of the page's scripts: checks for an active
// session and, if there isn't one, bounces the visitor to login.html
// with a redirect param so they land back here after signing in.
(function () {
    const API = 'php/api';
    const page = window.location.pathname.split('/').pop() || 'index.html';

    fetch(`${API}/check_session.php`)
        .then(res => res.json())
        .then(data => {
            if (!data.loggedIn) {
                window.location.replace(`login.html?redirect=${encodeURIComponent(page)}`);
            }
        })
        .catch(() => {
            window.location.replace(`login.html?redirect=${encodeURIComponent(page)}`);
        });
})();
