<?php
require_once __DIR__ . '/../config.php';

require_login('citizen');

// Used by the "Process with AI" button on the report form. Classifies
// the photo and returns a suggestion for the citizen to confirm or
// override in the next step - does NOT create a complaint or
// permanently store the photo.

if (!isset($_FILES['photo'])) {
    send_json(['error' => 'Photo is required'], 400);
}

$tmp_path = $_FILES['photo']['tmp_name'];

$ch = curl_init(ML_SERVICE_URL . '/classify');
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, ['image' => new CURLFile($tmp_path)]);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_TIMEOUT, 10);
$response = curl_exec($ch);
$curl_error = curl_error($ch);
curl_close($ch);

if (!$response) {
    send_json(['error' => 'Could not reach the AI service: ' . $curl_error], 502);
}

$ai_result = json_decode($response, true);
$category_name = $ai_result['category'] ?? null;
$confidence = $ai_result['confidence'] ?? null;
$low_confidence = $ai_result['low_confidence'] ?? true;
$reason = $ai_result['reason'] ?? null;
$photo_verified = (bool)($ai_result['photo_verified'] ?? false);
$no_civic_issue = (bool)($ai_result['no_civic_issue'] ?? false);

$category_id = null;
if ($category_name && $category_name !== 'Unclassified') {
    $stmt = $pdo->prepare("SELECT id FROM categories WHERE name = ?");
    $stmt->execute([$category_name]);
    $cat = $stmt->fetch(PDO::FETCH_ASSOC);
    if ($cat) $category_id = $cat['id'];
}

send_json([
    'category' => $category_name,
    'category_id' => $category_id,
    'confidence' => $confidence,
    'low_confidence' => $low_confidence,
    'reason' => $reason,
    'photo_verified' => $photo_verified,
    'no_civic_issue' => $no_civic_issue,
    'verification_reason' => $ai_result['verification_reason'] ?? $reason
]);
