const { app, BrowserWindow, globalShortcut, ipcMain, Tray, Menu, Notification, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

// Empêche d'ouvrir deux instances en même temps et gère la réactivation
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
    app.quit();
} else {
    app.on('second-instance', () => {
        if (mainWindow) {
            if (!mainWindow.isVisible()) {
                mainWindow.show();
            }
            mainWindow.focus();
            if (mainWindow.webContents) {
                mainWindow.webContents.send('window-shown');
            }
        }
    });
}

let mainWindow;
let isPinned = false;
let tray = null;
const iconPath = path.join(__dirname, 'focus_icon.ico');

function createWindow() {
    const appIcon = fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : null;

    mainWindow = new BrowserWindow({
        width: 860,
        height: 660,
        minWidth: 620,
        minHeight: 480,
        show: true,                 // Affiche la fenêtre à l'ouverture
        frame: false,               // Supprime la barre blanche Windows standard
        title: 'Calendrier',
        icon: appIcon || iconPath,  // Logo de la fenêtre et de la barre des tâches
        backgroundColor: '#050e17', // Couleur de fond Blue Rising
        opacity: 0.96,              // Légère transparence façon overlay
        alwaysOnTop: isPinned,      // Reste au-dessus des autres fenêtres
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            backgroundThrottling: false, // Maintient les timers actifs en arrière-plan
        },
    });

    if (appIcon && !appIcon.isEmpty()) {
        try {
            mainWindow.setIcon(appIcon);
        } catch (e) {}
    }

    // Charge le build React compilé s'il existe, sinon le serveur de dev Vite
    const builtIndex = path.join(__dirname, '..', 'frontend-react', 'dist', 'index.html');
    if (fs.existsSync(builtIndex)) {
        mainWindow.loadFile(builtIndex);
    } else {
        mainWindow.loadURL('http://localhost:5173');
    }

    // Quand l'utilisateur clique sur la croix, on cache la fenêtre au lieu de fermer l'app
    mainWindow.on('close', (event) => {
        if (!app.isQuiting) {
            event.preventDefault();
            mainWindow.hide();
        }
    });

    // Appuyer sur Échap masque l'overlay, F5 ou Ctrl+R recharge, Ctrl+Shift+I ouvre l'inspecteur
    mainWindow.webContents.on('before-input-event', (event, input) => {
        if (input.key === 'Escape') {
            mainWindow.hide();
        } else if (input.key === 'F5' || ((input.control || input.meta) && input.key.toLowerCase() === 'r')) {
            mainWindow.reload();
        } else if ((input.control || input.meta) && input.shift && input.key.toLowerCase() === 'i') {
            mainWindow.webContents.toggleDevTools();
        }
    });

    // Dès que la fenêtre est affichée, avertir l'interface pour actualiser la date du jour
    mainWindow.on('show', () => {
        if (mainWindow && mainWindow.webContents) {
            mainWindow.webContents.send('window-shown');
        }
    });
}

function toggleOverlay() {
    if (!mainWindow) return;
    if (mainWindow.isVisible() && mainWindow.isFocused()) {
        mainWindow.hide();
    } else {
        mainWindow.show();
        mainWindow.focus();
        if (mainWindow.webContents) {
            mainWindow.webContents.send('window-shown');
        }
    }
}

// Écoute les boutons venant de React (Épingler / Masquer)
ipcMain.handle('toggle-pin', () => {
    isPinned = !isPinned;
    if (mainWindow) {
        mainWindow.setAlwaysOnTop(isPinned);
    }
    return isPinned;
});

ipcMain.handle('get-pin', () => {
    return isPinned;
});

ipcMain.on('hide-window', () => {
    if (mainWindow) mainWindow.hide();
});

ipcMain.on('show-notification', (event, data) => {
    try {
        if (Notification.isSupported()) {
            const notif = new Notification({
                title: data.title || 'Mon Agenda',
                body: data.body || '',
                icon: iconPath,
                silent: false,
            });
            notif.on('click', () => {
                if (mainWindow) {
                    if (!mainWindow.isVisible()) mainWindow.show();
                    mainWindow.focus();
                }
            });
            notif.show();
        }
    } catch (err) {
        console.error('Erreur notification Electron:', err);
    }
});

app.whenReady().then(() => {
    createWindow();

    // Icône dans la zone de notification Windows (System Tray)
    if (fs.existsSync(iconPath)) {
        try {
            const trayIcon = nativeImage.createFromPath(iconPath);
            tray = new Tray(trayIcon);
            const contextMenu = Menu.buildFromTemplate([
                { label: 'Calendrier (AltGr + =)', click: toggleOverlay },
                { type: 'separator' },
                {
                    label: 'Quitter',
                    click: () => {
                        app.isQuiting = true;
                        app.quit();
                    }
                }
            ]);
            tray.setToolTip('Calendrier');
            tray.setContextMenu(contextMenu);
            tray.on('click', toggleOverlay);
        } catch (err) {
            console.error('Erreur initialisation Tray:', err);
        }
    }

    // Raccourci global Windows : AltGr + = (CommandOrControl+Alt+= sous Windows)
    const ok = globalShortcut.register('CommandOrControl+Alt+=', toggleOverlay);
    if (!ok) {
        console.error('Impossible d’enregistrer le raccourci AltGr + =');
    }
});

app.on('window-all-closed', (e) => {
    // Ne pas quitter sous Windows pour permettre à l'overlay de rester actif en arrière-plan
    if (e) e.preventDefault();
});

app.on('will-quit', () => {
    globalShortcut.unregisterAll();
});
