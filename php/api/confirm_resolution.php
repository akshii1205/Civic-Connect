<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/assign_officer.php';

require_login('citizen');

$data = json_decode(file_get_contents('php://input'), true);
$complaint_id = $data['complaint_id'] ?? null;
$action = $data['action'] ?? null; // 'confirm' or 'reopen'
$reason = trim($data['reason'] ?? '');

if (!$complaint_id || !$action) send_json(['error' => 'complaint_id and action required'], 400);

$stmt = $pdo->prepare("SELECT * FROM complaints WHERE id = ? AND citizen_id = ?");
$stmt->execute([$complaint_id, $_SESSION['user_id']]);
$complaint = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$complaint) send_json(['error' => 'Complaint not found'], 404);

if ($action === 'confirm') {
    $pdo->prepare("UPDATE complaints SET status = 'Confirmed' WHERE id = ?")->execute([$complaint_id]);
    log_status($pdo, $complaint_id, 'Confirmed', 'citizen:' . $_SESSION['user_id'], 'Citizen confirmed the fix');
    send_json(['message' => 'Thanks for confirming!']);
}

if ($action === 'reopen') {
    $pdo->prepare("UPDATE complaints SET status = 'Reopened' WHERE id = ?")->execute([$complaint_id]);
    log_status($pdo, $complaint_id, 'Reopened', 'citizen:' . $_SESSION['user_id'], $reason ?: 'Citizen disputed the resolution');

    // Re-assign to officer's workload
    if ($complaint['assigned_officer_id']) {
        $pdo->prepare("UPDATE officers SET open_ticket_count = open_ticket_count + 1 WHERE id = ?")
            ->execute([$complaint['assigned_officer_id']]);
    }
    send_json(['message' => 'Complaint reopened, officer notified']);
}

send_json(['error' => 'Invalid action'], 400);
