<?php
require_once __DIR__ . '/../config.php';

$data = json_decode(file_get_contents('php://input'), true);
$email = trim($data['email'] ?? '');
$password = $data['password'] ?? '';

if (!$email || !$password) {
    send_json(['error' => 'Official email and password are required.'], 400);
}

$stmt = $pdo->prepare('SELECT * FROM users WHERE email = ? AND role = \'admin\'');
$stmt->execute([$email]);
$admin = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$admin || !password_verify($password, $admin['password'])) {
    send_json(['error' => 'Access denied. This portal is restricted to authorised municipal administrators.'], 403);
}

session_regenerate_id(true);
$_SESSION['user_id'] = $admin['id'];
$_SESSION['role'] = 'admin';
$_SESSION['name'] = $admin['name'];
send_json(['message' => 'Municipal access granted.']);
