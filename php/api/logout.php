<?php
require_once __DIR__ . '/../config.php';
session_destroy();
send_json(['message' => 'Logged out']);
