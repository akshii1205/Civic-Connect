<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/assign_officer.php';

require_login('citizen');

$registration_mode = $_POST['registration_mode'] ?? 'normal';
$has_photo = isset($_FILES['photo']) && $_FILES['photo']['error'] === UPLOAD_ERR_OK;
if ($registration_mode === 'image' && !$has_photo) {
    send_json(['error' => 'Image Processing mode requires a photo'], 400);
}
if ($has_photo && $_FILES['photo']['size'] > 10 * 1024 * 1024) {
    send_json(['error' => 'Please upload an image up to 10 MB'], 400);
}
if ($has_photo && @getimagesize($_FILES['photo']['tmp_name']) === false) {
    send_json(['error' => 'Only valid image files can be uploaded'], 400);
}

$ward_id = $_POST['ward_id'] ?? null;
$description = trim($_POST['description'] ?? '');
$problem = trim($_POST['problem'] ?? '') ?: null;
$registration_type = trim($_POST['registration_type'] ?? '') ?: ($registration_mode === 'image' ? 'Image Processing' : 'Normal Registration');
$citizen_id = $_SESSION['user_id'];
$manual_category_id = $_POST['category_id'] ?? null;

// AMC-style additional fields — all optional
$landmark = trim($_POST['landmark'] ?? '') ?: null;
$contact_person_name = trim($_POST['contact_person_name'] ?? '') ?: null;
$contact_person_phone = trim($_POST['contact_person_phone'] ?? '') ?: null;
$complaint_mode = trim($_POST['complaint_mode'] ?? '') ?: 'Online';
$latitude = ($_POST['latitude'] ?? '') !== '' ? $_POST['latitude'] : null;
$longitude = ($_POST['longitude'] ?? '') !== '' ? $_POST['longitude'] : null;

if (!$ward_id) {
    send_json(['error' => 'Ward is required'], 400);
}
if (!$description || !$problem) {
    send_json(['error' => 'Description and problem are required'], 400);
}

$photo_web_path = null;
$target_path = null;
if ($has_photo) {
    $upload_dir = __DIR__ . '/../../uploads/complaints/';
    $ext = pathinfo($_FILES['photo']['name'], PATHINFO_EXTENSION);
    $filename = uniqid('complaint_') . '.' . $ext;
    $target_path = $upload_dir . $filename;

    if (!move_uploaded_file($_FILES['photo']['tmp_name'], $target_path)) {
        send_json(['error' => 'Failed to save uploaded photo'], 500);
    }
    $photo_web_path = 'uploads/complaints/' . $filename;
}

// ============================================================
// MODULE 2: AI Classification Engine
// Only runs in Image Processing mode. A Normal Registration photo
// (if attached) is just saved and linked to the ticket - no AI
// classification or verification gate applies to it, and the
// citizen's manually chosen category is used directly.
// ============================================================
$run_ai = $has_photo && $registration_mode === 'image';

$ai_category_id = null;
$ai_confidence = null;
$ai_low_confidence = null;
$ai_reason = null;
$ai_photo_verified = false;

$ch = $run_ai ? curl_init(ML_SERVICE_URL . '/classify') : null;
if ($run_ai) {
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, ['image' => new CURLFile($target_path)]);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 10);
    $response = curl_exec($ch);
    $curl_error = curl_error($ch);
    curl_close($ch);
} else {
    $response = null;
    $curl_error = '';
}

if ($response) {
    $ai_result = json_decode($response, true);
    $category_name = $ai_result['category'] ?? null;
    $ai_confidence = $ai_result['confidence'] ?? null;
    $ai_low_confidence = $ai_result['low_confidence'] ?? null;
    $ai_reason = $ai_result['reason'] ?? null;
    $ai_photo_verified = (bool)($ai_result['photo_verified'] ?? false);

    if ($category_name && $category_name !== 'Unclassified') {
        $stmt = $pdo->prepare("SELECT id FROM categories WHERE name = ?");
        $stmt->execute([$category_name]);
        $cat = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($cat) $ai_category_id = $cat['id'];
    }
}

if ($run_ai && !$ai_photo_verified) {
    if ($target_path) @unlink($target_path);
    send_json([
        'error' => $ai_reason ?: 'Photo verification failed. Please upload a clear real-world civic issue photo.',
        'photo_verified' => false
    ], 422);
}

// ---------- Decide the final category: manual choice wins ----------
if ($manual_category_id) {
    $category_id = $manual_category_id;
} elseif ($ai_category_id) {
    $category_id = $ai_category_id;
} else {
    // No manual choice AND (either AI wasn't run, or it couldn't confidently
    // classify it). Clean up the orphaned upload and ask for a manual pick.
    if ($target_path) @unlink($target_path);
    send_json([
        'error' => $run_ai
            ? ($ai_reason
                ? "AI couldn't classify this photo ({$ai_reason}) Please pick a category manually and resubmit."
                : "Could not classify image and no category was manually provided. Is the ML service running? " . $curl_error)
            : 'Please pick a category.',
        'low_confidence' => true
    ], 422);
}

// ============================================================
// MODULE 3: Duplicate Detection
//
// (a) Same citizen: an open ticket of theirs in this ward + category is
//     reused, so one person can't create repeat tickets for one issue.
// (b) Different citizens: an open ticket in the same ward + category that
//     is close by (GPS within DUPLICATE_RADIUS_M when both reports carry
//     coordinates, otherwise the same landmark text) is treated as the SAME
//     issue. The new citizen is added as a co-reporter, the ticket's
//     priority_count goes up, and no second ticket is created. Ward +
//     category alone is deliberately NOT enough - two different potholes
//     in one ward must stay separate tickets.
// ============================================================
const DUPLICATE_RADIUS_M = 150;

