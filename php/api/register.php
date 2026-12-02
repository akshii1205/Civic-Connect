<?php
require_once __DIR__ . '/../config.php';

$data = json_decode(file_get_contents('php://input'), true);

$name = trim($data['name'] ?? '');
$email = trim($data['email'] ?? '');
$phone = trim($data['phone'] ?? '');
$password = $data['password'] ?? '';
$role = $data['role'] ?? 'citizen'; // citizen by default; officer/admin created manually by admin

if (!$name || !$email || !$password) {
    send_json(['error' => 'Name, email and password are required'], 400);
}

$stmt = $pdo->prepare("SELECT id FROM users WHERE email = ?");
$stmt->execute([$email]);
if ($stmt->fetch()) {
    send_json(['error' => 'Email already registered'], 409);
}

$hash = password_hash($password, PASSWORD_DEFAULT);

$stmt = $pdo->prepare("INSERT INTO users (name, email, phone, password, role) VALUES (?, ?, ?, ?, 'citizen')");
$stmt->execute([$name, $email, $phone, $hash]);

send_json(['message' => 'Registered successfully', 'user_id' => $pdo->lastInsertId()]);
