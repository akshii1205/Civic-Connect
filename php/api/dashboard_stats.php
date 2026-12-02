<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/sla_escalation.php';

require_login('admin');

// Sweep for SLA breaches before reporting numbers (throttled; see sla_escalation.php)
maybe_run_sla_escalation($pdo);

// Officer workload view
$stmt = $pdo->query(
    "SELECT o.id, u.name AS officer_name, w.ward_name, o.open_ticket_count
     FROM officers o
     JOIN users u ON o.user_id = u.id
     JOIN wards w ON o.ward_id = w.id
     ORDER BY o.open_ticket_count DESC"
);
$officer_workload = $stmt->fetchAll(PDO::FETCH_ASSOC);

// Ward-wise accountability: avg resolution time + resolution rate
$stmt = $pdo->query(
    "SELECT w.ward_name,
            COUNT(*) AS total_complaints,
            SUM(CASE WHEN c.status IN ('Resolved','Confirmed') THEN 1 ELSE 0 END) AS resolved_count,
            ROUND(AVG(CASE WHEN c.status IN ('Resolved','Confirmed')
                THEN TIMESTAMPDIFF(HOUR, c.created_at, c.updated_at) END), 1) AS avg_resolution_hours
     FROM complaints c
     JOIN wards w ON c.ward_id = w.id
     GROUP BY w.id
     ORDER BY resolved_count DESC"
);
$ward_stats = $stmt->fetchAll(PDO::FETCH_ASSOC);

$stmt = $pdo->query(
    "SELECT COUNT(*)
     FROM complaints c
     JOIN categories cat ON c.category_id = cat.id
     WHERE c.status NOT IN ('Resolved','Confirmed')
       AND TIMESTAMPDIFF(DAY, c.created_at, NOW()) > cat.sla_days"
);
$sla_at_risk = (int)$stmt->fetchColumn();

$escalated_count = (int)$pdo->query(
    "SELECT COUNT(*) FROM complaints WHERE sla_escalation_level > 0 AND status NOT IN ('Resolved','Confirmed')"
)->fetchColumn();

$stmt = $pdo->query(
    "SELECT cat.name AS category_name, COUNT(*) AS complaint_count
     FROM complaints c
     JOIN categories cat ON c.category_id = cat.id
     GROUP BY cat.id
     ORDER BY complaint_count DESC
     LIMIT 8"
);
$category_stats = $stmt->fetchAll(PDO::FETCH_ASSOC);

send_json(['officer_workload' => $officer_workload, 'ward_stats' => $ward_stats, 'sla_at_risk' => $sla_at_risk, 'escalated_count' => $escalated_count, 'category_stats' => $category_stats]);
