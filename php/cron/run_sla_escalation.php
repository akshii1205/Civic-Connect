<?php
// Command-line entry point for the SLA escalation sweep.
//
//   Windows Task Scheduler (every 15 min):
//     C:\xampp\php\php.exe "C:\xampp\htdocs\Civic connect\php\cron\run_sla_escalation.php"
//   Linux/macOS cron:
//     */15 * * * * php /path/to/php/cron/run_sla_escalation.php
//
// Refuses to run over HTTP so it can't be triggered from a browser.
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('CLI only');
}
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/sla_escalation.php';

$events = run_sla_escalation($pdo);
echo date('Y-m-d H:i:s') . ' - ' . count($events) . " escalation(s)\n";
foreach ($events as $e) {
    echo "  #{$e['complaint_id']} level {$e['level']}: {$e['outcome']}\n";
}
