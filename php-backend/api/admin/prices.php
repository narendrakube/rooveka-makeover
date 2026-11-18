<?php
require_once __DIR__ . '/../../config/db.php';
require_once __DIR__ . '/../../helpers/auth.php';

$method = $_SERVER['REQUEST_METHOD'];

// -------------------------------------------------------
// GET /api/admin/prices.php — Current prices + price history (admin)
// -------------------------------------------------------
if ($method === 'GET') {
    requireRole('admin');

    try {
        $products = $pdo->query("
            SELECT id, name, status, discount_price, category
            FROM products ORDER BY name ASC
        ")->fetchAll();

        $sizesByProduct = [];
        foreach ($pdo->query("SELECT product_id, size_label, price, is_popular FROM product_sizes ORDER BY id ASC") as $row) {
            $sizesByProduct[$row['product_id']][] = [
                'label'     => $row['size_label'],
                'price'     => (float) $row['price'],
                'isPopular' => (bool) $row['is_popular'],
            ];
        }

        $history = $pdo->query("
            SELECT h.id, h.product_id, h.size_label, h.old_price, h.new_price,
                   h.source, h.created_at, p.name AS product_name
            FROM price_history h
            LEFT JOIN products p ON p.id = h.product_id
            ORDER BY h.created_at DESC, h.id DESC
            LIMIT 100
        ")->fetchAll();

        http_response_code(200);
        echo json_encode([
            'products' => array_map(fn($p) => [
                'id'            => $p['id'],
                'name'          => $p['name'],
                'status'        => $p['status'],
                'category'      => $p['category'],
                'discountPrice' => $p['discount_price'] !== null ? (float) $p['discount_price'] : null,
                'sizes'         => $sizesByProduct[$p['id']] ?? [],
            ], $products),
            'history' => array_map(fn($h) => [
                'id'          => (int) $h['id'],
                'productId'   => $h['product_id'],
                'productName' => $h['product_name'] ?? $h['product_id'],
                'sizeLabel'   => $h['size_label'],
                'oldPrice'    => (float) $h['old_price'],
                'newPrice'    => (float) $h['new_price'],
                'source'      => $h['source'],
                'createdAt'   => $h['created_at'],
            ], $history),
        ]);
    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(['error' => 'Failed to fetch prices', 'details' => $e->getMessage()]);
    }
    exit();
}

// -------------------------------------------------------
// POST /api/admin/prices.php — Bulk price update (admin)
// Body: { mode: 'percent'|'absolute', value: number,
//         productIds?: string[], sizeLabels?: string[] }
// -------------------------------------------------------
if ($method === 'POST') {
    $user = requireRole('admin');
    $body = getInput();

    $mode  = $body['mode'] ?? '';
    $value = $body['value'] ?? null;

    if (!in_array($mode, ['percent', 'absolute'], true)) {
        fail(400, "mode must be 'percent' or 'absolute'");
    }
    if (!is_numeric($value)) {
        fail(400, 'value must be a number');
    }
    $value = (float) $value;

    if ($mode === 'percent' && ($value <= -100 || $value >= 100)) {
        fail(400, 'percent must be between -99 and 99');
    }
    if ($mode === 'absolute' && $value <= 0) {
        fail(400, 'absolute amount must be greater than 0');
    }

    $productIds = null;
    if (isset($body['productIds'])) {
        if (!is_array($body['productIds']) || count($body['productIds']) === 0) {
            fail(400, 'productIds must be a non-empty array when provided');
        }
        $productIds = array_values(array_filter(array_map('strval', $body['productIds']), fn($v) => $v !== ''));
        if (!$productIds) fail(400, 'productIds must be a non-empty array when provided');
    }

    $sizeLabels = null;
    if (isset($body['sizeLabels'])) {
        if (!is_array($body['sizeLabels']) || count($body['sizeLabels']) === 0) {
            fail(400, 'sizeLabels must be a non-empty array when provided');
        }
        $sizeLabels = array_values(array_filter(array_map('strval', $body['sizeLabels'])));
        if (!$sizeLabels) fail(400, 'sizeLabels must be a non-empty array when provided');
    }

    try {
        $sql = "SELECT product_id, size_label, price FROM product_sizes";
        $conds = [];
        $params = [];
        if ($productIds !== null) {
            $ph = implode(',', array_fill(0, count($productIds), '?'));
            $conds[] = "product_id IN ($ph)";
            $params = array_merge($params, $productIds);
        }
        if ($sizeLabels !== null) {
            $ph = implode(',', array_fill(0, count($sizeLabels), '?'));
            $conds[] = "size_label IN ($ph)";
            $params = array_merge($params, $sizeLabels);
        }
        if ($conds) $sql .= ' WHERE ' . implode(' AND ', $conds);
        $sql .= ' ORDER BY product_id, id';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        if (count($rows) === 0) {
            fail(404, 'No matching size prices found');
        }

        $changes = [];
        $ins = $pdo->prepare("
            INSERT INTO price_history (product_id, size_label, old_price, new_price, changed_by, source)
            VALUES (:pid, :label, :old, :new, :by, 'bulk')
        ");
        $upd = $pdo->prepare("UPDATE product_sizes SET price = :new WHERE product_id = :pid AND size_label = :label");

        $pdo->beginTransaction();

        foreach ($rows as $row) {
            $old = (float) $row['price'];
            $new = $mode === 'percent'
                ? round($old * (1 + $value / 100), 2)
                : round($old + $value, 2);

            if ($new <= 0) {
                $pdo->rollBack();
                fail(422, "Resulting price for {$row['product_id']} ({$row['size_label']}) would be ₹{$new} — adjust the value");
            }
            if (abs($new - $old) < 0.005) {
                continue; // no change
            }

            $upd->execute([':new' => $new, ':pid' => $row['product_id'], ':label' => $row['size_label']]);
            $ins->execute([
                ':pid'   => $row['product_id'],
                ':label' => $row['size_label'],
                ':old'   => $old,
                ':new'   => $new,
                ':by'    => $user['id'],
            ]);

            $changes[] = [
                'productId' => $row['product_id'],
                'sizeLabel' => $row['size_label'],
                'oldPrice'  => $old,
                'newPrice'  => $new,
            ];
        }

        if (count($changes) === 0) {
            $pdo->rollBack();
            fail(409, 'Prices already at the requested value — nothing to update');
        }

        $pdo->commit();

        logAudit('bulk_price_update', 'product', null, $user['id'], [
            'mode'    => $mode,
            'value'   => $value,
            'changed' => count($changes),
        ]);

        http_response_code(200);
        $n = count($changes);
        echo json_encode([
            'success' => true,
            'updated' => $n,
            'changes' => $changes,
            'message' => "Updated {$n} price" . ($n === 1 ? '' : 's'),
        ]);
    } catch (PDOException $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        http_response_code(500);
        echo json_encode(['error' => 'Failed to update prices', 'details' => $e->getMessage()]);
    }
    exit();
}

http_response_code(405);
echo json_encode(['error' => 'Method not allowed']);
?>
