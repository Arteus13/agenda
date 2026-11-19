<?php
// Bloque toute lecture directe du fichier via l'URL
if (basename($_SERVER['PHP_SELF']) === 'config.php' || basename($_SERVER['PHP_SELF']) === 'config.example.php') {
    http_response_code(403);
    exit('Accès interdit');
}

define('DB_HOST', 'localhost');      // Hôte MySQL (ex: localhost)
define('DB_NAME', 'mon_agenda');     // Nom de la base de données
define('DB_USER', 'root');           // Utilisateur MySQL
define('DB_PASS', 'root');           // Mot de passe MySQL

// Mot de passe / Token secret partagé entre l'Overlay Python, l'application React et l'API
define('API_TOKEN', 'votre_token_secret');
define('API_SECRET_TOKEN', 'votre_token_secret');
