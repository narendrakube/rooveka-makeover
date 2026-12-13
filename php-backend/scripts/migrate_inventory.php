<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("This script can only be run from the command line.\n");
}
require_once __DIR__ . '/../config/db.php';

$hasTable = function (string $table) use ($pdo) {
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?");
    $stmt->execute([$table]);
    return (bool)$stmt->fetchColumn();
};

$ran = [];

try {
    // ── inventory: real-time stock per (type, item) ─────────────────────────
    if (!$hasTable('inventory')) {
        $pdo->exec("
            CREATE TABLE inventory (
                id INT NOT NULL AUTO_INCREMENT,
                item_type ENUM('product','gift') NOT NULL,
                item_id VARCHAR(50) NOT NULL,
                stock_qty INT NOT NULL DEFAULT 0,
                low_stock_threshold INT NOT NULL DEFAULT 10,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                UNIQUE KEY uniq_type_item (item_type, item_id),
                CONSTRAINT fk_inventory_item FOREIGN KEY (item_id)
                    REFERENCES products (id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
        ");
        $ran[] = 'created inventory';
    }

    // ── Seed: one product row per product (from products.stock_quantity) ────
    $seededProducts = $pdo->exec("
        INSERT IGNORE INTO inventory (item_type, item_id, stock_qty)
        SELECT 'product', id, COALESCE(stock_quantity, 0) FROM products
    ");
    if ($seededProducts > 0) {
        $ran[] = "seeded {$seededProducts} product rows";
    }

    // ── Seed: gift pile for Gift-category products (separate stock) ─────────
    $seededGifts = $pdo->exec("
        INSERT IGNORE INTO inventory (item_type, item_id, stock_qty)
        SELECT 'gift', id, COALESCE(stock_quantity, 0) FROM products
        WHERE category = 'Gifts'
    ");
    if ($seededGifts > 0) {
        $ran[] = "seeded {$seededGifts} gift rows";
    }

    echo json_encode([
        'success' => true,
        'message' => $ran ? ('Migration applied: ' . implode(', ', $ran)) : 'Inventory schema already up to date',
        'applied' => $ran,
    ]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Migration failed', 'details' => $e->getMessage()]);
}
?>
