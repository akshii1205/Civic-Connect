<?php
require_once __DIR__ . '/../config.php';

$data = json_decode(file_get_contents('php://input'), true);
$email = trim($data['email'] ?? '');
$password = $data['password'] ?? '';

if (!$email || !$password) {
    send_json(['error' => 'Email and password required'], 400);
}

$stmt = $pdo->prepare("SELECT * FROM users WHERE email = ? AND role = 'citizen'");
$stmt->execute([$email]);
$user = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$user || !password_verify($password, $user['password'])) {
    send_json(['error' => 'Invalid email or password'], 401);
}

$_SESSION['user_id'] = $user['id'];
$_SESSION['role'] = $user['role'];
$_SESSION['name'] = $user['name'];

send_json([
    'message' => 'Login successful',
    'user' => [
        'id' => $user['id'],
        'name' => $user['name'],
        'role' => $user['role'],
        'ward_id' => $user['ward_id']
    ]
]);
