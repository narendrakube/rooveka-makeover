<?php
// Enable CORS headers for React Frontend
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Content-Type: application/json; charset=UTF-8");

// Handle preflight OPTIONS requests
// ($_SERVER['REQUEST_METHOD'] ?? 'GET') keeps CLI scripts (migrations, password
// reset) from emitting "Undefined array key" warnings.
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(200);
    exit();
}

/**
 * Minimal .env loader.
 *
 * PHP's built-in server (`php -S`) and CLI do NOT load .env the way most
 * frameworks do, so we read it ourselves. Real environment variables always
 * win over the file — on Vercel the values come from project settings.
 */
function roovekaLoadEnvFile(string $path): void {
    if (!is_readable($path)) {
        return;
    }
    $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        return;
    }
    foreach ($lines as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#' || $line[0] === ';') {
            continue;
        }
        $pos = strpos($line, '=');
        if ($pos === false) {
            continue;
        }
        $key = trim(substr($line, 0, $pos));
        $value = trim(substr($line, $pos + 1));
        // Strip one pair of matching surrounding quotes.
        if ($value !== '' && ($value[0] === '"' || $value[0] === "'") && substr($value, -1) === $value[0]) {
            $value = substr($value, 1, -1);
        }
        if ($key !== '' && getenv($key) === false) {
            putenv($key . '=' . $value);
            $_ENV[$key] = $value;
        }
    }
}

// Repo-root .env first, then an optional backend-local override.
roovekaLoadEnvFile(dirname(__DIR__, 2) . '/.env');
roovekaLoadEnvFile(dirname(__DIR__) . '/.env');
roovekaLoadEnvFile(__DIR__ . '/.env');

/** Read an environment variable with a default (empty string counts as unset). */
function env(string $key, string $default = ''): string {
    $value = getenv($key);
    return ($value === false || $value === '') ? $default : $value;
}

$host     = env('DB_HOST', 'localhost');
$port     = env('DB_PORT', '3306');
$dbname   = env('DB_NAME', 'rooveka_db');
$username = env('DB_USER', 'rooveka_admin');
$password = env('DB_PASSWORD', '');

$dsn = "mysql:host=$host;port=$port;dbname=$dbname;charset=utf8mb4";

$baseOptions = [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
];

// TiDB Cloud Serverless rejects plaintext connections, so TLS must be enabled.
// Setting a CA path is what actually turns TLS on for mysqlnd; pointing it at a
// trusted root bundle also lets us verify the server certificate.
$caBundle = __DIR__ . '/ca-bundle.pem';
$sslOptions = [PDO::MYSQL_ATTR_SSL_CA => $caBundle];

$pdo = null;
try {
    $pdo = new PDO($dsn, $username, $password, $baseOptions + $sslOptions);
} catch (PDOException $e) {
    // Fall back to encrypted-but-unverified TLS if the bundle is stale/missing.
    error_log('DB TLS verification failed, retrying without certificate verification: ' . $e->getMessage());
    try {
        $pdo = new PDO($dsn, $username, $password, $baseOptions + $sslOptions + [
            PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT => false,
        ]);
    } catch (PDOException $e2) {
        http_response_code(500);
        echo json_encode([
            "error" => "Database connection failed",
            "details" => $e2->getMessage()
        ]);
        exit();
    }
}
?>
