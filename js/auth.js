const API = 'php/api';

// Guard the "Report a complaint" and "View my complaints" buttons on the
// homepage: check for an active session first. If there isn't one, send
// the visitor to the login page with a redirect param so they land back
// on the page they originally wanted after signing in.
async function guardedNavigate(e, destinationPage) {
    e.preventDefault();
    try {
        const res = await fetch(`${API}/check_session.php`);
        const data = await res.json();
        if (data.loggedIn) {
            window.location.href = destinationPage;
        } else {
            if (window.openAuthModal) window.openAuthModal('citizen', destinationPage);
            else window.location.href = `login.html?redirect=${encodeURIComponent(destinationPage)}`;
        }
    } catch (err) {
        // If the check itself fails, fail safe and send them to log in.
        if (window.openAuthModal) window.openAuthModal('citizen', destinationPage);
        else window.location.href = `login.html?redirect=${encodeURIComponent(destinationPage)}`;
    }
}

const reportBtn = document.getElementById('reportBtn');
const viewComplaintsBtn = document.getElementById('viewComplaintsBtn');
if (reportBtn) reportBtn.addEventListener('click', (e) => guardedNavigate(e, 'report.html'));
if (viewComplaintsBtn) viewComplaintsBtn.addEventListener('click', (e) => guardedNavigate(e, 'my_complaints.html'));
