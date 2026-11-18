<?php
require_once __DIR__ . '/../../helpers/auth.php';

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    requireRole('admin');

    $page = max(1, (int)($_GET['page'] ?? 1));
    $limit = min(100, max(1, (int)($_GET['limit'] ?? 20)));
    $offset = ($page - 1) * $limit;
    $search = trim($_GET['search'] ?? '');
    $status = $_GET['status'] ?? '';   // active | disabled | guest | ''
    $sort = $_GET['sort'] ?? 'recent'; // recent | name | spent | orders

    // One customer = a registered account (users.role = 'customer') UNION an
    // order-only identity (checkout has no account — API_INTEGRATION_MAP.md §4).
    // Order aggregates are matched on LOWER(email); rewards on customer_id.
    $from = "
        FROM (
            SELECT u.id AS id, u.name AS name, u.email AS email, u.phone AS phone,
                   'account' AS kind, u.is_active AS is_active,
                   u.created_at AS created_at, u.last_login_at AS last_login_at,
                   (SELECT COUNT(*) FROM orders o WHERE LOWER(o.email) = LOWER(u.email)) AS order_count,
                   (SELECT COALESCE(SUM(o.total_amount), 0) FROM orders o
                     WHERE LOWER(o.email) = LOWER(u.email) AND o.status <> 'Cancelled') AS total_spent,
                   (SELECT MAX(o.created_at) FROM orders o WHERE LOWER(o.email) = LOWER(u.email)) AS last_order_at,
                   (SELECT COUNT(*) FROM reward_redemptions rr
                     WHERE rr.customer_id = u.id AND rr.status NOT IN ('cancelled', 'expired')) AS reward_count
            FROM users u
            WHERE u.role = 'customer'

            UNION ALL

            SELECT NULL,
                   (SELECT o2.customer_name FROM orders o2
                     WHERE LOWER(o2.email) = g.email ORDER BY o2.created_at DESC, o2.order_id DESC LIMIT 1),
                   g.email,
                   (SELECT o2.phone FROM orders o2
                     WHERE LOWER(o2.email) = g.email ORDER BY o2.created_at DESC, o2.order_id DESC LIMIT 1),
                   'guest', NULL,
                   (SELECT MIN(o2.created_at) FROM orders o2 WHERE LOWER(o2.email) = g.email),
                   NULL,
                   (SELECT COUNT(*) FROM orders o2 WHERE LOWER(o2.email) = g.email),
                   (SELECT COALESCE(SUM(o2.total_amount), 0) FROM orders o2
                     WHERE LOWER(o2.email) = g.email AND o2.status <> 'Cancelled'),
                   (SELECT MAX(o2.created_at) FROM orders o2 WHERE LOWER(o2.email) = g.email),
                   0
            FROM (
                SELECT LOWER(o.email) AS email
                FROM orders o
                LEFT JOIN users u2 ON LOWER(o.email) = LOWER(u2.email)
                WHERE u2.id IS NULL AND o.email IS NOT NULL AND o.email <> ''
                GROUP BY LOWER(o.email)
            ) g
        ) c
    ";

    $where = "WHERE 1=1";
    $params = [];

    if ($status === 'active') {
        $where .= " AND c.kind = 'account' AND c.is_active = 1";
    } elseif ($status === 'disabled') {
        $where .= " AND c.kind = 'account' AND c.is_active = 0";
    } elseif ($status === 'guest') {
        $where .= " AND c.kind = 'guest'";
    }
    if ($search !== '') {
        $where .= " AND (c.name LIKE ? OR c.email LIKE ? OR c.phone LIKE ?)";
        $params[] = "%$search%";
        $params[] = "%$search%";
        $params[] = "%$search%";
    }

    $orderBy = match ($sort) {
        'name'   => "c.name ASC",
        'spent'  => "c.total_spent DESC, c.name ASC",
        'orders' => "c.order_count DESC, c.name ASC",
        default  => "COALESCE(c.last_order_at, c.created_at) DESC, c.email DESC",
    };

    $countStmt = $pdo->prepare("SELECT COUNT(*) $from $where");
    $countStmt->execute($params);
    $total = (int)$countStmt->fetchColumn();

    $stmt = $pdo->prepare("SELECT c.* $from $where ORDER BY $orderBy LIMIT $limit OFFSET $offset");
    $stmt->execute($params);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    // Summary over the same filter, ignoring paging — feeds the stat cards.
    $sumStmt = $pdo->prepare("
        SELECT COUNT(*) AS total,
               COALESCE(SUM(c.kind = 'account' AND c.is_active = 1), 0) AS active,
               COALESCE(SUM(c.kind = 'account' AND c.is_active = 0), 0) AS disabled,
               COALESCE(SUM(c.kind = 'guest'), 0) AS guests,
               COALESCE(SUM(c.order_count > 0), 0) AS with_orders,
               COALESCE(SUM(c.total_spent), 0) AS revenue
        $from
        $where
    ");
    $sumStmt->execute($params);
    $summary = $sumStmt->fetch(PDO::FETCH_ASSOC);

    echo json_encode([
        'customers' => array_map(function ($r) {
            $kind = $r['kind'] === 'guest' ? 'guest' : 'account';
            return [
                'id' => $r['id'] !== null ? (int)$r['id'] : null,
                'kind' => $kind,
                'name' => $r['name'] ?? '',
                'email' => $r['email'] ?? '',
                'phone' => $r['phone'] ?? '',
                'isActive' => $r['is_active'] !== null ? (bool)$r['is_active'] : null,
                'status' => $kind === 'guest'
                    ? 'guest'
                    : ((int)$r['is_active'] === 1 ? 'active' : 'disabled'),
                'joinedAt' => $r['created_at'] ? date('d M Y', strtotime($r['created_at'])) : '',
                'lastLoginAt' => $r['last_login_at'] ? date('d M Y, h:i A', strtotime($r['last_login_at'])) : '',
                'orderCount' => (int)$r['order_count'],
                'totalSpent' => round((float)$r['total_spent'], 2),
                'lastOrderAt' => $r['last_order_at'] ? date('d M Y', strtotime($r['last_order_at'])) : '',
                'rewardCount' => (int)$r['reward_count'],
            ];
        }, $rows),
        'summary' => [
            'total' => (int)($summary['total'] ?? 0),
            'active' => (int)($summary['active'] ?? 0),
            'disabled' => (int)($summary['disabled'] ?? 0),
            'guests' => (int)($summary['guests'] ?? 0),
            'withOrders' => (int)($summary['with_orders'] ?? 0),
            'revenue' => round((float)($summary['revenue'] ?? 0), 2),
        ],
        'total' => $total,
        'page' => $page,
        'limit' => $limit,
    ]);

} elseif ($method === 'PATCH') {
    $admin = requireRole('admin');
    $input = getInput();
    $id = (int)($input['id'] ?? 0);
    $isActive = $input['isActive'] ?? null;

    if (!$id) fail(400, 'Customer ID is required for registered accounts');
    if (!is_bool($isActive)) fail(400, 'isActive must be a boolean');
    if ($id === (int)$admin['id']) fail(400, 'You cannot change the status of your own account');

    $stmt = $pdo->prepare("SELECT id, name, email, role, is_active FROM users WHERE id = ?");
    $stmt->execute([$id]);
    $target = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$target) fail(404, 'Customer not found');
    if ($target['role'] !== 'customer') fail(400, 'Only customer accounts can be blocked');

    $pdo->prepare("UPDATE users SET is_active = ? WHERE id = ?")->execute([$isActive ? 1 : 0, $id]);
    logAudit($isActive ? 'activate_customer' : 'deactivate_customer', 'user', $id, $admin['id'], [
        'email' => $target['email'],
    ]);

    echo json_encode([
        'success' => true,
        'id' => $id,
        'isActive' => $isActive,
        'message' => $isActive
            ? "{$target['name']} can sign in again"
            : "{$target['name']} is blocked from signing in",
    ]);

} else {
    fail(405, 'Method not allowed');
}
