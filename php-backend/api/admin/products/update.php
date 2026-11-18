<?php
require_once __DIR__ . '/../../../config/db.php';
require_once __DIR__ . '/../../../helpers/auth.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit();
}

$user = requireRole('admin');

// ── Inputs ────────────────────────────────────────────────────────────────────
$productId      = trim($_POST['id'] ?? '');
$removeImageIds = $_POST['removeImageIds'] ?? '';   // JSON array string, e.g. "[3,7]"
$makePrimaryId  = $_POST['makePrimaryId'] ?? null;

if ($productId === '') {
    fail(400, 'id is required');
}

$exists = $pdo->prepare("SELECT id FROM products WHERE id = :id");
$exists->execute([':id' => $productId]);
if (!$exists->fetch()) {
    fail(404, "Product $productId not found");
}

$removeIds = [];
if ($removeImageIds !== '' && $removeImageIds !== null) {
    $decoded = json_decode($removeImageIds, true);
    if (!is_array($decoded)) {
        fail(400, 'removeImageIds must be a JSON array of image ids');
    }
    $removeIds = array_values(array_filter(array_map('intval', $decoded), fn($v) => $v > 0));
}

// ── Upload validation (same rules as create.php) ──────────────────────────────
$allowedMime   = ['image/jpeg', 'image/png', 'image/webp'];
$maxBytes      = 2 * 1024 * 1024; // 2 MB
$uploadedFiles = $_FILES['images'] ?? null;

$imageFiles = [];
if ($uploadedFiles && isset($uploadedFiles['tmp_name'])) {
    $tmpNames = (array) $uploadedFiles['tmp_name'];
    $names    = (array) $uploadedFiles['name'];
    $sizes    = (array) $uploadedFiles['size'];
    $errors_f = (array) $uploadedFiles['error'];

    foreach ($tmpNames as $i => $tmp) {
        if ($errors_f[$i] === UPLOAD_ERR_NO_FILE) continue;
        if ($errors_f[$i] !== UPLOAD_ERR_OK)      fail(400, "Upload error on file: {$names[$i]}");
        if ($sizes[$i] > $maxBytes)                fail(400, "File {$names[$i]} exceeds 2 MB limit.");
        $detectedMime = mime_content_type($tmp);
        if (!in_array($detectedMime, $allowedMime)) fail(400, "File {$names[$i]} must be JPG, PNG, or WebP.");
        $imageFiles[] = ['tmp' => $tmp, 'ext' => pathinfo($names[$i], PATHINFO_EXTENSION)];
    }

    if (count($imageFiles) > 5) fail(400, 'Maximum 5 images per request.');
}

if (empty($removeIds) && empty($imageFiles) && ($makePrimaryId === null || $makePrimaryId === '')) {
    fail(400, 'Nothing to change: provide images[], removeImageIds or makePrimaryId');
}

$uploadDir = __DIR__ . '/../../../uploads/products/';
$savedPaths = [];
$removedPaths = [];

try {
    $pdo->beginTransaction();

    // ── Remove image rows (+ remember files to unlink after commit) ──────────
    if (!empty($removeIds)) {
        $placeholders = implode(',', array_fill(0, count($removeIds), '?'));
        $sel = $pdo->prepare("SELECT id, image_path FROM product_images WHERE product_id = ? AND id IN ($placeholders)");
        $sel->execute(array_merge([$productId], $removeIds));
        foreach ($sel->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $removedPaths[] = $row['image_path'];
        }

        $del = $pdo->prepare("DELETE FROM product_images WHERE product_id = ? AND id IN ($placeholders)");
        $del->execute(array_merge([$productId], $removeIds));
    }

    // ── Insert new image rows ────────────────────────────────────────────────
    foreach ($imageFiles as $file) {
        $filename    = uniqid('prod_', true) . '.' . strtolower($file['ext']);
        $destination = $uploadDir . $filename;
        if (!move_uploaded_file($file['tmp'], $destination)) {
            $pdo->rollBack();
            fail(500, 'Failed to save uploaded image. Check server write permissions.');
        }
        $savedPaths[] = 'uploads/products/' . $filename;
    }

    $ins = $pdo->prepare("INSERT INTO product_images (product_id, image_path, is_primary) VALUES (:pid, :path, 0)");
    foreach ($savedPaths as $path) {
        $ins->execute([':pid' => $productId, ':path' => $path]);
    }

    // ── Guarantee exactly one primary image ─────────────────────────────────
    $primaryStmt = $pdo->prepare("SELECT COUNT(*) FROM product_images WHERE product_id = ? AND is_primary = 1");
    $primaryStmt->execute([$productId]);
    $hasPrimary = (int)$primaryStmt->fetchColumn() > 0;

    if (!$hasPrimary) {
        $firstStmt = $pdo->prepare("SELECT id FROM product_images WHERE product_id = ? ORDER BY id ASC LIMIT 1");
        $firstStmt->execute([$productId]);
        $firstId = $firstStmt->fetchColumn();
        if ($firstId) {
            $pdo->prepare("UPDATE product_images SET is_primary = 1 WHERE id = ?")->execute([$firstId]);
        }
    }

    if ($makePrimaryId !== null && $makePrimaryId !== '') {
        $upd = $pdo->prepare("UPDATE product_images SET is_primary = 0 WHERE product_id = ?");
        $upd->execute([$productId]);
        $upd2 = $pdo->prepare("UPDATE product_images SET is_primary = 1 WHERE id = ? AND product_id = ?");
        $upd2->execute([(int)$makePrimaryId, $productId]);
    }

    $pdo->commit();

    // ── Best-effort file cleanup after successful commit ─────────────────────
    foreach ($removedPaths as $rel) {
        $full = __DIR__ . '/../../../' . $rel;
        if (file_exists($full)) @unlink($full);
    }

    $list = $pdo->prepare("SELECT id, image_path, is_primary FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, id ASC");
    $list->execute([$productId]);
    $images = array_map(fn($r) => [
        'id'        => (int)$r['id'],
        'imageUrl'  => 'http://localhost:8000/' . $r['image_path'],
        'isPrimary' => (bool)$r['is_primary'],
    ], $list->fetchAll(PDO::FETCH_ASSOC));

    logAudit('update_product_images', 'product', null, $user['id'], [
        'product_id' => $productId,
        'added'      => count($savedPaths),
        'removed'    => count($removeIds),
    ]);

    echo json_encode([
        'success'    => true,
        'productId'  => $productId,
        'added'      => count($savedPaths),
        'removed'    => count($removeIds),
        'images'     => $images,
        'message'    => 'Product images updated',
    ]);

} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    foreach ($savedPaths as $path) {
        $fullPath = __DIR__ . '/../../../' . $path;
        if (file_exists($fullPath)) unlink($fullPath);
    }
    fail(500, 'Failed to update product images', ['details' => $e->getMessage()]);
}
?>
