<?php
require_once __DIR__ . '/../../helpers/auth.php';

$method = $_SERVER['REQUEST_METHOD'];
$user = requireRole('admin');

// -------------------------------------------------------
// GET /api/admin/inventory.php — List stock rows (admin)
// -------------------------------------------------------
if ($method === 'GET') {
    try {
        $rows = $pdo->query("
            SELECT i.id, i.item_type, i.item_id, i.stock_qty, i.low_stock_threshold, i.updated_at,
                   p.name, p.category, p.image_tag, p.status
            FROM inventory i
            LEFT JOIN products p ON p.id = i.item_id
            ORDER BY i.item_type, p.name
        ")->fetchAll(PDO::FETCH_ASSOC);

        // Sales aggregates per product (paid units only; cancelled orders excluded)
        $salesByItem = [];
        foreach ($pdo->query("
            SELECT oi.product_id,
                   SUM(CASE WHEN o.status <> 'Cancelled' THEN oi.quantity ELSE 0 END) AS sold,
                   SUM(CASE WHEN o.status = 'Delivered' THEN oi.quantity ELSE 0 END) AS delivered
            FROM order_items oi
            JOIN orders o ON o.order_id = oi.order_id
            GROUP BY oi.product_id
        ") as $s) {
            $salesByItem[$s['product_id']] = [
                'sold'      => (int) $s['sold'],
                'delivered' => (int) $s['delivered'],
            ];
        }

        $items = array_map(function ($r) use ($salesByItem) {
            $stock = (int)$r['stock_qty'];
            $threshold = (int)$r['low_stock_threshold'];
            $sales = $salesByItem[$r['item_id']] ?? ['sold' => 0, 'delivered' => 0];
            $state = $stock <= 0 ? 'out' : ($stock <= $threshold ? 'low' : 'in');
            return [
                'id'                  => (int)$r['id'],
                'itemType'            => $r['item_type'],
                'itemId'              => $r['item_id'],
                'name'                => $r['name'] ?? $r['item_id'],
                'category'            => $r['category'] ?? '',
                'imageTag'            => $r['image_tag'] ?? '',
                'status'              => $r['status'] ?? '',
                'stockQty'            => $stock,
                'lowStockThreshold'   => $threshold,
                'isLowStock'          => $stock <= $threshold,
                'stockState'          => $state,
                'sold'                => $sales['sold'],
                'delivered'           => $sales['delivered'],
                'remaining'           => $stock,
                'updatedAt'           => $r['updated_at'],
            ];
        }, $rows);

        // Summary over product-type rows only (gift pile is a separate reserve)
        $productItems = array_values(array_filter($items, fn($i) => $i['itemType'] === 'product'));
        $summary = [
            'totalStock'    => array_sum(array_column($productItems, 'stockQty')),
            'totalSold'     => array_sum(array_column($productItems, 'sold')),
            'totalDelivered'=> array_sum(array_column($productItems, 'delivered')),
            'inStock'       => count(array_filter($productItems, fn($i) => $i['stockState'] === 'in')),
            'lowStock'      => count(array_filter($productItems, fn($i) => $i['stockState'] === 'low')),
            'outOfStock'    => count(array_filter($productItems, fn($i) => $i['stockState'] === 'out')),
        ];
        $summary['alerts'] = array_values(array_filter(
            $productItems,
            fn($i) => $i['stockState'] !== 'in' && $i['status'] !== 'Inactive'
        ));

        echo json_encode([
            'items'   => $items,
            'summary' => $summary,
        ]);
    } catch (PDOException $e) {
        fail(500, 'Failed to fetch inventory', ['details' => $e->getMessage()]);
    }

// -------------------------------------------------------
// POST /api/admin/inventory.php — Set stock level (admin)
// Body: { itemId, itemType, stockQty, lowStockThreshold? }
// -------------------------------------------------------
} elseif ($method === 'POST') {
    $body = getInput();

    $itemId   = trim((string)($body['itemId'] ?? ''));
    $itemType = (string)($body['itemType'] ?? '');
    $stockQty = $body['stockQty'] ?? null;
    $threshold = $body['lowStockThreshold'] ?? null;

    if ($itemId === '') {
        fail(400, 'itemId is required');
    }
    if (!in_array($itemType, ['product', 'gift'], true)) {
        fail(400, "itemType must be 'product' or 'gift'");
    }
    if (!is_numeric($stockQty) || (int)$stockQty < 0 || (float)$stockQty != (int)$stockQty) {
        fail(400, 'stockQty must be a non-negative integer');
    }
    $stockQty = (int)$stockQty;
    if ($threshold !== null && (!is_numeric($threshold) || (int)$threshold < 0)) {
        fail(400, 'lowStockThreshold must be a non-negative integer');
    }

    try {
        $exists = $pdo->prepare("SELECT COUNT(*) FROM products WHERE id = ?");
        $exists->execute([$itemId]);
        if (!$exists->fetchColumn()) {
            fail(404, "Unknown product id: $itemId");
        }

        $row = $pdo->prepare("SELECT id, low_stock_threshold FROM inventory WHERE item_type = ? AND item_id = ?");
        $row->execute([$itemType, $itemId]);
        $existing = $row->fetch(PDO::FETCH_ASSOC);

        if ($existing) {
            if ($threshold !== null) {
                $upd = $pdo->prepare("UPDATE inventory SET stock_qty = ?, low_stock_threshold = ? WHERE id = ?");
                $upd->execute([$stockQty, (int)$threshold, $existing['id']]);
            } else {
                $upd = $pdo->prepare("UPDATE inventory SET stock_qty = ? WHERE id = ?");
                $upd->execute([$stockQty, $existing['id']]);
            }
        } else {
            $ins = $pdo->prepare("INSERT INTO inventory (item_type, item_id, stock_qty, low_stock_threshold) VALUES (?, ?, ?, ?)");
            $ins->execute([$itemType, $itemId, $stockQty, $threshold !== null ? (int)$threshold : 10]);
        }

        $final = $pdo->prepare("SELECT id, item_type, item_id, stock_qty, low_stock_threshold, updated_at FROM inventory WHERE item_type = ? AND item_id = ?");
        $final->execute([$itemType, $itemId]);
        $r = $final->fetch(PDO::FETCH_ASSOC);

        logAudit('inventory_update', 'inventory', null, $user['id'], [
            'item_type' => $itemType,
            'item_id'   => $itemId,
            'stock_qty' => $stockQty,
        ]);

        echo json_encode([
            'success' => true,
            'item'    => [
                'id'                => (int)$r['id'],
                'itemType'          => $r['item_type'],
                'itemId'            => $r['item_id'],
                'stockQty'          => (int)$r['stock_qty'],
                'lowStockThreshold' => (int)$r['low_stock_threshold'],
                'isLowStock'        => (int)$r['stock_qty'] <= (int)$r['low_stock_threshold'],
                'updatedAt'         => $r['updated_at'],
            ],
        ]);
    } catch (PDOException $e) {
        if (($e->errorInfo[0] ?? null) === '23000') {
            fail(400, 'Inventory row already exists for this item');
        }
        fail(500, 'Failed to update inventory', ['details' => $e->getMessage()]);
    }

} else {
    fail(405, 'Method not allowed');
}
?>
