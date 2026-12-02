<?php
require_once __DIR__ . '/../config.php';

$data = json_decode(file_get_contents('php://input'), true);
$email = trim($data['email'] ?? '');
$password = $data['password'] ?? '';

if (!$email || !$password) {
    send_json(['error' => 'Officer email and password are required.'], 400);
}

$stmt = $pdo->prepare("SELECT * FROM users WHERE email = ? AND role = 'officer'");
$stmt->execute([$email]);
$officer = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$officer || !password_verify($password, $officer['password'])) {
    send_json(['error' => 'Access denied. This portal is restricted to assigned municipal officers.'], 403);
}

session_regenerate_id(true);
$_SESSION['user_id'] = $officer['id'];
$_SESSION['role'] = 'officer';
$_SESSION['name'] = $officer['name'];

send_json(['message' => 'Officer access granted.']);
