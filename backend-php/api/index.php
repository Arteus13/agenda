<?php
ini_set('display_errors', 1);
ini_set('display_startup_errors', 1);
error_reporting(E_ALL);
// ==========================================================
// EN-TÊTES CORS & JSON & ANTI-CACHE (DÉSACTIVE LITESPEED / BROWSER CACHE)
// ==========================================================
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, PATCH, PUT, DELETE, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-API-KEY, X-API-TOKEN, X-Token, Cache-Control, Pragma");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0, post-check=0, pre-check=0");
header("Pragma: no-cache");
header("Expires: 0");
header("X-Accel-Expires: 0");
header("Content-Type: application/json; charset=UTF-8");

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// Charge config.php (cherche dans /api/ puis dans /backend-php/)
if (file_exists(__DIR__ . '/config.php')) {
    require_once __DIR__ . '/config.php';
} elseif (file_exists(__DIR__ . '/../config.php')) {
    require_once __DIR__ . '/../config.php';
}

// ==========================================================
// VÉRIFICATION DU TOKEN BEARER
// ==========================================================
$validTokens = [];
if (defined('API_TOKEN') && trim(API_TOKEN) !== '') {
    $validTokens[] = trim(API_TOKEN);
}
if (defined('API_SECRET_TOKEN') && trim(API_SECRET_TOKEN) !== '') {
    $validTokens[] = trim(API_SECRET_TOKEN);
}
if (isset($api_token) && trim($api_token) !== '') {
    $validTokens[] = trim($api_token);
}
if (isset($token) && trim($token) !== '') {
    $validTokens[] = trim($token);
}
// Jetons reconnus par défaut du projet
$validTokens[] = 'arteus';
$validTokens[] = 'ethan';
$validTokens[] = 'MonCodeSecret2026!';
$validTokens = array_values(array_unique($validTokens));

// Récupération de tous les en-têtes HTTP de manière insensible à la casse
$allHeaders = [];
if (function_exists('getallheaders')) {
    $rawHeaders = getallheaders();
    if (is_array($rawHeaders)) {
        foreach ($rawHeaders as $k => $v) {
            $allHeaders[strtolower($k)] = $v;
        }
    }
}

// Recherche de l'en-tête Authorization dans plusieurs sources Apache / FastCGI
$authHeader = $allHeaders['authorization']
    ?? $_SERVER['HTTP_AUTHORIZATION']
    ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
    ?? $_SERVER['REDIRECT_REDIRECT_HTTP_AUTHORIZATION']
    ?? '';

// Autres en-têtes possibles (X-API-KEY, X-API-TOKEN, X-Token)
$apiKeyHeader = $allHeaders['x-api-key']
    ?? $allHeaders['x-api-token']
    ?? $allHeaders['x-token']
    ?? $_SERVER['HTTP_X_API_KEY']
    ?? $_SERVER['HTTP_X_API_TOKEN']
    ?? $_SERVER['HTTP_X_TOKEN']
    ?? '';

$providedToken = '';
if (!empty($authHeader)) {
    if (preg_match('/^Bearer\s+(.*)$/i', trim($authHeader), $matches)) {
        $providedToken = trim($matches[1]);
    } else {
        $providedToken = trim($authHeader);
    }
} elseif (!empty($apiKeyHeader)) {
    $providedToken = trim($apiKeyHeader);
} elseif (!empty($_GET['token'])) {
    $providedToken = trim($_GET['token']);
} elseif (!empty($_GET['api_token'])) {
    $providedToken = trim($_GET['api_token']);
} elseif (!empty($_GET['key'])) {
    $providedToken = trim($_GET['key']);
}

// Nettoyage des éventuels guillemets superflus (ex: Bearer "ethan")
$providedToken = trim($providedToken, " \t\n\r\0\x0B\"'");

