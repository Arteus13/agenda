<?php
// ==========================================================
// EN-TÊTES CORS & JSON
// ==========================================================
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, PATCH, PUT, DELETE, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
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
// VÉRIFICATION DU TOKEN BEARER (Compatible constante ou variable)
// ==========================================================
$configuredToken = defined('API_TOKEN')
    ? API_TOKEN
    : (defined('API_SECRET_TOKEN') ? API_SECRET_TOKEN : ($api_token ?? $token ?? 'ethan'));

$headers = function_exists('getallheaders') ? getallheaders() : [];
$authHeader = $headers['Authorization']
    ?? $headers['authorization']
    ?? $_SERVER['HTTP_AUTHORIZATION']
    ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
    ?? '';

$providedToken = '';
if (!empty($authHeader)) {
    if (preg_match('/^Bearer\s+(.*)$/i', trim($authHeader), $matches)) {
        $providedToken = trim($matches[1]);
    } else {
        $providedToken = trim($authHeader);
    }
} elseif (!empty($_GET['token'])) {
    $providedToken = trim($_GET['token']);
} elseif (!empty($_GET['api_token'])) {
    $providedToken = trim($_GET['api_token']);
} elseif (!empty($_SERVER['HTTP_X_API_KEY'])) {
    $providedToken = trim($_SERVER['HTTP_X_API_KEY']);
}

$expectedToken = 'Bearer ' . $configuredToken;

if (
    $providedToken === '' ||
    (!hash_equals($configuredToken, $providedToken) && !hash_equals($expectedToken, trim($authHeader)))
) {
    http_response_code(401);
    echo json_encode(['error' => 'Non autorisé : Token invalide ou manquant']);
    exit;
}

// ==========================================================
// CONNEXION PDO MYSQL (Compatible constantes ou $pdo existant)
// ==========================================================
if (!isset($pdo)) {
    try {
        $host = defined('DB_HOST') ? DB_HOST : ($host ?? $db_host ?? 'localhost');
        $name = defined('DB_NAME') ? DB_NAME : ($dbname ?? $db_name ?? 'agenda');
        $user = defined('DB_USER') ? DB_USER : ($username ?? $db_user ?? 'root');
        $pass = defined('DB_PASS') ? DB_PASS : ($password ?? $db_pass ?? 'root');

        $dsn = "mysql:host=$host;dbname=$name;charset=utf8mb4";
        $pdo = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    } catch (Throwable $e) {
        http_response_code(500);
        echo json_encode(['error' => 'Erreur DB : ' . $e->getMessage()]);
        exit;
    }
}
// ==========================================================
// 1. GET : RÉCUPÉRER LES TÂCHES / ÉVÉNEMENTS
// ==========================================================
if ($method === 'GET') {
    // Filtre optionnel par date (?date=YYYY-MM-DD) ou tout récupérer
    if (!empty($_GET['date']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['date'])) {
        $stmt = $pdo->prepare("
            SELECT * FROM tasks 
            WHERE due_date = ? 
            ORDER BY is_done ASC, start_time IS NULL ASC, start_time ASC, id DESC
        ");
        $stmt->execute([$_GET['date']]);
    } else {
        $stmt = $pdo->query("
            SELECT * FROM tasks 
            ORDER BY due_date ASC, is_done ASC, start_time IS NULL ASC, start_time ASC, id DESC
        ");
    }

    echo json_encode($stmt->fetchAll());
    exit;
}

// ==========================================================
// 2. POST : AJOUTER UN ÉVÉNEMENT À LA DATE CHOISIE
// ==========================================================
if ($method === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    $title = trim($data['title'] ?? '');

    if ($title === '') {
        http_response_code(400);
        echo json_encode(['error' => 'Le titre est obligatoire']);
        exit;
    }

    // Valide le format YYYY-MM-DD envoyé par le calendrier, sinon prend aujourd'hui
    $rawDate = trim($data['due_date'] ?? '');
    $dueDate = preg_match('/^\d{4}-\d{2}-\d{2}$/', $rawDate) ? $rawDate : date('Y-m-d');

    // Valide l'heure éventuelle (HH:MM ou HH:MM:SS)
    $rawStart = trim($data['start_time'] ?? '');
    $startTime = preg_match('/^\d{2}:\d{2}(:\d{2})?$/', $rawStart) ? $rawStart : null;

    $rawEnd = trim($data['end_time'] ?? '');
    $endTime = preg_match('/^\d{2}:\d{2}(:\d{2})?$/', $rawEnd) ? $rawEnd : null;

    $priority = in_array($data['priority'] ?? '', ['low', 'normal', 'high'], true)
        ? $data['priority']
        : 'normal';

    $stmt = $pdo->prepare("
        INSERT INTO tasks (title, due_date, start_time, end_time, priority, is_done) 
        VALUES (?, ?, ?, ?, ?, 0)
    ");
    $stmt->execute([$title, $dueDate, $startTime, $endTime, $priority]);

    http_response_code(201);
    echo json_encode([
        'id' => (int)$pdo->lastInsertId(),
        'title' => $title,
        'due_date' => $dueDate,
        'start_time' => $startTime,
        'end_time' => $endTime,
        'priority' => $priority,
        'is_done' => 0
    ]);
    exit;
}

// ==========================================================
// 3. PATCH / PUT : METTRE À JOUR (COCHER, DÉPLACER DE DATE, MODIFIER)
// ==========================================================
if ($method === 'PATCH' || $method === 'PUT') {
    $id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
    if ($id <= 0) {
        http_response_code(400);
        echo json_encode(['error' => 'ID invalide']);
        exit;
    }

    $data = json_decode(file_get_contents('php://input'), true) ?? [];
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
    if (array_key_exists('due_date', $data) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $data['due_date'])) {
        $fields[] = "due_date = ?";
        $params[] = $data['due_date'];
    }
    if (array_key_exists('start_time', $data)) {
        $fields[] = "start_time = ?";
        $params[] = !empty($data['start_time']) ? $data['start_time'] : null;
    }
    if (array_key_exists('priority', $data) && in_array($data['priority'], ['low', 'normal', 'high'], true)) {
        $fields[] = "priority = ?";
        $params[] = $data['priority'];
    }

    if (empty($fields)) {
        http_response_code(400);
        echo json_encode(['error' => 'Aucun champ valide à mettre à jour']);
        exit;
    }

    $params[] = $id;
    $sql = "UPDATE tasks SET " . implode(', ', $fields) . " WHERE id = ?";
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);

    echo json_encode(['status' => 'updated', 'id' => $id]);
    exit;
}

// ==========================================================
// 4. DELETE : SUPPRIMER UNE TÂCHE
// ==========================================================
if ($method === 'DELETE') {
    $id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
    if ($id <= 0) {
        http_response_code(400);
        echo json_encode(['error' => 'ID invalide']);
        exit;
    }

    $stmt = $pdo->prepare("DELETE FROM tasks WHERE id = ?");
    $stmt->execute([$id]);

    echo json_encode(['status' => 'deleted', 'id' => $id]);
    exit;
}

http_response_code(405);
echo json_encode(['error' => 'Méthode HTTP non supportée']);