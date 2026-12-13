<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("This script can only be run from the command line.\n");
}
require_once __DIR__ . '/../config/db.php';

$hasTable = function (string $table) use ($pdo) {
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?");
    $stmt->execute([$table]);
    return (bool) $stmt->fetchColumn();
};

$ran = [];

try {
    // price_history: audit trail for selling-price changes (size prices)
    if (!$hasTable('price_history')) {
        $pdo->exec("
            CREATE TABLE price_history (
                id INT NOT NULL AUTO_INCREMENT,
                product_id VARCHAR(50) NOT NULL,
                size_label VARCHAR(20) NOT NULL,
                old_price DECIMAL(10,2) NOT NULL,
                new_price DECIMAL(10,2) NOT NULL,
                changed_by INT NULL,
                source VARCHAR(30) NOT NULL DEFAULT 'manual',
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                KEY idx_product (product_id),
                KEY idx_created (created_at),
                CONSTRAINT fk_price_history_product FOREIGN KEY (product_id)
                    REFERENCES products (id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ");
        $ran[] = 'created price_history';
    }

    echo json_encode([
        'success' => true,
        'message' => $ran ? ('Migration applied: ' . implode(', ', $ran)) : 'price_history schema already up to date',
        'applied' => $ran,
    ]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Migration failed', 'details' => $e->getMessage()]);
}
?>
