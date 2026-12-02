<?php
require_once __DIR__ . '/../config.php';
require_login('admin');

$data = json_decode(file_get_contents('php://input'), true);
$name = trim($data['name'] ?? '');
$email = trim($data['email'] ?? '');
$phone = trim($data['phone'] ?? '');
$password = $data['password'] ?? '';
$ward_id = $data['ward_id'] ?? null;

if (!$name || !$email || strlen($password) < 8) {
    send_json(['error' => 'Name, official email, and a password of at least 8 characters are required.'], 400);
}
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    send_json(['error' => 'Enter a valid official email address.'], 400);
}
if (!$ward_id) {
    send_json(['error' => 'Assign this officer to a ward.'], 400);
}

$exists = $pdo->prepare('SELECT id FROM users WHERE email = ?');
$exists->execute([$email]);
if ($exists->fetch()) {
    send_json(['error' => 'An account already exists with this email address.'], 409);
}

$ward = $pdo->prepare('SELECT id FROM wards WHERE id = ?');
$ward->execute([$ward_id]);
if (!$ward->fetch()) {
    send_json(['error' => 'Selected ward does not exist.'], 400);
}

$pdo->beginTransaction();
try {
    $stmt = $pdo->prepare(
        "INSERT INTO users (name, email, phone, password, role, ward_id) VALUES (?, ?, ?, ?, 'officer', ?)"
    );
    $stmt->execute([$name, $email, $phone, password_hash($password, PASSWORD_DEFAULT), $ward_id]);
    $user_id = $pdo->lastInsertId();

    $stmt = $pdo->prepare(
        "INSERT INTO officers (user_id, ward_id, open_ticket_count) VALUES (?, ?, 0)"
    );
    $stmt->execute([$user_id, $ward_id]);

    $pdo->commit();
} catch (Exception $e) {
    $pdo->rollBack();
    send_json(['error' => 'Could not create officer account: ' . $e->getMessage()], 500);
}

send_json(['message' => 'Officer account created successfully.']);