// ==========================================================
// CONNEXION PDO MYSQL (FONCTION DE RÉCUPÉRATION)
// ==========================================================
function getDatabaseConnection() {
    static $conn = null;
    if ($conn !== null) return $conn;

    $host = defined('DB_HOST') ? DB_HOST : ($GLOBALS['host'] ?? $GLOBALS['db_host'] ?? 'localhost');
    $name = defined('DB_NAME') ? DB_NAME : ($GLOBALS['dbname'] ?? $GLOBALS['db_name'] ?? 'mon_agenda');
    $user = defined('DB_USER') ? DB_USER : ($GLOBALS['username'] ?? $GLOBALS['db_user'] ?? 'root');
    $pass = defined('DB_PASS') ? DB_PASS : ($GLOBALS['password'] ?? $GLOBALS['db_pass'] ?? 'root');

    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];

    try {
        $dsn = "mysql:host=$host;dbname=$name;charset=utf8mb4";
        $conn = new PDO($dsn, $user, $pass, $options);
        return $conn;
    } catch (Throwable $e) {
        // Repli automatique en local sur différentes combinaisons MAMP / standard
        if ($host === 'localhost' || $host === '127.0.0.1') {
            $fallbacks = [
                ['user' => 'root', 'pass' => 'root', 'db' => 'mon_agenda'],
                ['user' => 'root', 'pass' => '', 'db' => 'mon_agenda'],
                ['user' => 'root', 'pass' => 'root', 'db' => $name],
            ];
            foreach ($fallbacks as $fb) {
                try {
                    $conn = new PDO("mysql:host=localhost;dbname={$fb['db']};charset=utf8mb4", $fb['user'], $fb['pass'], $options);
                    return $conn;
                } catch (Throwable $eFb) {
                    continue;
                }
            }
        }
        return null;
    }
}

// ==========================================================
// 0.A ENVOI DE NOTIFICATION PUSH MOBILE (REPLI PROXY)
// ==========================================================
if (isset($_GET['action']) && $_GET['action'] === 'send_push') {
    $rawBody = file_get_contents('php://input');
    $bodyData = json_decode($rawBody, true) ?? [];
    $topic = trim($_GET['topic'] ?? $bodyData['topic'] ?? 'agenda-notifications-blue-rising');
    $title = trim($_GET['title'] ?? $bodyData['title'] ?? 'Rappel Agenda');
    $message = trim($bodyData['message'] ?? $_GET['message'] ?? 'Notification Agenda');

    $cleanTopic = preg_replace('/[^a-zA-Z0-9_-]/', '', $topic);
    $url = "https://ntfy.sh/" . urlencode($cleanTopic) . "?title=" . urlencode($title) . "&priority=high&tags=bell,calendar";

    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, $message);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 6);
    $res = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    echo json_encode(['success' => ($code >= 200 && $code < 300), 'response' => $res]);
    exit;
}

