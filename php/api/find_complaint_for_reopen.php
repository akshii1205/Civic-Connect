<?php
require_once __DIR__ . '/../config.php';

// Public - no login required, matching AMC's Re-Open Portal "Identify" step.
// Verification happens via ticket ID + the mobile number on record, not a session.

$data = json_decode(file_get_contents('php://input'), true) ?: [];
$ticket_id = trim($data['ticket_id'] ?? '');
$mobile = trim($data['mobile'] ?? '');

$ticket_id = ltrim($ticket_id, '#');
$ticket_id = (int) preg_replace('/\D/', '', $ticket_id);

if (!$ticket_id || !$mobile) {
    send_json(['error' => 'Please provide both the token/complaint number and the mobile number used to report it.'], 400);
}

$stmt = $pdo->prepare(
    "SELECT c.id, c.status, c.description, c.created_at, c.updated_at, c.contact_person_phone,
            cat.name AS category_name, w.ward_name, w.zone, u.name AS citizen_name, u.phone AS citizen_phone
     FROM complaints c
     JOIN categories cat ON cat.id = c.category_id
     JOIN wards w ON w.id = c.ward_id
     JOIN users u ON u.id = c.citizen_id
     WHERE c.id = ?"
);
$stmt->execute([$ticket_id]);
$complaint = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$complaint) {
    send_json(['error' => 'No complaint found with that token/complaint number.'], 404);
}

$mobile_digits = preg_replace('/\D/', '', $mobile);
$matches_citizen = $complaint['citizen_phone'] && str_contains($complaint['citizen_phone'], substr($mobile_digits, -10));
$matches_contact = $complaint['contact_person_phone'] && str_contains($complaint['contact_person_phone'], substr($mobile_digits, -10));

if (!$matches_citizen && !$matches_contact) {
    send_json(['error' => 'The mobile number does not match our records for this complaint.'], 403);
}

if (!in_array($complaint['status'], ['Resolved', 'Confirmed'])) {
    send_json([
        'error' => "This complaint is currently \"{$complaint['status']}\" and is still active — only Resolved or Confirmed complaints can be re-opened.",
        'current_status' => $complaint['status']
    ], 409);
}

send_json([
    'ticket_id' => $complaint['id'],
    'category' => $complaint['category_name'],
    'ward' => $complaint['ward_name'] . ', ' . $complaint['zone'],
    'description' => $complaint['description'],
    'status' => $complaint['status'],
    'reported_on' => $complaint['created_at'],
    'resolved_on' => $complaint['updated_at'],
]);
