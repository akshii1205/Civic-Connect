<?php
require_once __DIR__ . '/../config.php';
require_login('admin');

$stmt = $pdo->query(
    "SELECT u.id, u.name, u.email, u.phone, u.created_at,
            w.ward_name, o.open_ticket_count
     FROM users u
     JOIN officers o ON o.user_id = u.id
     JOIN wards w ON o.ward_id = w.id
     WHERE u.role = 'officer'
     ORDER BY u.created_at DESC"
);
send_json(['officers' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
