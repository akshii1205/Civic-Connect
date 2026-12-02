<?php
// ============================================================
// Automated SLA escalation
//
// Each open complaint has a deadline (created_at + category.sla_days).
//   Level 1 - deadline passed: the ticket is marked escalated, the assigned
//             officer is nudged and the admins are told.
//   Level 2 - deadline + 50% of the SLA period passed and still open: the
//             ticket is automatically moved to the least-loaded other officer
//             (same ward, then same zone). If nobody else exists it is left
//             where it is and the admins are told that manual action is needed.
//
// A ticket only ever moves forward through the levels, so a sweep can be
// run as often as you like without spamming or ping-ponging tickets.
//
// Run it from the Windows Task Scheduler / cron via php/cron/run_sla_escalation.php,
// or rely on maybe_run_sla_escalation(), which admin_dashboard stats and the
// officer dashboard call (throttled to once every few minutes).
// ============================================================
require_once __DIR__ . '/assign_officer.php';
require_once __DIR__ . '/notify.php';

const SLA_REASSIGN_FACTOR = 1.5;   // level 2 kicks in at 150% of the SLA period

function run_sla_escalation($pdo) {
    $events = [];

    $stmt = $pdo->query(
        "SELECT c.id, c.ward_id, c.status, c.assigned_officer_id, c.sla_escalation_level,
                cat.name AS category_name, cat.sla_days,
                TIMESTAMPDIFF(SECOND, c.created_at, NOW()) / 86400 AS age_days
         FROM complaints c
         JOIN categories cat ON cat.id = c.category_id
         WHERE c.status NOT IN ('Resolved','Confirmed')
           AND c.sla_escalation_level < 2
           AND TIMESTAMPDIFF(SECOND, c.created_at, NOW()) > cat.sla_days * 86400
         ORDER BY c.created_at ASC"
    );
    $overdue = $stmt->fetchAll(PDO::FETCH_ASSOC);

    foreach ($overdue as $c) {
        $id = (int)$c['id'];
        $level = (int)$c['sla_escalation_level'];
        $age = (float)$c['age_days'];
        $sla = (float)$c['sla_days'];
        $needs_reassign = $age > $sla * SLA_REASSIGN_FACTOR;
        $days_over = max(1, (int)floor($age - $sla));

        if ($needs_reassign) {
            $outcome = null;

            if (!$c['assigned_officer_id']) {
                // Never got an officer (e.g. the ward had none at the time) - try again now
                $officer_id = assign_officer_to_complaint($pdo, $c['ward_id'], $id);
                if ($officer_id) $outcome = "auto-assigned to officer #$officer_id";
            } else {
                $alt = find_alternate_officer($pdo, $c['ward_id'], $c['assigned_officer_id']);
                if ($alt && reassign_complaint_to_officer(
                        $pdo, $id, $alt['id'], 'system',
                        "SLA exceeded by $days_over day(s); automatic escalation")) {
                    $outcome = "reassigned to officer #{$alt['id']}";
                }
            }

            $pdo->prepare("UPDATE complaints SET sla_escalation_level = 2, sla_escalated_at = NOW() WHERE id = ?")
                ->execute([$id]);

            if (!$outcome) {
                log_status($pdo, $id, $c['status'], 'system',
                    "SLA exceeded by $days_over day(s); no other officer available - needs administrator action");
                $outcome = 'no alternate officer, needs admin action';
            }
            $events[] = ['complaint_id' => $id, 'level' => 2, 'category' => $c['category_name'], 'days_over' => $days_over, 'outcome' => $outcome];

        } elseif ($level < 1) {
            $pdo->prepare("UPDATE complaints SET sla_escalation_level = 1, sla_escalated_at = NOW() WHERE id = ?")
                ->execute([$id]);
            log_status($pdo, $id, $c['status'], 'system',
                "SLA of {$c['sla_days']} day(s) breached; escalated for supervisor attention");

            if ($c['assigned_officer_id']) {
                $stmt = $pdo->prepare("SELECT u.email, u.name FROM officers o JOIN users u ON u.id = o.user_id WHERE o.id = ?");
                $stmt->execute([$c['assigned_officer_id']]);
                if ($o = $stmt->fetch(PDO::FETCH_ASSOC)) {
                    send_notification(
                        $o['email'],
                        "SLA breached - complaint #$id",
                        "Hi {$o['name']}, complaint #$id ({$c['category_name']}) has passed its {$c['sla_days']}-day SLA. Please prioritise it; it will be reassigned automatically if it stays open."
                    );
                }
            }
            $events[] = ['complaint_id' => $id, 'level' => 1, 'category' => $c['category_name'], 'days_over' => $days_over, 'outcome' => 'flagged'];
        }
    }

    // One digest per sweep to each admin instead of one email per ticket
    if ($events) {
        $lines = array_map(fn($e) => "#{$e['complaint_id']} {$e['category']} - {$e['days_over']}d over SLA - level {$e['level']}: {$e['outcome']}", $events);
        $body = "SLA escalation sweep found " . count($events) . " complaint(s):\n" . implode("\n", $lines);
        foreach ($pdo->query("SELECT email FROM users WHERE role = 'admin'")->fetchAll(PDO::FETCH_COLUMN) as $email) {
            send_notification($email, 'SLA escalation summary', $body);
        }
    }
    return $events;
}

// Runs the sweep at most once per $min_interval seconds across all requests.
function maybe_run_sla_escalation($pdo, $min_interval = 300) {
    $lock_file = sys_get_temp_dir() . '/civic_sla_escalation.lock';
    $fh = @fopen($lock_file, 'c+');
    if (!$fh) return null;
    try {
        if (!flock($fh, LOCK_EX | LOCK_NB)) return null;   // another request is already sweeping
        $last = (int)trim((string)stream_get_contents($fh));
        if (time() - $last < $min_interval) return null;
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, (string)time());
        fflush($fh);
        return run_sla_escalation($pdo);
    } catch (Throwable $e) {
        error_log('SLA escalation failed: ' . $e->getMessage());
        return null;
    } finally {
        flock($fh, LOCK_UN);
        fclose($fh);
    }
}
