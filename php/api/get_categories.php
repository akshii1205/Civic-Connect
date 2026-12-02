<?php
require_once __DIR__ . '/../config.php';
require_login();

$categories = $pdo->query("SELECT * FROM categories ORDER BY name")->fetchAll(PDO::FETCH_ASSOC);
send_json(['categories' => $categories]);
