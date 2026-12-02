<?php
require_once __DIR__ . '/../config.php';
require_login();

$id = $_GET['id'] ?? null;
if (!$id) send_json(['error' => 'Complaint id required'], 400);

$stmt = $pdo->prepare(
    "SELECT c.*, cat.name AS category_name, cat.sla_days, w.ward_name, w.zone, u.name AS citizen_name, au.name AS assigned_officer_name
     FROM complaints c
     JOIN categories cat ON c.category_id = cat.id
     JOIN wards w ON c.ward_id = w.id
     JOIN users u ON c.citizen_id = u.id
     LEFT JOIN officers ao ON c.assigned_officer_id = ao.id
     LEFT JOIN users au ON ao.user_id = au.id
     WHERE c.id = ?"
);
$stmt->execute([$id]);
$complaint = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$complaint) send_json(['error' => 'Not found'], 404);

// Citizens may view details/timeline for their own complaints, or for a
// ticket they were merged into as a co-reporter (with the owner's details hidden).
if ($_SESSION['role'] === 'citizen') {
    $is_owner = (int)$complaint['citizen_id'] === (int)$_SESSION['user_id'];
    $is_co_reporter = false;
    if (!$is_owner) {
        $stmt = $pdo->prepare("SELECT 1 FROM complaint_co_reporters WHERE complaint_id = ? AND citizen_id = ?");
        $stmt->execute([$id, $_SESSION['user_id']]);
        $is_co_reporter = (bool)$stmt->fetchColumn();
    }
    if (!$is_owner && !$is_co_reporter) {
        send_json(['error' => 'You are not authorized to view this complaint'], 403);
    }
    $complaint['is_co_reporter'] = $is_co_reporter;
    if ($is_co_reporter) {
        $complaint['citizen_name'] = 'Another citizen';
        $complaint['contact_person_name'] = null;
        $complaint['contact_person_phone'] = null;
    }
}

// Officers may view details/timeline only for complaints assigned to them.
if ($_SESSION['role'] === 'officer') {
    $stmt = $pdo->prepare("SELECT id FROM officers WHERE user_id = ?");
    $stmt->execute([$_SESSION['user_id']]);
    $officer = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$officer || (int)$complaint['assigned_officer_id'] !== (int)$officer['id']) {
        send_json(['error' => 'You are not authorized to view this complaint'], 403);
    }
}

// MODULE 6: Digital Twin Timeline
$stmt = $pdo->prepare("SELECT * FROM complaint_status_log WHERE complaint_id = ? ORDER BY created_at ASC");
$stmt->execute([$id]);
$timeline = $stmt->fetchAll(PDO::FETCH_ASSOC);

send_json(['complaint' => $complaint, 'timeline' => $timeline]);
