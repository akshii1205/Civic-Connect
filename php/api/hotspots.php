<?php
// ============================================================
// MODULE 4: Predictive Maintenance Engine
// Aggregates complaints by ward + category over the last N months
// to flag recurring-issue "hotspot" wards.
// Simple rule: 3+ complaints of the same category in a ward within
// the lookback window = hotspot.
// ============================================================
require_once __DIR__ . '/../config.php';
require_login();

$months = $_GET['months'] ?? 6;
$threshold = $_GET['threshold'] ?? 3;

$sql = "SELECT w.id AS ward_id, w.ward_name, w.zone, w.lat, w.lng,
               cat.id AS category_id, cat.name AS category_name,
               COUNT(*) AS complaint_count
        FROM complaints c
        JOIN wards w ON c.ward_id = w.id
        JOIN categories cat ON c.category_id = cat.id
        WHERE c.created_at >= DATE_SUB(NOW(), INTERVAL ? MONTH)
        GROUP BY w.id, cat.id
        HAVING complaint_count >= ?
        ORDER BY complaint_count DESC";

$stmt = $pdo->prepare($sql);
$stmt->execute([$months, $threshold]);
$hotspots = $stmt->fetchAll(PDO::FETCH_ASSOC);

// All wards that have at least one complaint in the window, regardless of
// whether they cross the hotspot threshold above. Lets the map show every
// reported complaint's location, not just statistically recurring ones.
$sql_all = "SELECT w.id AS ward_id, w.ward_name, w.zone, w.lat, w.lng,
                   COUNT(*) AS complaint_count
            FROM complaints c
            JOIN wards w ON c.ward_id = w.id
            WHERE c.created_at >= DATE_SUB(NOW(), INTERVAL ? MONTH)
            GROUP BY w.id
            ORDER BY complaint_count DESC";

$stmt_all = $pdo->prepare($sql_all);
$stmt_all->execute([$months]);
$ward_activity = $stmt_all->fetchAll(PDO::FETCH_ASSOC);

send_json(['hotspots' => $hotspots, 'ward_activity' => $ward_activity]);
