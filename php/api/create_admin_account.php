<?php
require_once __DIR__ . '/../config.php';
require_login('admin');

$data = json_decode(file_get_contents('php://input'), true);
$name = trim($data['name'] ?? '');
$email = trim($data['email'] ?? '');
$phone = trim($data['phone'] ?? '');
$password = $data['password'] ?? '';

if (!$name || !$email || strlen($password) < 8) {
    send_json(['error' => 'Name, official email, and a password of at least 8 characters are required.'], 400);
}
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    send_json(['error' => 'Enter a valid official email address.'], 400);
}

$exists = $pdo->prepare('SELECT id FROM users WHERE email = ?');
$exists->execute([$email]);
if ($exists->fetch()) {
    send_json(['error' => 'An account already exists with this email address.'], 409);
}

$stmt = $pdo->prepare("INSERT INTO users (name, email, phone, password, role) VALUES (?, ?, ?, ?, 'admin')");
$stmt->execute([$name, $email, $phone, password_hash($password, PASSWORD_DEFAULT)]);
send_json(['message' => 'Municipal administrator account created successfully.']);
