# 📅 Mon Agenda — Calendrier & Planning

Application complète de gestion d'agenda et de planning synchronisée entre un **Backend PHP / MySQL**, un **Overlay Desktop Windows (Python)** et un **Frontend Web / Mobile (React + Vite)**.

---

## 🏗️ Architecture du Projet

```text
agenda/
├── backend-php/          # API REST PHP & scripts SQL
│   ├── api/
│   │   ├── config.php    # Configuration locale & token secret
│   │   └── index.php     # Points d'accès API (GET, POST, PATCH, DELETE)
│   ├── database.sql      # Schéma de la base de données MySQL
│   └── .htaccess         # Configuration Apache & CORS
├── desktop-overlay/      # Application Desktop Windows (CustomTkinter)
│   ├── overlay.py        # Fenêtre flottante accessible via raccourci
│   └── requirements.txt  # Dépendances Python
└── frontend-react/       # Interface Web / Mobile (React 19 + Vite)
    ├── src/
    └── package.json
```

---

## 🚀 Installation & Démarrage

### 1. Base de données & Backend PHP (MAMP / XAMPP / Apache)

1. Démarrez les serveurs Apache et MySQL (via MAMP).
2. Importez le fichier `backend-php/database.sql` dans votre gestionnaire de base de données (phpMyAdmin).
3. Copiez `backend-php/api/config.example.php` vers `backend-php/api/config.php` et adaptez vos identifiants si besoin :
   ```php
   define('DB_HOST', 'localhost');
   define('DB_NAME', 'mon_agenda');
   define('DB_USER', 'root');
   define('DB_PASS', 'root');
   define('API_TOKEN', 'ethan');
   ```

### 2. Desktop Overlay (Python)

1. Ouvrez un terminal dans le dossier `desktop-overlay/`.
2. Installez les dépendances :
   ```bash
   pip install -r requirements.txt
   ```
3. Lancez l'overlay :
   ```bash
   python overlay.py
   ```
   > **Raccourci par défaut** : `Alt Gr + =` pour afficher / masquer l'overlay à tout moment.

### 3. Frontend Web (React + Vite)

1. Ouvrez un terminal dans le dossier `frontend-react/`.
2. Installez les paquets npm :
   ```bash
   npm install
   ```
3. Lancez le serveur de développement :
   ```bash
   npm run dev
   ```

---

## 🔒 Authentification

Les requêtes vers l'API sont sécurisées à l'aide d'un en-tête `Authorization: Bearer <TOKEN>`.
Le token configuré dans `config.php` doit correspondre au token de l'Overlay Python et du client Web.
