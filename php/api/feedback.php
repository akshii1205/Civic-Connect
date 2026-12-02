<?php
require_once __DIR__ . '/../config.php';
require_login('citizen');

$data = json_decode(file_get_contents('php://input'), true) ?: [];
$complaint_id = (int)($data['complaint_id'] ?? 0);
$rating = (int)($data['rating'] ?? 0);
$comment = trim($data['comment'] ?? '') ?: null;

if (!$complaint_id || $rating < 1 || $rating > 5) send_json(['error' => 'A valid complaint and rating are required'], 400);

// The owner and anyone merged in as a co-reporter can rate the resolution
$stmt = $pdo->prepare(
    "SELECT c.id FROM complaints c
     WHERE c.id = ? AND c.status IN ('Resolved','Confirmed')
       AND (c.citizen_id = ? OR EXISTS (
            SELECT 1 FROM complaint_co_reporters cr WHERE cr.complaint_id = c.id AND cr.citizen_id = ?))"
);
$stmt->execute([$complaint_id, $_SESSION['user_id'], $_SESSION['user_id']]);
if (!$stmt->fetch()) send_json(['error' => 'Feedback is only available after resolution'], 403);

$stmt = $pdo->prepare("INSERT INTO complaint_feedback (complaint_id, citizen_id, rating, comment) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE rating = VALUES(rating), comment = VALUES(comment)");
$stmt->execute([$complaint_id, $_SESSION['user_id'], $rating, $comment]);
send_json(['message' => 'Feedback saved successfully']);
