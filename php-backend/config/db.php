<?php
// Enable CORS headers for React Frontend
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Content-Type: application/json; charset=UTF-8");

// Handle preflight OPTIONS requests
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}
/*
$host = 'localhost';
$port = '3306';
$dbname = 'rooveka_db';
$username = 'rooveka_admin';
$password = 'Rooveka@SecurePass123';
*/

$host = 'gateway01.ap-southeast-1.prod.aws.tidbcloud.com';
$port = '4000';
$dbname = 'rooveka_db';
$username = '3mGnHevEvNNEn5q.root';
$password = 'i4kgsY8KylQllSr5';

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