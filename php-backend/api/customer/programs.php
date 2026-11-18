<?php
require_once __DIR__ . '/../../helpers/auth.php';

$method = $_SERVER['REQUEST_METHOD'];

if ($method !== 'GET') {
    fail(405, 'Method not allowed');
}

$user = requireAuth();

try {
    // Canonical gift name (admin-managed rewards_config), fallback to per-program value
    $giftRow = $pdo->query("SELECT reward_name FROM rewards_config WHERE status = 'active' ORDER BY id DESC LIMIT 1")->fetch(PDO::FETCH_ASSOC);
    $defaultGift = $giftRow['reward_name'] ?? 'Free Reward';

    // Per-program progress for this customer (same counting rules as redeem.php)
    $enteredStmt = $pdo->prepare("
        SELECT reward_program_id, COUNT(*) AS entered
        FROM coupons_pool
        WHERE customer_id = ? AND status = 'inactive'
        GROUP BY reward_program_id
    ");
    $enteredStmt->execute([$user['id']]);
    $enteredByProgram = [];
    foreach ($enteredStmt->fetchAll() as $row) {
        $enteredByProgram[(int)$row['reward_program_id']] = (int)$row['entered'];
    }

    $rewardStmt = $pdo->prepare("
        SELECT reward_program_id FROM reward_redemptions
        WHERE customer_id = ? AND status NOT IN ('cancelled', 'expired')
    ");
    $rewardStmt->execute([$user['id']]);
    $rewardByProgram = [];
    foreach ($rewardStmt->fetchAll() as $row) {
        $rewardByProgram[(int)$row['reward_program_id']] = true;
    }

    $rows = $pdo->query("
        SELECT rp.id, rp.name, rp.description, rp.trigger_product_id, rp.required_quantity,
               rp.reward_product_name, rp.reward_description,
               p.name AS product_name, p.subtitle, p.image_tag, p.category
        FROM reward_programs rp
        JOIN products p ON rp.trigger_product_id = p.id
        WHERE rp.is_active = 1 AND p.status = 'Active'
        ORDER BY p.name ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode([
        'programs' => array_map(fn($r) => [
            'programId'        => (int)$r['id'],
            'programName'      => $r['name'],
            'productId'        => $r['trigger_product_id'],
            'productName'      => $r['product_name'],
            'subtitle'         => $r['subtitle'],
            'imageTag'         => $r['image_tag'],
            'category'         => $r['category'],
            'requiredQuantity' => (int)$r['required_quantity'],
            'rewardName'       => $defaultGift,
            'rewardDescription'=> $r['reward_description'] ?? '',
            'description'      => $r['description'] ?? '',
            'codesEntered'     => $enteredByProgram[(int)$r['id']] ?? 0,
            'hasActiveReward'  => isset($rewardByProgram[(int)$r['id']]),
        ], $rows),
    ]);
} catch (PDOException $e) {
    fail(500, 'Failed to load reward programs', ['details' => $e->getMessage()]);
}
?>
