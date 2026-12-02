<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/assign_officer.php';
require_once __DIR__ . '/../includes/notify.php';

require_login('officer');

$complaint_id = $_POST['complaint_id'] ?? null;
$new_status = $_POST['status'] ?? null; // e.g. 'In Progress' or 'Resolved'

if (!$complaint_id || !$new_status) {
    send_json(['error' => 'complaint_id and status are required'], 400);
}

$stmt = $pdo->prepare("SELECT * FROM complaints WHERE id = ?");
$stmt->execute([$complaint_id]);
$complaint = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$complaint) send_json(['error' => 'Complaint not found'], 404);

// An officer may only act on tickets currently assigned to them
$stmt = $pdo->prepare("SELECT id FROM officers WHERE user_id = ?");
$stmt->execute([$_SESSION['user_id']]);
$me = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$me || (int)$complaint['assigned_officer_id'] !== (int)$me['id']) {
    send_json(['error' => 'This complaint is not assigned to you'], 403);
}

// ---------- Simple "In Progress" update, no photo needed ----------
if ($new_status === 'In Progress') {
    $pdo->prepare("UPDATE complaints SET status = 'In Progress' WHERE id = ?")->execute([$complaint_id]);
    log_status($pdo, $complaint_id, 'In Progress', 'officer:' . $_SESSION['user_id'], 'Work started');
    send_json(['message' => 'Status updated to In Progress']);
}

// ============================================================
// MODULE 7: Before/After Image Verification
// Officer marks as Resolved -> must upload after-photo -> Python
// microservice compares it against the original complaint photo
// ============================================================
if ($new_status === 'Resolved') {
    if (!isset($_FILES['resolution_photo']) || $_FILES['resolution_photo']['error'] !== UPLOAD_ERR_OK) {
        send_json(['error' => 'A resolution photo is required to mark as Resolved'], 400);
    }
    if ($_FILES['resolution_photo']['size'] > 10 * 1024 * 1024) {
        send_json(['error' => 'Please upload an image up to 10 MB'], 400);
    }
    if (@getimagesize($_FILES['resolution_photo']['tmp_name']) === false) {
        send_json(['error' => 'Only valid image files can be uploaded'], 400);
    }

    $upload_dir = __DIR__ . '/../../uploads/resolutions/';
    $ext = pathinfo($_FILES['resolution_photo']['name'], PATHINFO_EXTENSION);
    $filename = uniqid('resolved_') . '.' . $ext;
    $target_path = $upload_dir . $filename;
    if (!move_uploaded_file($_FILES['resolution_photo']['tmp_name'], $target_path)) {
        send_json(['error' => 'Failed to save the resolution photo'], 500);
    }
    $resolution_web_path = 'uploads/resolutions/' . $filename;

    $original_photo_path = $complaint['photo_path'] ? __DIR__ . '/../../' . $complaint['photo_path'] : null;

    $similarity = null;
    $looks_resolved = true;   // never block an officer when verification isn't possible
    $verification_note = '';

    if (!$original_photo_path || !is_file($original_photo_path)) {
        // Normal Registration tickets have no "before" photo to compare against
        $verification_note = 'No original photo on file - automated before/after check skipped.';
    } else {
        // MODULE 7: ask the Python service to compare before vs after
        $ch = curl_init(ML_SERVICE_URL . '/verify');
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, [
            'before' => new CURLFile($original_photo_path),
            'after' => new CURLFile($target_path)
        ]);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 10);
        $response = curl_exec($ch);
        curl_close($ch);

        $result = $response ? json_decode($response, true) : null;
        if (is_array($result) && isset($result['similarity'])) {
            $similarity = $result['similarity'];
            $looks_resolved = (bool)($result['looks_resolved'] ?? true);
        } else {
            $verification_note = 'ML service unavailable - resolved without automated before/after check.';
        }
    }

    if ($looks_resolved) {
        $pdo->prepare(
            "UPDATE complaints SET status = 'Resolved', resolution_photo = ?, similarity_score = ? WHERE id = ?"
        )->execute([$resolution_web_path, $similarity, $complaint_id]);

        log_status($pdo, $complaint_id, 'Resolved', 'officer:' . $_SESSION['user_id'],
            $similarity !== null
                ? "Resolution photo uploaded. Before/after similarity: $similarity"
                : "Resolution photo uploaded. $verification_note");

        // Free up officer's workload count
        if ($complaint['assigned_officer_id']) {
            $pdo->prepare("UPDATE officers SET open_ticket_count = GREATEST(open_ticket_count - 1, 0) WHERE id = ?")
                ->execute([$complaint['assigned_officer_id']]);
        }

        // MODULE 9: Notify the citizen their complaint has been resolved
        $citizen = $pdo->prepare("SELECT email, name FROM users WHERE id = ?");
        $citizen->execute([$complaint['citizen_id']]);
        $citizen = $citizen->fetch(PDO::FETCH_ASSOC);
        if ($citizen) {
            send_notification(
                $citizen['email'],
                "Your complaint #$complaint_id has been resolved",
                "Hi {$citizen['name']}, complaint #$complaint_id has been marked resolved. Please log in to confirm the fix or reopen it if the issue persists."
            );
        }

        // Everyone who was merged into this ticket hears about the fix too
        $stmt = $pdo->prepare(
            "SELECT u.email, u.name FROM complaint_co_reporters cr JOIN users u ON u.id = cr.citizen_id WHERE cr.complaint_id = ?"
        );
        $stmt->execute([$complaint_id]);
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $co) {
            send_notification(
                $co['email'],
                "The complaint you reported (#$complaint_id) has been resolved",
                "Hi {$co['name']}, the issue you reported has been marked resolved. Please log in to check it."
            );
        }

        send_json(['message' => 'Marked as Resolved', 'similarity' => $similarity, 'note' => $verification_note ?: null]);
    } else {
        // Auto-flag: image too similar to original, likely not actually fixed
        $pdo->prepare(
            "UPDATE complaints SET status = 'Flagged', resolution_photo = ?, similarity_score = ? WHERE id = ?"
        )->execute([$resolution_web_path, $similarity, $complaint_id]);

        log_status($pdo, $complaint_id, 'Flagged', 'system',
            "After-photo is nearly identical to the original (similarity: $similarity) - issue may not be fixed; officer must re-upload");

        send_json([
            'message' => 'Resolution flagged: the after-photo is almost identical to the original photo. Upload a new photo that shows the fixed spot.',
            'similarity' => $similarity
        ], 422);
    }
}

send_json(['error' => 'Unsupported status transition'], 400);
