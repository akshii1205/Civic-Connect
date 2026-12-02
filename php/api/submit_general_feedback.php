<?php
require_once __DIR__ . '/../config.php';

// Public - general platform feedback, separate from per-complaint
// resolution ratings (see feedback.php for that flow).
$data = json_decode(file_get_contents('php://input'), true) ?: [];
$rating = (int)($data['rating'] ?? 0);
$comment = trim($data['comment'] ?? '') ?: null;

if ($rating < 1 || $rating > 5) send_json(['error' => 'Please select a star rating'], 400);

$citizen_id = $_SESSION['user_id'] ?? null;

$stmt = $pdo->prepare("INSERT INTO general_feedback (rating, comment, citizen_id) VALUES (?, ?, ?)");
$stmt->execute([$rating, $comment, $citizen_id]);

send_json(['message' => 'Thanks for the feedback!']);
