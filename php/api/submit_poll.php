<?php
require_once __DIR__ . '/../config.php';

// Public - no login required, matching AMC's open Poll Feedback page.
$data = json_decode(file_get_contents('php://input'), true) ?: [];
$topic = trim($data['topic'] ?? '');

if (!$topic) send_json(['error' => 'Please select a topic'], 400);

$citizen_id = $_SESSION['user_id'] ?? null;

$stmt = $pdo->prepare("INSERT INTO poll_responses (topic, citizen_id) VALUES (?, ?)");
$stmt->execute([$topic, $citizen_id]);

send_json(['message' => 'Thanks for your response!']);
