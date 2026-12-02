<?php
// ============================================================
// MODULE 5: Officer Workload Balancer
// Picks the officer in the given ward with the fewest open tickets
// and assigns the complaint to them.
// ============================================================
require_once __DIR__ . '/notify.php';

function assign_officer_to_complaint($pdo, $ward_id, $complaint_id) {
    // Find officer in this ward with least open_ticket_count
    $stmt = $pdo->prepare(
        "SELECT o.id, u.email, u.name FROM officers o
         JOIN users u ON u.id = o.user_id
         WHERE o.ward_id = ? ORDER BY o.open_ticket_count ASC LIMIT 1"
    );
    $stmt->execute([$ward_id]);
    $officer = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$officer) {
        // No officer registered for this ward yet - leave unassigned
        return null;
    }

    $officer_id = $officer['id'];

    // Assign complaint
    $stmt = $pdo->prepare("UPDATE complaints SET assigned_officer_id = ?, status = 'Assigned' WHERE id = ?");
    $stmt->execute([$officer_id, $complaint_id]);

    // Bump officer's workload count
    $stmt = $pdo->prepare("UPDATE officers SET open_ticket_count = open_ticket_count + 1 WHERE id = ?");
    $stmt->execute([$officer_id]);

    // Log to digital twin timeline
    log_status($pdo, $complaint_id, 'Assigned', 'system', "Auto-assigned to officer #$officer_id (least loaded in ward)");

    // MODULE 9: Notify the officer they have a new assignment
    send_notification(
        $officer['email'],
        "New complaint assigned - #$complaint_id",
        "Hi {$officer['name']}, complaint #$complaint_id has been assigned to you. Please log in to the officer dashboard to review it."
    );

    return $officer_id;
}

// ============================================================
// Reassignment helpers (used by officer-initiated reassignment and
// by automated SLA escalation)
// ============================================================

// Least-loaded officer in the given ward other than $exclude_officer_id.
// With $allow_zone_fallback (used by automatic escalation) it falls back to
// the same zone when the ward has no other officer.
function find_alternate_officer($pdo, $ward_id, $exclude_officer_id, $allow_zone_fallback = true) {
    $exclude = (int)($exclude_officer_id ?? 0);

    $stmt = $pdo->prepare(
        "SELECT o.id, o.user_id, o.ward_id, o.open_ticket_count, u.email, u.name
         FROM officers o JOIN users u ON u.id = o.user_id
         WHERE o.ward_id = ? AND o.id <> ?
         ORDER BY o.open_ticket_count ASC, o.id ASC LIMIT 1"
    );
    $stmt->execute([$ward_id, $exclude]);
    $officer = $stmt->fetch(PDO::FETCH_ASSOC);
    if ($officer || !$allow_zone_fallback) return $officer ?: null;

    $stmt = $pdo->prepare(
        "SELECT o.id, o.user_id, o.ward_id, o.open_ticket_count, u.email, u.name
         FROM officers o
         JOIN users u ON u.id = o.user_id
         JOIN wards ow ON ow.id = o.ward_id
         WHERE ow.zone = (SELECT zone FROM wards WHERE id = ?) AND o.id <> ?
         ORDER BY o.open_ticket_count ASC, o.id ASC LIMIT 1"
    );
    $stmt->execute([$ward_id, $exclude]);
    return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
}

// Moves a complaint to another officer: fixes both workload counters,
// resets the status to 'Assigned' (the new officer has to pick it up),
// writes the timeline entry, and notifies both officers.
// Returns true on success, false if the complaint or officer is missing.
function reassign_complaint_to_officer($pdo, $complaint_id, $new_officer_id, $actor, $reason) {
    $stmt = $pdo->prepare("SELECT id, assigned_officer_id FROM complaints WHERE id = ?");
    $stmt->execute([$complaint_id]);
    $complaint = $stmt->fetch(PDO::FETCH_ASSOC);

    $stmt = $pdo->prepare(
        "SELECT o.id, u.email, u.name FROM officers o JOIN users u ON u.id = o.user_id WHERE o.id = ?"
    );
    $stmt->execute([$new_officer_id]);
    $new_officer = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$complaint || !$new_officer) return false;

    $old_officer_id = $complaint['assigned_officer_id'] ? (int)$complaint['assigned_officer_id'] : null;
    if ($old_officer_id === (int)$new_officer_id) return false;

    $pdo->beginTransaction();
    try {
        if ($old_officer_id) {
            $pdo->prepare("UPDATE officers SET open_ticket_count = GREATEST(open_ticket_count - 1, 0) WHERE id = ?")
                ->execute([$old_officer_id]);
        }
        $pdo->prepare("UPDATE officers SET open_ticket_count = open_ticket_count + 1 WHERE id = ?")
            ->execute([$new_officer_id]);
        $pdo->prepare("UPDATE complaints SET assigned_officer_id = ?, status = 'Assigned' WHERE id = ?")
            ->execute([$new_officer_id, $complaint_id]);

        $from = $old_officer_id ? "officer #$old_officer_id" : 'unassigned';
        log_status($pdo, $complaint_id, 'Assigned', $actor, "Reassigned from $from to officer #$new_officer_id — $reason");
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    send_notification(
        $new_officer['email'],
        "Complaint reassigned to you - #$complaint_id",
        "Hi {$new_officer['name']}, complaint #$complaint_id has been reassigned to you. Reason: $reason. Please log in to the officer dashboard to review it."
    );

    if ($old_officer_id) {
        $stmt = $pdo->prepare("SELECT u.email, u.name FROM officers o JOIN users u ON u.id = o.user_id WHERE o.id = ?");
        $stmt->execute([$old_officer_id]);
        $old = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($old) {
            send_notification(
                $old['email'],
                "Complaint #$complaint_id reassigned away from you",
                "Hi {$old['name']}, complaint #$complaint_id is no longer assigned to you. Reason: $reason."
            );
        }
    }
    return true;
}

// ============================================================
// MODULE 6: Digital Twin Timeline helper
// Every status change across the whole system should call this
// so the citizen sees a complete history.
// ============================================================

function log_status($pdo, $complaint_id, $status, $actor, $notes = '') {
    $stmt = $pdo->prepare(
        "INSERT INTO complaint_status_log (complaint_id, status, actor, notes) VALUES (?, ?, ?, ?)"
    );
    $stmt->execute([$complaint_id, $status, $actor, $notes]);
}
