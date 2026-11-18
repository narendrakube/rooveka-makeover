<?php
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../helpers/auth.php';

$method = $_SERVER['REQUEST_METHOD'];
$VALID_STATUSES = ['Pending', 'Dispatched', 'Delivered', 'Cancelled'];
$VALID_PAYMENTS = ['upi', 'card', 'cod'];

// -------------------------------------------------------
// GET /api/orders.php?orderId=&email= — Public single-order lookup
// (customer tracking; both params required and must match)
// -------------------------------------------------------
if ($method === 'GET' && (isset($_GET['orderId']) || isset($_GET['email']))) {
    $lookupId    = trim((string)($_GET['orderId'] ?? ''));
    $lookupEmail = trim((string)($_GET['email'] ?? ''));

    if ($lookupId === '' || $lookupEmail === '') {
        fail(400, 'Both orderId and email are required for order lookup');
    }

    try {
        $stmt = $pdo->prepare("SELECT * FROM orders WHERE order_id = :order_id AND LOWER(email) = LOWER(:email)");
        $stmt->execute([':order_id' => $lookupId, ':email' => $lookupEmail]);
        $ord = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$ord) {
            fail(404, 'Order not found. Check the order ID and email address.');
        }

        $itemsStmt = $pdo->prepare("SELECT * FROM order_items WHERE order_id = :order_id");
        $itemsStmt->execute([':order_id' => $ord['order_id']]);
        $items = array_map(fn($it) => [
            'id'           => ($it['product_id'] ?? '') . '-' . ($it['size_label'] ?? ''),
            'productId'    => $it['product_id'] ?? '',
            'name'         => $it['product_name'] ?? '',
            'selectedSize' => $it['size_label'] ?? '',
            'price'        => (float) $it['price'],
            'quantity'     => (int) $it['quantity'],
            'imageTag'     => $it['image_tag'] ?? '',
        ], $itemsStmt->fetchAll());

        http_response_code(200);
        echo json_encode([
            'orderId'       => $ord['order_id'],
            'createdAt'     => $ord['created_at'] ? date('d M Y, h:i A', strtotime($ord['created_at'])) : '',
            'customerName'  => $ord['customer_name'],
            'email'         => $ord['email'],
            'phone'         => $ord['phone'],
            'address'       => $ord['address'],
            'city'          => $ord['city'],
            'pincode'       => $ord['pincode'],
            'state'         => $ord['state'],
            'paymentMethod' => $ord['payment_method'],
            'subtotal'      => (float) $ord['subtotal'],
            'shippingCost'  => (float) $ord['shipping_cost'],
            'totalAmount'   => (float) $ord['total_amount'],
            'status'        => $ord['status'],
            'items'         => $items,
        ]);
    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(['error' => 'Failed to look up order', 'details' => $e->getMessage()]);
    }
    exit();
}

