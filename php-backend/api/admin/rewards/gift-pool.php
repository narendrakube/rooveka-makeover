<?php
require_once __DIR__ . '/../../../helpers/auth.php';

$method = $_SERVER['REQUEST_METHOD'];

if ($method !== 'GET') {
    fail(405, 'Method not allowed');
}

requireRole('admin');

$page = max(1, (int)($_GET['page'] ?? 1));
$limit = min(100, max(1, (int)($_GET['limit'] ?? 20)));
$offset = ($page - 1) * $limit;
$search = trim($_GET['search'] ?? '');
$status = $_GET['status'] ?? '';
$productId = $_GET['productId'] ?? '';

$where = "WHERE 1=1";
$params = [];

if ($search !== '') {
    $where .= " AND (cp.coupon_code LIKE ? OR p.name LIKE ? OR u.name LIKE ? OR u.email LIKE ?)";
    $params[] = "%$search%";
    $params[] = "%$search%";
    $params[] = "%$search%";
    $params[] = "%$search%";
}
if ($status !== '') {
    $where .= " AND cp.status = ?";
    $params[] = $status;
}
if ($productId !== '') {
    $where .= " AND cp.product_id = ?";
    $params[] = $productId;
}

$countStmt = $pdo->prepare("SELECT COUNT(*) FROM coupons_pool cp
    LEFT JOIN products p ON cp.product_id = p.id
    LEFT JOIN users u ON cp.customer_id = u.id
    $where");
$countStmt->execute($params);
$total = (int)$countStmt->fetchColumn();

$stmt = $pdo->prepare("
    SELECT cp.*, p.name AS product_name, u.name AS customer_name, u.email AS customer_email
    FROM coupons_pool cp
    LEFT JOIN products p ON cp.product_id = p.id
    LEFT JOIN users u ON cp.customer_id = u.id
    $where
    ORDER BY cp.created_at DESC, cp.id DESC
    LIMIT $limit OFFSET $offset
");
$stmt->execute($params);
$rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

// Counts by status over the whole pool (feeds the filter chips / stat cards).
$counts = ['active' => 0, 'inactive' => 0, 'expired' => 0];
foreach ($pdo->query("SELECT status, COUNT(*) AS c FROM coupons_pool GROUP BY status") as $row) {
    if (isset($counts[$row['status']])) $counts[$row['status']] = (int)$row['c'];
}
$counts['total'] = array_sum([$counts['active'], $counts['inactive'], $counts['expired']]);

$products = $pdo->query("SELECT id, name FROM products ORDER BY name")->fetchAll(PDO::FETCH_ASSOC);

echo json_encode([
    'codes' => array_map(function ($c) {
        return [
            'id' => (int)$c['id'],
            'code' => $c['coupon_code'],
            'productId' => $c['product_id'],
            'productName' => $c['product_name'] ?? '',
            'status' => $c['status'],
            'customerName' => $c['customer_name'] ?? '',
            'customerEmail' => $c['customer_email'] ?? '',
            'enteredAt' => $c['redeemed_at'] ? date('d M Y, h:i A', strtotime($c['redeemed_at'])) : '',
            'expiresAt' => $c['expires_at'] ? date('d M Y', strtotime($c['expires_at'])) : '',
            'createdAt' => $c['created_at'] ? date('d M Y', strtotime($c['created_at'])) : '',
        ];
    }, $rows),
    'counts' => $counts,
    'products' => $products,
    'total' => $total,
    'page' => $page,
    'limit' => $limit,
]);
