<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/assign_officer.php';

$data = json_decode(file_get_contents('php://input'), true) ?: [];
$ticket_id = (int)($data['ticket_id'] ?? 0);
$mobile = trim($data['mobile'] ?? '');
$reason = trim($data['reason'] ?? '');

if (!$ticket_id || !$mobile || !$reason) {
    send_json(['error' => 'Ticket, mobile number, and a reason for re-opening are all required.'], 400);
}

// Re-verify ownership server-side (never trust the client's earlier "find" step alone)
$stmt = $pdo->prepare(
    "SELECT c.id, c.status, c.ward_id, c.contact_person_phone, u.phone AS citizen_phone
     FROM complaints c JOIN users u ON u.id = c.citizen_id WHERE c.id = ?"
);
$stmt->execute([$ticket_id]);
$complaint = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$complaint) send_json(['error' => 'Complaint not found.'], 404);

$mobile_digits = preg_replace('/\D/', '', $mobile);
$matches_citizen = $complaint['citizen_phone'] && str_contains($complaint['citizen_phone'], substr($mobile_digits, -10));
$matches_contact = $complaint['contact_person_phone'] && str_contains($complaint['contact_person_phone'], substr($mobile_digits, -10));
if (!$matches_citizen && !$matches_contact) {
    send_json(['error' => 'The mobile number does not match our records for this complaint.'], 403);
}

if (!in_array($complaint['status'], ['Resolved', 'Confirmed'])) {
    send_json(['error' => 'This complaint is already active and cannot be re-opened again.'], 409);
}

$pdo->prepare("UPDATE complaints SET status = 'Reopened' WHERE id = ?")->execute([$ticket_id]);
log_status($pdo, $ticket_id, 'Reopened', 'citizen (re-open portal)', $reason);

// Re-assign to the least-loaded officer in the ward, same as a fresh complaint
$officer_id = assign_officer_to_complaint($pdo, $complaint['ward_id'], $ticket_id);

send_json([
    'message' => 'Your complaint has been re-opened and escalated to the ward team.',
    'ticket_id' => $ticket_id,
    'assigned_officer_id' => $officer_id
]);
