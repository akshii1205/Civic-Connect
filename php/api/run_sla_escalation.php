<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/sla_escalation.php';

// Lets an admin trigger a sweep on demand (e.g. from the dashboard).
require_login('admin');
send_json(['escalations' => run_sla_escalation($pdo)]);
