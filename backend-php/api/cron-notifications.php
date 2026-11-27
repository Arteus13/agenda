<?php
// ==========================================================
// CRON NOTIFICATIONS — AGENDA BLUE RISING
// ==========================================================
// Ce script est exécuté automatiquement chaque minute (ex: Cron Hostinger ou cron-job.org)
// Il envoie une notification PUSH sur le téléphone MÊME SI LE PC EST ÉTEINT !

header("Content-Type: application/json; charset=UTF-8");
header("Cache-Control: no-store, no-cache, must-revalidate");

if (file_exists(__DIR__ . '/config.php')) {
    require_once __DIR__ . '/config.php';
} elseif (file_exists(__DIR__ . '/../config.php')) {
    require_once __DIR__ . '/../config.php';
}

$host = defined('DB_HOST') ? DB_HOST : ($GLOBALS['host'] ?? 'localhost');
$name = defined('DB_NAME') ? DB_NAME : ($GLOBALS['dbname'] ?? 'mon_agenda');
$user = defined('DB_USER') ? DB_USER : ($GLOBALS['username'] ?? 'root');
$pass = defined('DB_PASS') ? DB_PASS : ($GLOBALS['password'] ?? 'root');

try {
    $pdo = new PDO("mysql:host=$host;dbname=$name;charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
} catch (Throwable $e) {
    // Repli local
    try {
        $pdo = new PDO("mysql:host=localhost;dbname=mon_agenda;charset=utf8mb4", "root", "root", [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
    } catch (Throwable $e2) {
        http_response_code(500);
        echo json_encode(['error' => 'Erreur connexion BDD : ' . $e2->getMessage()]);
        exit;
    }
}

// Table de suivi des notifications envoyées pour éviter les doublons
try {
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `sent_notifications` (
            `id` INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            `task_id` INT UNSIGNED NOT NULL,
            `notif_date` DATE NOT NULL,
            `notif_time` VARCHAR(10) NOT NULL,
            `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY `idx_task_day_time` (`task_id`, `notif_date`, `notif_time`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ");
} catch (Throwable $e) {}

// Date et heure actuelles
$currentDate = date('Y-m-d');
$currentTime = date('H:i');

// Canal mobile (topic ntfy passé par paramètre ou par défaut)
$topic = isset($_GET['topic']) && trim($_GET['topic']) !== '' 
    ? trim($_GET['topic']) 
    : 'agenda-notifications-blue-rising';

// Recherche des tâches prévues aujourd'hui à cette minute précise qui ne sont pas faites
$stmt = $pdo->prepare("
    SELECT t.id, t.title, t.start_time, t.scheduled_date 
    FROM tasks t
    LEFT JOIN sent_notifications sn 
        ON sn.task_id = t.id AND sn.notif_date = t.scheduled_date
    WHERE t.scheduled_date = ? 
      AND t.start_time IS NOT NULL 
      AND t.is_done = 0
      AND SUBSTRING(t.start_time, 1, 5) = ?
      AND sn.id IS NULL
");
$stmt->execute([$currentDate, $currentTime]);
$tasks = $stmt->fetchAll();

$sentCount = 0;
foreach ($tasks as $task) {
    $title = $task['title'];
    $timeFormatted = substr($task['start_time'], 0, 5);

    // Envoi de la notification Push via ntfy.sh (gratuit, direct sur smartphone)
    $ch = curl_init("https://ntfy.sh/" . urlencode($topic));
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, "Rappel : {$title} prévu à {$timeFormatted}");
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        "Title: " . utf8_decode("⏰ C'est l'heure : " . $title),
        "Priority: high",
        "Tags: alarm_clock,calendar"
    ]);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 6);
    curl_exec($ch);
    curl_close($ch);

    // Enregistre que la notification a bien été émise
    try {
        $ins = $pdo->prepare("INSERT IGNORE INTO sent_notifications (task_id, notif_date, notif_time) VALUES (?, ?, ?)");
        $ins->execute([$task['id'], $currentDate, $timeFormatted]);
        $sentCount++;
    } catch (Throwable $e) {}
}

echo json_encode([
    'status' => 'success',
    'date' => $currentDate,
    'time' => $currentTime,
    'notified_count' => $sentCount,
    'topic' => $topic
], JSON_UNESCAPED_UNICODE);
