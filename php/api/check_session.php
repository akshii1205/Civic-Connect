<?php
require_once __DIR__ . '/../config.php';

// Lightweight check used by the homepage before letting a visitor
// navigate to pages that require login (report.html, my_complaints.html).
if (isset($_SESSION['user_id'])) {
    send_json([
        'loggedIn' => true,
        'role' => $_SESSION['role'],
        'name' => $_SESSION['name']
    ]);
} else {
    send_json(['loggedIn' => false]);
}
