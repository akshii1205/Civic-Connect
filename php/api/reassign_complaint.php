<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/assign_officer.php';

// Officer-initiated reassignment for tickets they can't move forward
// (wrong skill set, waiting on equipment, on leave, ...).
//   GET  ?complaint_id=N  -> colleagues the ticket can be handed to
//   POST complaint_id, reason, [target_officer_id]
//        no target given -> handed to the least-loaded other officer
require_login('officer');

const REASSIGNABLE_STATUSES = ['Assigned', 'In Progress', 'Flagged', 'Reopened'];

$data = $_SERVER['REQUEST_METHOD'] === 'POST'
    ? (json_decode(file_get_contents('php://input'), true) ?: $_POST)
    : $_GET;
$complaint_id = (int)($data['complaint_id'] ?? 0);
if (!$complaint_id) send_json(['error' => 'complaint_id is required'], 400);

$stmt = $pdo->prepare("SELECT id FROM officers WHERE user_id = ?");
$stmt->execute([$_SESSION['user_id']]);
$me = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$me) send_json(['error' => 'Officer profile not found'], 403);

$stmt = $pdo->prepare("SELECT id, ward_id, status, assigned_officer_id FROM complaints WHERE id = ?");
$stmt->execute([$complaint_id]);
$complaint = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$complaint) send_json(['error' => 'Complaint not found'], 404);
if ((int)$complaint['assigned_officer_id'] !== (int)$me['id']) {
    send_json(['error' => 'This complaint is not assigned to you'], 403);
}
if (!in_array($complaint['status'], REASSIGNABLE_STATUSES, true)) {
    send_json(['error' => "A complaint that is \"{$complaint['status']}\" can't be reassigned"], 409);
}

// ---- GET: list eligible colleagues (same ward) ----
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    $stmt = $pdo->prepare(
        "SELECT o.id, u.name, o.open_ticket_count
         FROM officers o JOIN users u ON u.id = o.user_id
         WHERE o.ward_id = ? AND o.id <> ?
         ORDER BY o.open_ticket_count ASC, u.name ASC"
    );
    $stmt->execute([$complaint['ward_id'], $me['id']]);
    send_json(['officers' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
}

// ---- POST: perform the handover ----
$reason = trim($data['reason'] ?? '');
$len = function_exists('mb_strlen') ? mb_strlen($reason) : strlen($reason);
if ($len < 10) {
    send_json(['error' => 'Please give a reason of at least 10 characters so the next officer has context'], 400);
}
$reason = function_exists('mb_substr') ? mb_substr($reason, 0, 300) : substr($reason, 0, 300);

$target_id = (int)($data['target_officer_id'] ?? 0);
if ($target_id) {
    $stmt = $pdo->prepare("SELECT id FROM officers WHERE id = ? AND ward_id = ? AND id <> ?");
    $stmt->execute([$target_id, $complaint['ward_id'], $me['id']]);
    if (!$stmt->fetch()) {
        send_json(['error' => 'That officer isn\'t available for this ward'], 400);
    }
} else {
    // Ward colleagues only: an officer handing work over by hand shouldn't push it into another ward
    $alt = find_alternate_officer($pdo, $complaint['ward_id'], $me['id'], false);
    if (!$alt) {
        send_json(['error' => 'No other officer is registered for this ward. Ask an administrator to add one.'], 409);
    }
    $target_id = (int)$alt['id'];
}

$ok = reassign_complaint_to_officer($pdo, $complaint_id, $target_id, 'officer:' . $_SESSION['user_id'], $reason);
if (!$ok) send_json(['error' => 'Reassignment failed'], 500);

$stmt = $pdo->prepare("SELECT u.name FROM officers o JOIN users u ON u.id = o.user_id WHERE o.id = ?");
$stmt->execute([$target_id]);
send_json([
    'message' => 'Complaint handed over to ' . $stmt->fetchColumn(),
    'new_officer_id' => $target_id
]);