// -------------------------------------------------------
// GET /api/orders.php — List all orders (admin only)
// -------------------------------------------------------
if ($method === 'GET') {
    requireRole('admin');
    try {
        $orders = $pdo->query("SELECT * FROM orders ORDER BY created_at DESC, order_id DESC")->fetchAll();
        $items  = $pdo->query("SELECT * FROM order_items")->fetchAll();

        $itemsByOrder = [];
        foreach ($items as $it) {
            $itemsByOrder[$it['order_id']][] = [
                'id'           => ($it['product_id'] ?? '') . '-' . ($it['size_label'] ?? ''),
                'productId'    => $it['product_id'] ?? '',
                'name'         => $it['product_name'] ?? '',
                'selectedSize' => $it['size_label'] ?? '',
                'price'        => (float) $it['price'],
                'quantity'     => (int) $it['quantity'],
                'imageTag'     => $it['image_tag'] ?? '',
            ];
        }

        $formatted = array_map(function ($ord) use ($itemsByOrder) {
            return [
                'orderId'       => $ord['order_id'],
                'createdAt'     => $ord['created_at'] ? date('d M Y, h:i A', strtotime($ord['created_at'])) : '',
                'customerName'  => $ord['customer_name'],
                'email'         => $ord['email'],
                'phone'         => $ord['phone'],
                'address'       => $ord['address'],
                'city'          => $ord['city'],
                'pincode'       => $ord['pincode'],
                'state'         => $ord['state'],
                'paymentMethod' => $ord['payment_method'],
                'subtotal'      => (float) $ord['subtotal'],
                'shippingCost'  => (float) $ord['shipping_cost'],
                'totalAmount'   => (float) $ord['total_amount'],
                'status'        => $ord['status'],
                'items'         => $itemsByOrder[$ord['order_id']] ?? [],
            ];
        }, $orders);

        http_response_code(200);
        echo json_encode($formatted);
    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(['error' => 'Failed to fetch orders', 'details' => $e->getMessage()]);
    }

// -------------------------------------------------------
// POST /api/orders.php — Create order + items (public checkout)
// -------------------------------------------------------
} elseif ($method === 'POST') {
    $body = getInput();

    $required = ['customerName', 'email', 'phone', 'address', 'city', 'pincode', 'state'];
    $missing  = array_values(array_filter($required, fn($f) => trim((string)($body[$f] ?? '')) === ''));
    if ($missing) {
        fail(400, 'Missing required fields: ' . implode(', ', $missing));
    }

    $paymentMethod = $body['paymentMethod'] ?? '';
    if (!in_array($paymentMethod, $VALID_PAYMENTS, true)) {
        fail(400, 'paymentMethod must be one of: ' . implode(', ', $VALID_PAYMENTS));
    }

    foreach (['subtotal', 'shippingCost', 'totalAmount'] as $f) {
        if (!is_numeric($body[$f] ?? null)) {
            fail(400, "$f must be a number");
        }
    }
    $subtotal     = round((float)$body['subtotal'], 2);
    $shippingCost = round((float)$body['shippingCost'], 2);
    $totalAmount  = round((float)$body['totalAmount'], 2);
    if ($subtotal < 0 || $shippingCost < 0 || $totalAmount < 0) {
        fail(400, 'subtotal, shippingCost and totalAmount must not be negative');
    }
    if (abs(($subtotal + $shippingCost) - $totalAmount) > 0.01) {
        fail(400, 'totalAmount must equal subtotal + shippingCost');
    }

    $items = $body['items'] ?? [];
    if (!is_array($items) || count($items) === 0) {
        fail(400, 'Order must contain at least one item');
    }
    foreach ($items as $i => $item) {
        if (!is_array($item) || trim((string)($item['productId'] ?? '')) === '') {
            fail(400, "Item {$i}: productId is required");
        }
        if (!is_numeric($item['quantity'] ?? null) || (int)$item['quantity'] < 1) {
            fail(400, "Item {$i}: quantity must be at least 1");
        }
        if (!is_numeric($item['price'] ?? null) || (float)$item['price'] < 0) {
            fail(400, "Item {$i}: price must be a non-negative number");
        }
    }

    // ── F5: never trust client prices — recompute every item from product_sizes,
    //    shipping from settings, then reject if the client's totals disagree. ──
    $sizeStmt    = $pdo->prepare("SELECT price FROM product_sizes WHERE product_id = ? AND size_label = ?");
    $sizeCntStmt = $pdo->prepare("SELECT COUNT(*) FROM product_sizes WHERE product_id = ?");
    $prodStmt    = $pdo->prepare("SELECT id FROM products WHERE id = ?");

    $serverSubtotal = 0.0;
    foreach ($items as $i => $item) {
        $pid   = (string)$item['productId'];
        $label = (string)($item['selectedSize'] ?? '');
        $clientPrice = (float)$item['price'];

        $sizeStmt->execute([$pid, $label]);
        $sizeRow = $sizeStmt->fetch();

        if ($sizeRow) {
            $serverPrice = round((float)$sizeRow['price'], 2);
            if ($serverPrice <= 0) {
                fail(500, "Item {$i}: invalid stored price for $pid");
            }
        } else {
            $sizeCntStmt->execute([$pid]);
            if ((int)$sizeCntStmt->fetchColumn() > 0) {
                fail(400, "Item {$i}: size '$label' is not available for this product");
            }
            $prodStmt->execute([$pid]);
            if (!$prodStmt->fetch()) {
                fail(400, "Item {$i}: product $pid not found");
            }
            // Size-less product = reward gift; only allowed at price 0
            if (abs($clientPrice) > 0.001) {
                fail(400, "Item {$i}: this product is not sold individually");
            }
            $serverPrice = 0.0;
        }

        $items[$i]['price'] = $serverPrice;
        $serverSubtotal += $serverPrice * (int)$item['quantity'];
    }
    $serverSubtotal = round($serverSubtotal, 2);

    // Shipping rule (must match the storefront): free at ₹0 subtotal or above threshold
    $settings = [];
    foreach ($pdo->query("SELECT setting_key, setting_value FROM settings") as $row) {
        $settings[$row['setting_key']] = $row['setting_value'];
    }
    $flatFee    = (isset($settings['flat_shipping_fee']) && is_numeric($settings['flat_shipping_fee']))
        ? (float)$settings['flat_shipping_fee'] : 99.0;
    $threshold  = (isset($settings['free_shipping_threshold']) && is_numeric($settings['free_shipping_threshold']))
        ? (float)$settings['free_shipping_threshold'] : 999.0;

    $serverShipping = ($serverSubtotal == 0 || $serverSubtotal >= $threshold) ? 0.0 : $flatFee;
    $serverShipping = round($serverShipping, 2);
    $serverTotal    = round($serverSubtotal + $serverShipping, 2);

    if (abs($subtotal - $serverSubtotal) > 0.01
        || abs($shippingCost - $serverShipping) > 0.01
        || abs($totalAmount - $serverTotal) > 0.01) {
        fail(409, 'Prices or shipping have changed — please review your cart and try again.');
    }

    // Server values are authoritative from here on (they match the client's)
    $subtotal     = $serverSubtotal;
    $shippingCost = $serverShipping;
    $totalAmount  = $serverTotal;

    $orderId = trim((string)($body['orderId'] ?? ''));
    if ($orderId === '') {
        $orderId = 'ROOV-' . str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    }
    if (strlen($orderId) > 20) {
        fail(400, 'orderId must be at most 20 characters');
    }

    try {
        $pdo->beginTransaction();

        // ── Stock check + atomic deduct (paid items only; price 0 = reward gift,
        //    already deducted from the gift pile at redemption) ──────────────
        $payable = [];
        foreach ($items as $item) {
            if ((float)$item['price'] > 0) {
                $pid = (string)$item['productId'];
                $payable[$pid] = ($payable[$pid] ?? 0) + (int)$item['quantity'];
            }
        }
        ksort($payable); // consistent lock order across transactions
        foreach ($payable as $pid => $qty) {
            $upd = $pdo->prepare("UPDATE inventory SET stock_qty = stock_qty - ? WHERE item_type = 'product' AND item_id = ? AND stock_qty >= ?");
            $upd->execute([$qty, $pid, $qty]);
            if ($upd->rowCount() === 0) {
                $name = $pid;
                foreach ($items as $item) {
                    if ((string)$item['productId'] === $pid && trim((string)($item['name'] ?? '')) !== '') {
                        $name = (string)$item['name'];
                        break;
                    }
                }
                $chk = $pdo->prepare("SELECT stock_qty FROM inventory WHERE item_type = 'product' AND item_id = ?");
                $chk->execute([$pid]);
                $current = $chk->fetchColumn();
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                if ($current === false) {
                    fail(400, "Stock not tracked for $name");
                }
                fail(400, "Insufficient stock for $name (only " . (int)$current . " left)");
            }
        }

        $stmtOrder = $pdo->prepare("
            INSERT INTO orders
            (order_id, customer_name, email, phone, address, city, pincode, state, payment_method, subtotal, shipping_cost, total_amount, status)
            VALUES (:order_id, :customer_name, :email, :phone, :address, :city, :pincode, :state, :payment_method, :subtotal, :shipping_cost, :total_amount, 'Pending')
        ");
        $stmtOrder->execute([
            ':order_id'       => $orderId,
            ':customer_name'  => trim((string)$body['customerName']),
            ':email'          => trim((string)$body['email']),
            ':phone'          => trim((string)$body['phone']),
            ':address'        => trim((string)$body['address']),
            ':city'           => trim((string)$body['city']),
            ':pincode'        => trim((string)$body['pincode']),
            ':state'          => trim((string)$body['state']),
            ':payment_method' => $paymentMethod,
            ':subtotal'       => $subtotal,
            ':shipping_cost'  => $shippingCost,
            ':total_amount'   => $totalAmount,
        ]);

        $stmtItem = $pdo->prepare("
            INSERT INTO order_items (order_id, product_id, product_name, size_label, quantity, price, image_tag)
            VALUES (:order_id, :product_id, :product_name, :size_label, :quantity, :price, :image_tag)
        ");
        foreach ($items as $item) {
            $stmtItem->execute([
                ':order_id'     => $orderId,
                ':product_id'   => (string)($item['productId'] ?? ''),
                ':product_name' => (string)($item['name'] ?? ''),
                ':size_label'   => (string)($item['selectedSize'] ?? ''),
                ':quantity'     => (int)$item['quantity'],
                ':price'        => round((float)$item['price'], 2),
                ':image_tag'    => (string)($item['imageTag'] ?? ''),
            ]);
        }

        $pdo->commit();

        http_response_code(201);
        echo json_encode(['success' => true, 'message' => 'Order created successfully', 'orderId' => $orderId]);
    } catch (PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if (($e->errorInfo[0] ?? null) === '23000') {
            fail(409, "Order $orderId already exists");
        }
        fail(500, 'Failed to create order', ['details' => $e->getMessage()]);
    }

// -------------------------------------------------------
// PATCH /api/orders.php — Update order status (admin only)
// Body: { "orderId": "ROOV-123", "status": "Dispatched" }
// -------------------------------------------------------
} elseif ($method === 'PATCH') {
    requireRole('admin');
    $body    = getInput();
    $orderId = trim((string)($body['orderId'] ?? ''));
    $status  = $body['status'] ?? '';

    if ($orderId === '') {
        fail(400, 'orderId is required');
    }
    if (!in_array($status, $VALID_STATUSES, true)) {
        fail(400, 'status must be one of: ' . implode(', ', $VALID_STATUSES));
    }

    try {
        $pdo->beginTransaction();

        $prevStmt = $pdo->prepare("SELECT status FROM orders WHERE order_id = :order_id FOR UPDATE");
        $prevStmt->execute([':order_id' => $orderId]);
        $prevStatus = $prevStmt->fetchColumn();

        if ($prevStatus === false) {
            $pdo->rollBack();
            fail(404, "Order $orderId not found");
        }

        $stmt = $pdo->prepare("UPDATE orders SET status = :status WHERE order_id = :order_id");
        $stmt->execute([':status' => $status, ':order_id' => $orderId]);

        // ── Keep inventory accurate across the cancel boundary ──────────────
        //  - → Cancelled: restock paid items (once; only on transition)
        //  - Cancelled →: re-deduct (rollback if stock no longer available)
        if ($status === 'Cancelled' && $prevStatus !== 'Cancelled') {
            $itemsStmt = $pdo->prepare("SELECT product_id, product_name, SUM(quantity) AS qty FROM order_items WHERE order_id = :oid AND price > 0 GROUP BY product_id, product_name");
            $itemsStmt->execute([':oid' => $orderId]);
            $restock = $itemsStmt->fetchAll();
            foreach ($restock as $it) {
                $upd = $pdo->prepare("UPDATE inventory SET stock_qty = stock_qty + ? WHERE item_type = 'product' AND item_id = ?");
                $upd->execute([(int)$it['qty'], $it['product_id']]);
            }
        } elseif ($prevStatus === 'Cancelled' && $status !== 'Cancelled') {
            $itemsStmt = $pdo->prepare("SELECT product_id, product_name, SUM(quantity) AS qty FROM order_items WHERE order_id = :oid AND price > 0 GROUP BY product_id, product_name ORDER BY product_id");
            $itemsStmt->execute([':oid' => $orderId]);
            $deduct = $itemsStmt->fetchAll();
            foreach ($deduct as $it) {
                $upd = $pdo->prepare("UPDATE inventory SET stock_qty = stock_qty - ? WHERE item_type = 'product' AND item_id = ? AND stock_qty >= ?");
                $upd->execute([(int)$it['qty'], $it['product_id'], (int)$it['qty']]);
                if ($upd->rowCount() === 0) {
                    $pdo->rollBack();
                    fail(400, "Insufficient stock to reactivate order $orderId for {$it['product_name']}");
                }
            }
        }

        $pdo->commit();

        http_response_code(200);
        echo json_encode(['success' => true, 'message' => "Updated order $orderId status to $status"]);
    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(['error' => 'Failed to update order status', 'details' => $e->getMessage()]);
    }

} else {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
}
?>