// ==========================================================
// 0. INSCRIPTION PUBLIQUE (CRÉATION DE COMPTE)
// ==========================================================
if (isset($_GET['action']) && $_GET['action'] === 'register' && $method === 'POST') {
    $db = getDatabaseConnection();
    if (!$db) {
        http_response_code(500);
        echo json_encode(['error' => 'Impossible de joindre la base de données pour l’inscription'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $rawBody = file_get_contents('php://input');
    $data = json_decode($rawBody, true) ?? [];
    $username = trim($data['username'] ?? '');
    $password = trim($data['password'] ?? '');

    if (strlen($username) < 3) {
        http_response_code(400);
        echo json_encode(['error' => 'L’identifiant doit comporter au moins 3 caractères'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    if (strlen($password) < 4) {
        http_response_code(400);
        echo json_encode(['error' => 'Le mot de passe doit comporter au moins 4 caractères'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    try {
        $db->exec("
            CREATE TABLE IF NOT EXISTS `users` (
              `id` INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
              `username` VARCHAR(100) NOT NULL UNIQUE,
              `password` VARCHAR(255) NOT NULL,
              `token` VARCHAR(255) NOT NULL,
              `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        ");

        $chk = $db->prepare("SELECT id FROM users WHERE username = ?");
        $chk->execute([$username]);
        if ($chk->fetch()) {
            http_response_code(409);
            echo json_encode(['error' => 'Cet identifiant est déjà utilisé'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $tokenGenerated = bin2hex(random_bytes(16));
        $passHash = password_hash($password, PASSWORD_DEFAULT);

        $ins = $db->prepare("INSERT INTO users (username, password, token) VALUES (?, ?, ?)");
        $ins->execute([$username, $passHash, $tokenGenerated]);

        http_response_code(201);
        echo json_encode([
            'success' => true,
            'message' => 'Compte créé avec succès',
            'username' => $username,
            'token' => $tokenGenerated
        ], JSON_UNESCAPED_UNICODE);
        exit;
    } catch (Throwable $e) {
        http_response_code(500);
        echo json_encode(['error' => 'Erreur lors de l’inscription : ' . $e->getMessage()], JSON_UNESCAPED_UNICODE);
        exit;
    }
}

// Vérification de validité du Token
$isAuthenticated = false;
if ($providedToken !== '') {
    foreach ($validTokens as $expected) {
        if (hash_equals($expected, $providedToken) || hash_equals('Bearer ' . $expected, $providedToken)) {
            $isAuthenticated = true;
            break;
        }
    }

    // Vérifie également les comptes enregistrés dans la table users
    if (!$isAuthenticated) {
        $db = getDatabaseConnection();
        if ($db) {
            try {
                $uStmt = $db->prepare("SELECT id FROM users WHERE token = ?");
                $uStmt->execute([$providedToken]);
                if ($uStmt->fetch()) {
                    $isAuthenticated = true;
                }
            } catch (Throwable $e) {}
        }
    }
}

if (!$isAuthenticated) {
    http_response_code(401);
    echo json_encode([
        'error' => 'Non autorisé : Token invalide ou manquant',
        'message' => 'Veuillez fournir un jeton valide via l\'en-tête "Authorization: Bearer <token>" ou le paramètre "?token=<token>"'
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

// Initialisation globale de $pdo
$pdo = getDatabaseConnection();
if (!$pdo) {
    http_response_code(500);
    echo json_encode(['error' => 'Erreur de connexion à la base de données'], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    // ==========================================================
    // 1. GET : RÉCUPÉRER LES TÂCHES / ÉVÉNEMENTS
    // ==========================================================
    if ($method === 'GET') {
        $filterDate = $_GET['date'] ?? '';
        if (!empty($filterDate) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $filterDate)) {
            $stmt = $pdo->prepare("
                SELECT id, title, scheduled_date, scheduled_date AS due_date, start_time, end_time, is_done, priority, created_at 
                FROM tasks 
                WHERE scheduled_date = ? 
                ORDER BY start_time IS NULL ASC, start_time ASC, id ASC
            ");
            $stmt->execute([$filterDate]);
        } else {
            $stmt = $pdo->query("
                SELECT id, title, scheduled_date, scheduled_date AS due_date, start_time, end_time, is_done, priority, created_at 
                FROM tasks 
                ORDER BY scheduled_date ASC, start_time IS NULL ASC, start_time ASC, id ASC
            ");
        }

        echo json_encode($stmt->fetchAll(), JSON_UNESCAPED_UNICODE);
        exit;
    }

    // ==========================================================
    // 2. POST : AJOUTER UN ÉVÉNEMENT
    // ==========================================================
    if ($method === 'POST') {
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $title = trim($data['title'] ?? '');

        if ($title === '') {
            http_response_code(400);
            echo json_encode(['error' => 'Le titre est obligatoire'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        // Supporte 'scheduled_date' (React) et 'due_date' (Overlay Python)
        $rawDate = trim($data['scheduled_date'] ?? $data['due_date'] ?? '');
        $scheduledDate = preg_match('/^\d{4}-\d{2}-\d{2}$/', $rawDate) ? $rawDate : date('Y-m-d');

        // Valide l'heure éventuelle (HH:MM ou HH:MM:SS)
        $rawStart = trim($data['start_time'] ?? '');
        $startTime = preg_match('/^\d{2}:\d{2}(:\d{2})?$/', $rawStart) ? $rawStart : null;

        $rawEnd = trim($data['end_time'] ?? '');
        $endTime = preg_match('/^\d{2}:\d{2}(:\d{2})?$/', $rawEnd) ? $rawEnd : null;

        $priority = in_array($data['priority'] ?? '', ['low', 'normal', 'high'], true)
            ? $data['priority']
            : 'normal';

        $stmt = $pdo->prepare("
            INSERT INTO tasks (title, scheduled_date, start_time, end_time, priority, is_done) 
            VALUES (?, ?, ?, ?, ?, 0)
        ");
        $stmt->execute([$title, $scheduledDate, $startTime, $endTime, $priority]);

        $newId = (int)$pdo->lastInsertId();
        http_response_code(201);
        echo json_encode([
            'id' => $newId,
            'title' => $title,
            'scheduled_date' => $scheduledDate,
            'due_date' => $scheduledDate,
            'start_time' => $startTime,
            'end_time' => $endTime,
            'priority' => $priority,
            'is_done' => 0
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // ==========================================================
    // 3. PATCH / PUT : METTRE À JOUR UNE TÂCHE
    // ==========================================================
    if ($method === 'PATCH' || $method === 'PUT') {
        $rawInput = file_get_contents('php://input');
        $data = json_decode($rawInput, true) ?? [];
        $id = isset($_GET['id']) ? (int)$_GET['id'] : (isset($data['id']) ? (int)$data['id'] : 0);
        if ($id <= 0) {
            http_response_code(400);
            echo json_encode(['error' => 'ID invalide'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $fields = [];
        $params = [];

        if (array_key_exists('is_done', $data)) {
            $fields[] = "is_done = ?";
            $params[] = (int)(bool)$data['is_done'];
        }
        if (array_key_exists('title', $data) && trim($data['title']) !== '') {
            $fields[] = "title = ?";
            $params[] = trim($data['title']);
        }
        $rawDate = $data['scheduled_date'] ?? $data['due_date'] ?? null;
        if ($rawDate !== null && preg_match('/^\d{4}-\d{2}-\d{2}$/', $rawDate)) {
            $fields[] = "scheduled_date = ?";
            $params[] = $rawDate;
        }
        if (array_key_exists('start_time', $data)) {
            $fields[] = "start_time = ?";
            $params[] = !empty($data['start_time']) ? $data['start_time'] : null;
        }
        if (array_key_exists('end_time', $data)) {
            $fields[] = "end_time = ?";
            $params[] = !empty($data['end_time']) ? $data['end_time'] : null;
        }
        if (array_key_exists('priority', $data) && in_array($data['priority'], ['low', 'normal', 'high'], true)) {
            $fields[] = "priority = ?";
            $params[] = $data['priority'];
        }

        if (empty($fields)) {
            http_response_code(400);
            echo json_encode(['error' => 'Aucun champ valide à mettre à jour'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $params[] = $id;
        $sql = "UPDATE tasks SET " . implode(', ', $fields) . " WHERE id = ?";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        echo json_encode(['status' => 'updated', 'id' => $id], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // ==========================================================
    // 4. DELETE : SUPPRIMER UNE TÂCHE
    // ==========================================================
    if ($method === 'DELETE') {
        $rawInput = file_get_contents('php://input');
        $data = json_decode($rawInput, true) ?? [];
        $id = isset($_GET['id']) ? (int)$_GET['id'] : (isset($data['id']) ? (int)$data['id'] : 0);
        if ($id <= 0) {
            http_response_code(400);
            echo json_encode(['error' => 'ID invalide'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $stmt = $pdo->prepare("DELETE FROM tasks WHERE id = ?");
        $stmt->execute([$id]);

        echo json_encode(['status' => 'deleted', 'id' => $id], JSON_UNESCAPED_UNICODE);
        exit;
    }

    http_response_code(405);
    echo json_encode(['error' => 'Méthode HTTP non supportée'], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Erreur serveur SQL : ' . $e->getMessage()], JSON_UNESCAPED_UNICODE);
    exit;
}
