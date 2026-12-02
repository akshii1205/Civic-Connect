<?php
require_once __DIR__ . '/../config.php';
require_login('admin');

$stmt = $pdo->query("SELECT id, name, email, created_at FROM users WHERE role = 'admin' ORDER BY created_at DESC");
send_json(['accounts' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
