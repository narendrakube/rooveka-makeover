<?php
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../helpers/auth.php';

$method = $_SERVER['REQUEST_METHOD'];

// ── GET: Fetch all active products with sizes & images ─────────────────────
if ($method === 'GET') {
    try {
        // Admin mode: include inactive products too (pass ?admin=1) — admin only (F11)
        $adminMode = isset($_GET['admin']) && $_GET['admin'] === '1';
        if ($adminMode) {
            requireRole('admin');
        }

        $sql = $adminMode
            ? "SELECT * FROM products ORDER BY name ASC"
            : "SELECT * FROM products WHERE status = 'Active' OR status IS NULL ORDER BY name ASC";

        $stmtProducts = $pdo->query($sql);
        $products = $stmtProducts->fetchAll();

        $stmtSizes = $pdo->query("SELECT * FROM product_sizes");
        $sizes = $stmtSizes->fetchAll();

        $stmtImages = $pdo->query("SELECT * FROM product_images ORDER BY is_primary DESC");
        $allImages = $stmtImages->fetchAll();

        // Live stock from inventory (falls back to legacy products.stock_quantity)
        $stmtInv = $pdo->query("SELECT item_id, stock_qty FROM inventory WHERE item_type = 'product'");
        $invByItem = [];
        foreach ($stmtInv->fetchAll() as $invRow) {
            $invByItem[$invRow['item_id']] = (int)$invRow['stock_qty'];
        }

        $formatted = array_map(function ($prod) use ($sizes, $allImages, $invByItem, $adminMode) {
            $id = $prod['id'];

            // Sizes for this product
            $prodSizes = array_values(array_filter($sizes, fn($s) => $s['product_id'] === $id));
            $sizesMapped = array_map(fn($s) => [
                'label'     => $s['size_label'],
                'price'     => (float)$s['price'],
                'isPopular' => (bool)$s['is_popular'],
            ], $prodSizes);

            // Uploaded images for this product
            $prodImages = array_values(array_filter($allImages, fn($img) => $img['product_id'] === $id));
            $imageUrls  = array_map(fn($img) => 'http://localhost:8000/' . $img['image_path'], $prodImages);
            // Admin image manager needs ids + primary flag (storefront keeps URL strings)
            $imageList  = $adminMode
                ? array_map(fn($img) => [
                    'id'        => (int)$img['id'],
                    'url'       => 'http://localhost:8000/' . $img['image_path'],
                    'isPrimary' => (bool)$img['is_primary'],
                ], $prodImages)
                : null;

            // Static ingredient / tasting note data for original 3 products
            $ingredients = match ($id) {
                'rooveka-70-dark'       => ['Andhra Cocoa Beans', 'Cocoa Butter', 'Unrefined Sugar'],
                'rooveka-50-dark'       => ['Andhra Cocoa Beans', 'Cocoa Butter', 'Cane Sugar'],
                'rooveka-hot-chocolate' => ['Pure Andhra Cocoa Flakes', 'Cocoa Powder', 'Unrefined Cane Sugar'],
                default                 => [],
            };
            $tastingNotes = match ($id) {
                'rooveka-70-dark'       => ['Deep Cocoa', 'Dried Plum', 'Toasted Wood', 'Velvet Finish'],
                'rooveka-50-dark'       => ['Soft Caramel', 'Warm Vanilla', 'Creamy Cocoa', 'Gentle Finish'],
                'rooveka-hot-chocolate' => ['Molten Chocolate', 'Creamy Density', 'Warm Cinnamon Note'],
                default                 => [],
            };

            // Tags: parse comma-separated string
            $tags = [];
            if (!empty($prod['tags'])) {
                $tags = array_map('trim', explode(',', $prod['tags']));
            }

            return [
                'id'               => $id,
                'name'             => $prod['name'],
                'slug'             => $prod['slug'] ?? $id,
                'subtitle'         => $prod['subtitle'],
                'shortDescription' => $prod['short_description'],
                'fullDescription'  => $prod['full_description'],
                'cocoaPercentage'  => $prod['cocoa_percentage'],
                'category'         => $prod['category'],
                'bgTheme'          => $prod['bg_theme'],
                'imageTag'         => $prod['image_tag'],
                'sizes'            => $sizesMapped,
                'ingredients'      => $ingredients,
                'tastingNotes'     => $tastingNotes,
                'images'           => $imageUrls,
                'discountPrice'    => $prod['discount_price'] ? (float)$prod['discount_price'] : null,
                'stockQuantity'    => $invByItem[$id] ?? (int)($prod['stock_quantity'] ?? 0),
                'sku'              => $prod['sku'],
                'status'           => $prod['status'] ?? 'Active',
                'tags'             => $tags,
                'categoryId'       => $prod['category_id'] !== null ? (int)$prod['category_id'] : null,
                'imageList'        => $imageList,
            ];
        }, $products);

        http_response_code(200);
        echo json_encode($formatted);

    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(['error' => 'Failed to fetch products', 'details' => $e->getMessage()]);
    }

// ── PUT: Update product status (admin) or a product size price ─────────────
} elseif ($method === 'PUT') {
    $body = json_decode(file_get_contents('php://input'), true);
    $id   = $body['id'] ?? null;

    // Status toggle: { id, status: 'Active' | 'Inactive' } — admin only
    if (isset($body['status'])) {
        $user = requireRole('admin');

        if (!$id || !in_array($body['status'], ['Active', 'Inactive'], true)) {
            http_response_code(400);
            echo json_encode(['error' => 'id and a valid status (Active|Inactive) are required']);
            exit();
        }

        try {
            $stmt = $pdo->prepare("UPDATE products SET status = :status WHERE id = :id");
            $stmt->execute([':status' => $body['status'], ':id' => $id]);
            $updated = $stmt->rowCount();

            logAudit('update_product_status', 'product', null, $user['id'], ['product_id' => $id, 'status' => $body['status']]);

            http_response_code(200);
            echo json_encode(['success' => true, 'id' => $id, 'status' => $body['status'], 'changed' => $updated > 0]);
        } catch (PDOException $e) {
            http_response_code(500);
            echo json_encode(['error' => 'Failed to update status', 'details' => $e->getMessage()]);
        }
        exit();
    }

    // ── Product edit: { action: 'update', id, ...fields, sizes? } ────────────
    if (($body['action'] ?? '') === 'update') {
        $user = requireRole('admin');

        if (!$id) {
            http_response_code(400);
            echo json_encode(['error' => 'id is required']);
            exit();
        }

        $exists = $pdo->prepare("SELECT id FROM products WHERE id = :id");
        $exists->execute([':id' => $id]);
        if (!$exists->fetch()) {
            http_response_code(404);
            echo json_encode(['error' => "Product $id not found"]);
            exit();
        }

        $fieldMap = [
            'name'             => 'name',
            'subtitle'         => 'subtitle',
            'shortDescription' => 'short_description',
            'fullDescription'  => 'full_description',
            'discountPrice'    => 'discount_price',
            'tags'             => 'tags',
            'status'           => 'status',
            'sku'              => 'sku',
        ];

        $fields = [];
        $params = [':id' => $id];

        foreach ($fieldMap as $inputKey => $dbCol) {
            if (!array_key_exists($inputKey, $body)) {
                continue;
            }
            $value = $body[$inputKey];

            // tags arrives as an array from the editor but is stored comma-separated (TEXT)
            if ($inputKey === 'tags') {
                if (is_array($value)) {
                    $value = implode(', ', array_filter(array_map('trim', $value), fn($t) => $t !== ''));
                }
                $value = ($value === null || trim((string)$value) === '') ? null : (string)$value;
            } elseif (is_array($value)) {
                http_response_code(400);
                echo json_encode(['error' => "$inputKey must be a string"]);
                exit();
            }

            if ($inputKey === 'status') {
                if (!in_array($value, ['Active', 'Inactive'], true)) {
                    http_response_code(400);
                    echo json_encode(['error' => 'status must be Active or Inactive']);
                    exit();
                }
            }
            if ($inputKey === 'name' && trim((string)$value) !== '' && strlen(trim((string)$value)) < 3) {
                http_response_code(400);
                echo json_encode(['error' => 'name must be at least 3 characters']);
                exit();
            }
            if ($inputKey === 'discountPrice' && $value !== null && $value !== '' && !is_numeric($value)) {
                http_response_code(400);
                echo json_encode(['error' => 'discountPrice must be a number or null']);
                exit();
            }

            $fields[] = "$dbCol = :$dbCol";
            if ($inputKey === 'discountPrice') {
                $params[":$dbCol"] = ($value === null || $value === '') ? null : (float)$value;
            } else {
                $params[":$dbCol"] = $value === null ? null : (string)$value;
            }
        }

        // Category change: keep legacy `category` text column in sync
        if (array_key_exists('categoryId', $body)) {
            $catId = $body['categoryId'];
            if ($catId === null || $catId === '') {
                $fields[] = 'category_id = :category_id';
                $params[':category_id'] = null;
            } else {
                if (!is_numeric($catId)) {
                    http_response_code(400);
                    echo json_encode(['error' => 'categoryId must be a number or null']);
                    exit();
                }
                $catStmt = $pdo->prepare('SELECT name FROM categories WHERE id = :cid');
                $catStmt->execute([':cid' => (int)$catId]);
                $catName = $catStmt->fetchColumn();
                if (!$catName) {
                    http_response_code(404);
                    echo json_encode(['error' => 'Category not found']);
                    exit();
                }
                $fields[] = 'category_id = :category_id';
                $params[':category_id'] = (int)$catId;
                $fields[] = 'category = :category';
                $params[':category'] = (string)$catName;
            }
        }

        $sizes = $body['sizes'] ?? null;

        if (empty($fields) && $sizes === null) {
            http_response_code(400);
            echo json_encode(['error' => 'No fields to update']);
            exit();
        }

        try {
            $pdo->beginTransaction();

            if (!empty($fields)) {
                $stmt = $pdo->prepare("UPDATE products SET " . implode(', ', $fields) . " WHERE id = :id");
                $stmt->execute($params);
            }

            // Replace size variants wholesale when provided
            if ($sizes !== null) {
                if (!is_array($sizes) || count($sizes) === 0) {
                    $pdo->rollBack();
                    http_response_code(422);
                    echo json_encode(['error' => 'sizes must be a non-empty array']);
                    exit();
                }
                $valid = [];
                foreach ($sizes as $s) {
                    $label = trim((string)($s['label'] ?? ''));
                    $price = $s['price'] ?? null;
                    if ($label === '' || !is_numeric($price) || (float)$price <= 0) {
                        $pdo->rollBack();
                        http_response_code(422);
                        echo json_encode(['error' => 'Each size needs a label and a price > 0']);
                        exit();
                    }
                    $valid[] = ['label' => $label, 'price' => (float)$price, 'popular' => !empty($s['isPopular']) ? 1 : 0];
                }

                // Snapshot old prices so changes land in price_history
                $oldPrices = [];
                $oldStmt = $pdo->prepare('SELECT size_label, price FROM product_sizes WHERE product_id = :id');
                $oldStmt->execute([':id' => $id]);
                foreach ($oldStmt->fetchAll() as $oldRow) {
                    $oldPrices[$oldRow['size_label']] = (float)$oldRow['price'];
                }

                $pdo->prepare("DELETE FROM product_sizes WHERE product_id = :id")->execute([':id' => $id]);
                $ins = $pdo->prepare("INSERT INTO product_sizes (product_id, size_label, price, is_popular) VALUES (:pid, :label, :price, :popular)");
                foreach ($valid as $s) {
                    $ins->execute([':pid' => $id, ':label' => $s['label'], ':price' => $s['price'], ':popular' => $s['popular']]);
                }

                $hist = $pdo->prepare("
                    INSERT INTO price_history (product_id, size_label, old_price, new_price, changed_by, source)
                    VALUES (:pid, :label, :old, :new, :by, 'sizes')
                ");
                foreach ($valid as $s) {
                    if (isset($oldPrices[$s['label']]) && abs($oldPrices[$s['label']] - $s['price']) >= 0.005) {
                        $hist->execute([
                            ':pid'   => $id,
                            ':label' => $s['label'],
                            ':old'   => $oldPrices[$s['label']],
                            ':new'   => $s['price'],
                            ':by'    => $user['id'],
                        ]);
                    }
                }
            }

            $pdo->commit();

            logAudit('update_product', 'product', null, $user['id'], ['product_id' => $id, 'fields' => array_keys($params)]);

            http_response_code(200);
            echo json_encode(['success' => true, 'id' => $id, 'updated' => array_diff(array_keys($params), [':id'])]);
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            http_response_code(500);
            echo json_encode(['error' => 'Failed to update product', 'details' => $e->getMessage()]);
        }
        exit();
    }

    // Price update: { id, sizeLabel, price }
    $user = requireRole('admin');
    try {
        $sizeLabel = $body['sizeLabel'] ?? null;
        $price     = $body['price']     ?? null;

        if (!$id || !$sizeLabel || $price === null) {
            http_response_code(400);
            echo json_encode(['error' => 'id, sizeLabel and price are required']);
            exit();
        }
        if (!is_numeric($price) || (float)$price <= 0) {
            http_response_code(400);
            echo json_encode(['error' => 'price must be a number greater than 0']);
            exit();
        }
        $price = round((float)$price, 2);

        $oldStmt = $pdo->prepare('SELECT price FROM product_sizes WHERE product_id = :id AND size_label = :size_label');
        $oldStmt->execute([':id' => $id, ':size_label' => $sizeLabel]);
        $oldPrice = $oldStmt->fetchColumn();
        if ($oldPrice === false) {
            http_response_code(404);
            echo json_encode(['error' => "Size '$sizeLabel' not found for $id"]);
            exit();
        }
        $oldPrice = (float)$oldPrice;

        $stmt = $pdo->prepare("UPDATE product_sizes SET price = :price WHERE product_id = :id AND size_label = :size_label");
        $stmt->execute([':price' => $price, ':id' => $id, ':size_label' => $sizeLabel]);

        if (abs($oldPrice - $price) >= 0.005) {
            $hist = $pdo->prepare("
                INSERT INTO price_history (product_id, size_label, old_price, new_price, changed_by, source)
                VALUES (:pid, :label, :old, :new, :by, 'manual')
            ");
            $hist->execute([':pid' => $id, ':label' => $sizeLabel, ':old' => $oldPrice, ':new' => $price, ':by' => $user['id']]);
            logAudit('update_price', 'product', null, $user['id'], [
                'product_id' => $id, 'size_label' => $sizeLabel, 'old' => $oldPrice, 'new' => $price,
            ]);
        }

        http_response_code(200);
        echo json_encode(['success' => true, 'message' => "Updated price for $id ($sizeLabel) to ₹$price", 'oldPrice' => $oldPrice, 'newPrice' => $price]);

    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(['error' => 'Failed to update price', 'details' => $e->getMessage()]);
    }

// ── DELETE: Remove one inactive product or bulk-remove inactive ────────────
} elseif ($method === 'DELETE') {
    $user = requireRole('admin');
    $input = getInput();

    // Single product: { id } — only Inactive products, guarded against reward links
    $singleId = trim((string)($input['id'] ?? ''));
    if ($singleId !== '') {
        try {
            $chk = $pdo->prepare('SELECT status FROM products WHERE id = :id');
            $chk->execute([':id' => $singleId]);
            $status = $chk->fetchColumn();
            if ($status === false) {
                fail(404, "Product $singleId not found");
            }
            if ($status === 'Active') {
                fail(400, 'Deactivate the product before deleting it');
            }

            $rp = $pdo->prepare('SELECT COUNT(*) FROM reward_programs WHERE trigger_product_id = :id');
            $rp->execute([':id' => $singleId]);
            if ((int)$rp->fetchColumn() > 0) {
                fail(409, 'Product is linked to a reward program — unlink it before deleting');
            }

            $del = $pdo->prepare("DELETE FROM products WHERE id = :id AND status = 'Inactive'");
            $del->execute([':id' => $singleId]);
            if ($del->rowCount() === 0) {
                fail(409, "Product $singleId could not be deleted");
            }

            logAudit('delete_product', 'product', null, $user['id'], ['product_id' => $singleId]);

            http_response_code(200);
            echo json_encode(['success' => true, 'deleted' => 1, 'id' => $singleId]);
        } catch (PDOException $e) {
            http_response_code(500);
            echo json_encode(['error' => 'Failed to delete product', 'details' => $e->getMessage()]);
        }
        exit();
    }

    // Bulk: { inactiveOnly: true } — remove every inactive product
    if (empty($input['inactiveOnly'])) {
        http_response_code(400);
        echo json_encode(['error' => 'id or inactiveOnly is required']);
        exit();
    }

    try {
        $stmt = $pdo->prepare("DELETE FROM products WHERE status = 'Inactive'");
        $stmt->execute();
        $deleted = $stmt->rowCount();

        logAudit('delete_inactive_products', 'product', null, $user['id'], ['deleted' => $deleted]);

        http_response_code(200);
        echo json_encode(['success' => true, 'deleted' => $deleted]);
    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(['error' => 'Failed to delete products', 'details' => $e->getMessage()]);
    }

} else {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
}
?>
