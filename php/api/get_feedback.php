<?php
require_once __DIR__ . '/../config.php';

require_login('admin');

// Poll results, grouped and counted by topic
$pollStmt = $pdo->query(
    "SELECT topic, COUNT(*) AS count FROM poll_responses GROUP BY topic ORDER BY count DESC"
);
$pollResults = $pollStmt->fetchAll(PDO::FETCH_ASSOC);
$pollTotal = array_sum(array_column($pollResults, 'count'));

// Overall average rating + total feedback count
$avgStmt = $pdo->query("SELECT COUNT(*) AS total, AVG(rating) AS avg_rating FROM general_feedback");
$summary = $avgStmt->fetch(PDO::FETCH_ASSOC);

// Most recent feedback entries with citizen name where available
$feedbackStmt = $pdo->query(
    "SELECT gf.id, gf.rating, gf.comment, gf.created_at, u.name AS citizen_name
     FROM general_feedback gf
     LEFT JOIN users u ON u.id = gf.citizen_id
     ORDER BY gf.created_at DESC
     LIMIT 50"
);
$feedbackEntries = $feedbackStmt->fetchAll(PDO::FETCH_ASSOC);

send_json([
    'poll_results' => $pollResults,
    'poll_total' => (int)$pollTotal,
    'feedback_total' => (int)$summary['total'],
    'average_rating' => $summary['avg_rating'] ? round($summary['avg_rating'], 2) : null,
    'feedback_entries' => $feedbackEntries
]);
