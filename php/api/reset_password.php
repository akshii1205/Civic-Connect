<?php
require_once __DIR__ . '/../config.php';

// Step 2 of password reset: exchange a valid token for a new password.
$data = json_decode(file_get_contents('php://input'), true) ?: [];
$token = trim($data['token'] ?? '');
$password = $data['password'] ?? '';

if (!preg_match('/^[0-9a-f]{64}$/', $token)) {
    send_json(['error' => 'This reset link is invalid or has expired. Please request a new one.'], 400);
}
if (strlen($password) < 8) {
    send_json(['error' => 'Password must be at least 8 characters'], 400);
}

$stmt = $pdo->prepare(
    "SELECT pr.id, pr.user_id FROM password_resets pr
     JOIN users u ON u.id = pr.user_id AND u.role = 'citizen'
     WHERE pr.token_hash = ? AND pr.used_at IS NULL AND pr.expires_at > NOW()"
);
$stmt->execute([hash('sha256', $token)]);
$reset = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$reset) {
    send_json(['error' => 'This reset link is invalid or has expired. Please request a new one.'], 400);
}

$pdo->beginTransaction();
try {
    $pdo->prepare("UPDATE users SET password = ? WHERE id = ?")
        ->execute([password_hash($password, PASSWORD_DEFAULT), $reset['user_id']]);
    // Burn this token and any other outstanding ones for the account
    $pdo->prepare("UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL")
        ->execute([$reset['user_id']]);
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    throw $e;
}

send_json(['message' => 'Your password has been updated. You can now sign in.']);
