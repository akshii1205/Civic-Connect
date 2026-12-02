<?php
require_once __DIR__ . '/../config.php';

// Step 1 of password reset (citizen accounts) - no email needed.
// The person proves who they are with the email AND the mobile number on the
// account (the same check the Re-open portal uses). If both match, a short-lived
// single-use reset token is returned to the page, which then shows the
// "new password" step. Wrong details get one generic answer, and repeated
// failures for the same email are locked out for a while.
const RESET_TOKEN_TTL_MINUTES = 15;
const RESET_MAX_TOKENS_PER_HOUR = 5;
const RESET_MAX_FAILURES = 5;
const RESET_LOCKOUT_SECONDS = 900;

$data = json_decode(file_get_contents('php://input'), true) ?: [];
$email = strtolower(trim($data['email'] ?? ''));
$phone_digits = preg_replace('/\D/', '', (string)($data['phone'] ?? ''));

if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    send_json(['error' => 'Please enter a valid email address'], 400);
}
if (strlen($phone_digits) < 10) {
    send_json(['error' => 'Please enter the 10-digit mobile number you registered with'], 400);
}

// ---- failure lockout (file based, so no extra table is needed) ----
$fail_file = sys_get_temp_dir() . '/civic_reset_fail_' . sha1($email);
$fails = ['count' => 0, 'since' => time()];
if (is_file($fail_file) && ($saved = json_decode((string)@file_get_contents($fail_file), true))) {
    $fails = $saved;
}
if (time() - $fails['since'] > RESET_LOCKOUT_SECONDS) {
    $fails = ['count' => 0, 'since' => time()];
}
if ($fails['count'] >= RESET_MAX_FAILURES) {
    $mins = max(1, (int)ceil((RESET_LOCKOUT_SECONDS - (time() - $fails['since'])) / 60));
    send_json(['error' => "Too many failed attempts. Please try again in about $mins minute(s)."], 429);
}

// ---- identity check: email + mobile on record ----
$stmt = $pdo->prepare("SELECT id, phone FROM users WHERE email = ? AND role = 'citizen'");
$stmt->execute([$email]);
$user = $stmt->fetch(PDO::FETCH_ASSOC);

$on_file = $user ? preg_replace('/\D/', '', (string)$user['phone']) : '';
$matches = $user && strlen($on_file) >= 10 && substr($on_file, -10) === substr($phone_digits, -10);

if (!$matches) {
    $fails['count']++;
    @file_put_contents($fail_file, json_encode($fails));
    send_json(['error' => "That email and mobile number don't match a citizen account. Accounts created without a mobile number can't use this method."], 400);
}
@unlink($fail_file);

// ---- issue the token ----
$stmt = $pdo->prepare("SELECT COUNT(*) FROM password_resets WHERE user_id = ? AND created_at > (NOW() - INTERVAL 1 HOUR)");
$stmt->execute([$user['id']]);
if ((int)$stmt->fetchColumn() >= RESET_MAX_TOKENS_PER_HOUR) {
    send_json(['error' => 'Too many reset requests for this account. Please try again later.'], 429);
}

// Only the newest token works. Old ones are retired, not deleted, so the limit above still counts them.
$pdo->prepare("UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL")->execute([$user['id']]);

$token = bin2hex(random_bytes(32));
$pdo->prepare(
    "INSERT INTO password_resets (user_id, token_hash, expires_at)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL " . RESET_TOKEN_TTL_MINUTES . " MINUTE))"
)->execute([$user['id'], hash('sha256', $token)]);

send_json([
    'message' => 'Details verified. Choose a new password within ' . RESET_TOKEN_TTL_MINUTES . ' minutes.',
    'token' => $token
]);
