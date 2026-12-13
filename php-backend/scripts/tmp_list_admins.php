<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("This script can only be run from the command line.\n");
}
// Temporary: list admin accounts (id, name, email). Delete after use.
require_once __DIR__ . '/../config/db.php';
$r = $pdo->query("SELECT id, name, email, role FROM users WHERE role='admin'")->fetchAll(PDO::FETCH_ASSOC);
echo json_encode($r, JSON_PRETTY_PRINT) . PHP_EOL;