function distance_metres($lat1, $lng1, $lat2, $lng2) {
    $r = 6371000;
    $dLat = deg2rad($lat2 - $lat1);
    $dLng = deg2rad($lng2 - $lng1);
    $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;
    return 2 * $r * asin(min(1, sqrt($a)));
}

function normalise_landmark($text) {
    $text = strtolower(trim(preg_replace('/\s+/', ' ', (string)$text)));
    return strlen($text) >= 4 ? $text : null;
}

// (a) same citizen
$stmt = $pdo->prepare(
    "SELECT id, status FROM complaints
     WHERE ward_id = ? AND category_id = ? AND citizen_id = ?
     AND status NOT IN ('Resolved','Confirmed')
     ORDER BY created_at DESC LIMIT 1"
);
$stmt->execute([$ward_id, $category_id, $citizen_id]);
$existing = $stmt->fetch(PDO::FETCH_ASSOC);

if ($existing) {
    $complaint_id = $existing['id'];
    if ($target_path) @unlink($target_path);

    log_status($pdo, $complaint_id, $existing['status'] ?? 'Reported', "citizen:$citizen_id", "Duplicate report from same citizen merged in");

    send_json([
        'message' => 'You already have an open complaint for this ward and category — merged into your existing ticket',
        'complaint_id' => $complaint_id,
        'merged' => true
    ]);
}

// (b) different citizen, same place
$stmt = $pdo->prepare(
    "SELECT id, status, latitude, longitude, landmark, priority_count FROM complaints
     WHERE ward_id = ? AND category_id = ? AND citizen_id <> ?
     AND status NOT IN ('Resolved','Confirmed')
     ORDER BY created_at DESC LIMIT 200"
);
$stmt->execute([$ward_id, $category_id, $citizen_id]);
$candidates = $stmt->fetchAll(PDO::FETCH_ASSOC);

$match = null;
$best_distance = null;
$new_landmark = normalise_landmark($landmark);
foreach ($candidates as $cand) {
    if ($latitude !== null && $longitude !== null && $cand['latitude'] !== null && $cand['longitude'] !== null) {
        $d = distance_metres((float)$latitude, (float)$longitude, (float)$cand['latitude'], (float)$cand['longitude']);
        if ($d <= DUPLICATE_RADIUS_M && ($best_distance === null || $d < $best_distance)) {
            $match = $cand;
            $best_distance = $d;
        }
    } elseif ($match === null && $new_landmark !== null && $new_landmark === normalise_landmark($cand['landmark'])) {
        // No usable GPS on one side: fall back to an exact landmark match
        $match = $cand;
    }
}

if ($match) {
    $complaint_id = (int)$match['id'];
    if ($target_path) @unlink($target_path);   // the new photo isn't attached to any ticket

    $pdo->beginTransaction();
    try {
        // Unique (complaint_id, citizen_id) makes a repeat submission a no-op
        $stmt = $pdo->prepare("INSERT IGNORE INTO complaint_co_reporters (complaint_id, citizen_id) VALUES (?, ?)");
        $stmt->execute([$complaint_id, $citizen_id]);
        $newly_added = $stmt->rowCount() === 1;

        if ($newly_added) {
            $pdo->prepare("UPDATE complaints SET priority_count = priority_count + 1 WHERE id = ?")->execute([$complaint_id]);
            $count = (int)$match['priority_count'] + 1;
            // Timeline is visible to the original reporter, so keep it anonymous
            log_status($pdo, $complaint_id, $match['status'], 'system',
                "Another citizen reported the same issue nearby — merged into this ticket (now $count reports)");
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    send_json([
        'message' => 'A matching complaint is already open at this location — your report was added to it and raised its priority',
        'complaint_id' => $complaint_id,
        'merged' => true,
        'merged_with_other_citizen' => true,
        'already_following' => !$newly_added
    ]);
}

// ============================================================
// No duplicate found -> create a new complaint
// ============================================================
$stmt = $pdo->prepare(
    "INSERT INTO complaints (citizen_id, category_id, ward_id, description, problem, registration_type, photo_path, ai_confidence, landmark, contact_person_name, contact_person_phone, complaint_mode, latitude, longitude, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Reported')"
);
$stmt->execute([$citizen_id, $category_id, $ward_id, $description, $problem, $registration_type, $photo_web_path, $ai_confidence, $landmark, $contact_person_name, $contact_person_phone, $complaint_mode, $latitude, $longitude]);
$complaint_id = $pdo->lastInsertId();

log_status($pdo, $complaint_id, 'Reported', "citizen:$citizen_id", "Complaint submitted");

// Move to Verified automatically (in a real system a moderator might check first;
// kept automatic here to keep the pipeline simple for the demo)
$pdo->prepare("UPDATE complaints SET status = 'Verified' WHERE id = ?")->execute([$complaint_id]);
log_status($pdo, $complaint_id, 'Verified', 'system', 'Auto-verified');

// ============================================================
// MODULE 5: Assign to least-loaded officer in this ward
// ============================================================
$officer_id = assign_officer_to_complaint($pdo, $ward_id, $complaint_id);

send_json([
    'message' => 'Complaint submitted successfully',
    'complaint_id' => $complaint_id,
    'category_id' => $category_id,
    'ai_confidence' => $ai_confidence,
    'ai_category_matched_manual' => $manual_category_id && $ai_category_id && ($manual_category_id == $ai_category_id),
    'assigned_officer_id' => $officer_id,
    'merged' => false
]);
