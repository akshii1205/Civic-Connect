<?php
require_once __DIR__ . '/../config.php';
require_login();

$wards = $pdo->query("SELECT * FROM wards ORDER BY zone, ward_name")->fetchAll(PDO::FETCH_ASSOC);
send_json(['wards' => $wards]);
