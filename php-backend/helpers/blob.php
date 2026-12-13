<?php
/**
 * Product image storage — dual-mode (see deployment_plan.md §12.3).
 *
 *   BLOB_READ_WRITE_TOKEN set    → Vercel Blob (public store), returns an absolute CDN URL
 *   BLOB_READ_WRITE_TOKEN empty  → local filesystem, returns a relative path
 *                                  (`uploads/products/…`) resolved by resolveImageUrl()
 *
 * The Blob calls replicate the contract used by the official `@vercel/blob` SDK:
 *   PUT  https://vercel.com/api/blob/?pathname=…   (raw bytes)
 *   POST https://vercel.com/api/blob/delete        ({"urls":[…]})
 * with headers authorization / x-api-version / x-vercel-blob-store-id.
 */

require_once __DIR__ . '/../config/db.php'; // provides env()

const ROOVEKA_BLOB_API      = 'https://vercel.com/api/blob';
const ROOVEKA_BLOB_VERSION  = '13';

function blobEnabled(): bool {
    $token = getenv('BLOB_READ_WRITE_TOKEN');
    return is_string($token) && $token !== '';
}

/** `vercel_blob_rw_<storeId>_<secret>` → `<storeId>` (mirrors the JS SDK parser). */
function blobStoreId(string $token): string {
    $parts = explode('_', $token);
    return $parts[3] ?? '';
}

/**
 * @return array decoded JSON response
 * @throws RuntimeException on transport or non-2xx responses
 */
function blobApi(string $pathAndQuery, string $method, ?string $body = null, array $extraHeaders = []): array {
    $token = getenv('BLOB_READ_WRITE_TOKEN');
    if (!$token) {
        throw new RuntimeException('BLOB_READ_WRITE_TOKEN is not configured.');
    }

    $headers = array_merge([
        'authorization: Bearer ' . $token,
        'x-api-version: ' . ROOVEKA_BLOB_VERSION,
        'x-vercel-blob-store-id: ' . blobStoreId($token),
    ], $extraHeaders);

    $ch = curl_init(ROOVEKA_BLOB_API . $pathAndQuery);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST  => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 60,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_HTTPHEADER     => $headers,
    ]);
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    }

    $response = curl_exec($ch);
    $status   = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error    = curl_error($ch);
    curl_close($ch);

    if ($response === false) {
        throw new RuntimeException('Blob request failed: ' . $error);
    }
    $decoded = json_decode((string) $response, true);
    if ($status < 200 || $status >= 300) {
        $message = is_array($decoded)
            ? ($decoded['error']['message'] ?? json_encode($decoded))
            : (string) $response;
        throw new RuntimeException("Blob API HTTP {$status}: {$message}");
    }
    return is_array($decoded) ? $decoded : [];
}

/**
 * Persist an uploaded image.
 *
 * @param string $tmpPath PHP upload tmp file (or any readable file)
 * @param string $ext     file extension, e.g. "jpg"
 * @return string value to store in product_images.image_path
 * @throws RuntimeException when the image cannot be stored
 */
function imageStorePut(string $tmpPath, string $ext): string {
    $filename = uniqid('prod_', true) . '.' . strtolower($ext);

    if (!blobEnabled()) {
        $dir = dirname(__DIR__) . '/uploads/products/';
        if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) {
            throw new RuntimeException('Failed to create uploads directory.');
        }
        // move_uploaded_file() only accepts real HTTP uploads; fall back to a
        // plain copy so CLI-driven tests keep working.
        $moved = is_uploaded_file($tmpPath)
            ? move_uploaded_file($tmpPath, $dir . $filename)
            : copy($tmpPath, $dir . $filename);
        if (!$moved) {
            throw new RuntimeException('Failed to save uploaded image. Check server write permissions.');
        }
        return 'uploads/products/' . $filename;
    }

    $bytes = file_get_contents($tmpPath);
    if ($bytes === false) {
        throw new RuntimeException('Failed to read uploaded image.');
    }
    $mime = function_exists('mime_content_type') ? (mime_content_type($tmpPath) ?: '') : '';
    if ($mime === '') {
        $mime = 'application/octet-stream';
    }

    $pathname = 'products/' . $filename;
    $result = blobApi(
        '/?pathname=' . rawurlencode($pathname),
        'PUT',
        $bytes,
        [
            'x-vercel-blob-access: public',
            'x-content-type: ' . $mime,
        ]
    );

    $url = $result['url'] ?? '';
    if ($url === '') {
        throw new RuntimeException('Blob upload returned no URL.');
    }
    return $url;
}

/**
 * Best-effort removal of a previously stored image. Never throws.
 *
 * @param string $stored value previously returned by imageStorePut()
 */
function imageStoreDelete(string $stored): void {
    if ($stored === '') {
        return;
    }

    if (preg_match('#^https?://#i', $stored)) {
        if (!blobEnabled()) {
            return; // token gone — nothing we can safely do
        }
        try {
            blobApi('/delete', 'POST', json_encode(['urls' => [$stored]]), [
                'content-type: application/json',
            ]);
        } catch (Throwable $e) {
            error_log('Blob delete failed for ' . $stored . ': ' . $e->getMessage());
        }
        return;
    }

    // Local relative path
    $full = dirname(__DIR__) . '/' . ltrim($stored, '/');
    if (is_file($full)) {
        @unlink($full);
    }
}
