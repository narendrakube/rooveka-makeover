<?php
/**
 * One-time CLI tool: reset a user's password (e.g. a forgotten admin password).
 *
 * Usage:
 *   php php-backend/scripts/reset_admin_password.php <email> <new_password>
 *   php php-backend/scripts/reset_admin_password.php admin@rooveka.com 'NewStrongPass123'
 *
 * Notes:
 * - Passwords are stored as bcrypt hashes and cannot be recovered, only reset.
 * - After resetting, log out everywhere by clearing localStorage keys
 *   (rooveka_admin_token / rooveka_customer_token / rooveka_shop_token).
 * - Delete this file once you are done, or leave it — it only runs from CLI.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("This script can only be run from the command line.\n");
}

require_once __DIR__ . '/../config/db.php'; // provides $pdo

$email = $argv[1] ?? '';
$newPassword = $argv[2] ?? '';

if (!$email || !$newPassword) {
    echo "Usage: php reset_admin_password.php <email> <new_password>\n";
    exit(1);
}

if (strlen($newPassword) < 6) {
    echo "Error: new password must be at least 6 characters.\n";
    exit(1);
}

$stmt = $pdo->prepare("SELECT id, role FROM users WHERE email = ?");
$stmt->execute([$email]);
$user = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$user) {
    echo "Error: no user found with email '$email'.\n";
    exit(1);
}

$hash = password_hash($newPassword, PASSWORD_BCRYPT);
$pdo->prepare("UPDATE users SET password_hash = ? WHERE id = ?")->execute([$hash, $user['id']]);

echo "Done. Password updated for user #{$user['id']} ({$user['role']}) — $email\n";
echo "You can now log in at http://localhost:5173 with the new password.\n";
