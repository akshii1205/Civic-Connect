<?php
require_once __DIR__ . '/../config.php';

// Public - no login required, matching AMC's public Zone wise Ward List page.
$wards = $pdo->query("SELECT * FROM wards ORDER BY zone, ward_name")->fetchAll(PDO::FETCH_ASSOC);
send_json(['wards' => $wards]);
