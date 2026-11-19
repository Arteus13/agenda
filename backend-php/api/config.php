<?php
// Bloque toute lecture directe du fichier via l'URL
if (basename($_SERVER['PHP_SELF']) === 'config.php') {
    http_response_code(403);
    exit('Accès interdit');
}

define('DB_HOST', 'localhost');          // Hôte MySQL de ton hébergeur
define('DB_NAME', 'mon_agenda');     // Nom de ta base phpMyAdmin
define('DB_USER', 'root');    // Utilisateur MySQL
define('DB_PASS', 'root');   // Mot de passe MySQL

// Ton mot de passe / PIN unique partagé entre ton Overlay Python et ton Téléphone
define('API_TOKEN', 'ethan');
define('API_SECRET_TOKEN', 'ethan');