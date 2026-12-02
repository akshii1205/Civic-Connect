<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/sla_escalation.php';
require_login();

// Officers hitting their dashboard is a natural moment to sweep for
// SLA breaches on a no-cron setup (throttled, so it costs almost nothing).
if ($_SESSION['role'] === 'officer') {
    maybe_run_sla_escalation($pdo);
}

$sql = "SELECT c.*, cat.name AS category_name, cat.sla_days, w.ward_name, w.zone, w.lat, w.lng, u.name AS citizen_name, au.name AS assigned_officer_name
        FROM complaints c
        JOIN categories cat ON c.category_id = cat.id
        JOIN wards w ON c.ward_id = w.id
        JOIN users u ON c.citizen_id = u.id
        LEFT JOIN officers ao ON c.assigned_officer_id = ao.id
        LEFT JOIN users au ON ao.user_id = au.id
        WHERE 1=1";
$params = [];

// Citizens see their own complaints, plus tickets they were merged into as a co-reporter
if ($_SESSION['role'] === 'citizen') {
    $sql .= " AND (c.citizen_id = ? OR EXISTS (
                SELECT 1 FROM complaint_co_reporters cr WHERE cr.complaint_id = c.id AND cr.citizen_id = ?))";
    $params[] = $_SESSION['user_id'];
    $params[] = $_SESSION['user_id'];
}

// Officers only see complaints assigned to them
if ($_SESSION['role'] === 'officer') {
    $stmt = $pdo->prepare("SELECT id FROM officers WHERE user_id = ?");
    $stmt->execute([$_SESSION['user_id']]);
    $officer = $stmt->fetch(PDO::FETCH_ASSOC);
    $sql .= " AND c.assigned_officer_id = ?";
    $params[] = $officer['id'] ?? 0;
}

// Optional filters (used by admin dashboard)
if (!empty($_GET['status'])) {
    $sql .= " AND c.status = ?";
    $params[] = $_GET['status'];
}
if (!empty($_GET['ward_id'])) {
    $sql .= " AND c.ward_id = ?";
    $params[] = $_GET['ward_id'];
}
if (!empty($_GET['category_id'])) {
    $sql .= " AND c.category_id = ?";
    $params[] = $_GET['category_id'];
}

$sql .= " ORDER BY c.priority_count DESC, c.created_at DESC";

$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$complaints = $stmt->fetchAll(PDO::FETCH_ASSOC);

// For a co-reporter the ticket belongs to someone else: flag it and hide
// the original reporter's personal details.
if ($_SESSION['role'] === 'citizen') {
    foreach ($complaints as &$row) {
        $row['is_co_reporter'] = (int)$row['citizen_id'] !== (int)$_SESSION['user_id'];
        if ($row['is_co_reporter']) {
            $row['citizen_name'] = 'Another citizen';
            $row['contact_person_name'] = null;
            $row['contact_person_phone'] = null;
        }
    }
    unset($row);
}

send_json(['complaints' => $complaints]);
