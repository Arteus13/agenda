import { useState, useEffect, useRef, useMemo } from 'react';
import './App.css';
import focusIcon from './assets/focus_icon.ico';

const isLocalEnv = import.meta.env.DEV || window.location.protocol === 'file:';
const API_URL = import.meta.env.DEV
  ? 'http://localhost/agenda/backend-php/api/index.php'
  : 'https://sioslam.com/27_PHILI/agenda/backend-php/api/index.php';

const JOURS_COURTS = ['LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM', 'DIM'];
const JOURS_LONGS = ['LUNDI', 'MARDI', 'MERCREDI', 'JEUDI', 'VENDREDI', 'SAMEDI', 'DIMANCHE'];
const MOIS_LONGS = [
  'JANVIER', 'FÉVRIER', 'MARS', 'AVRIL', 'MAI', 'JUIN',
  'JUILLET', 'AOÛT', 'SEPTEMBRE', 'OCTOBRE', 'NOVEMBRE', 'DÉCEMBRE'
];
const TIME_SLOTS = [];
for (let h = 0; h < 24; h++) {
  const hh = String(h).padStart(2, '0');
  TIME_SLOTS.push(`${hh}:00`);
  TIME_SLOTS.push(`${hh}:15`);
  TIME_SLOTS.push(`${hh}:30`);
  TIME_SLOTS.push(`${hh}:45`);
}
function toIsoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDate(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

// Compare deux listes de tâches pour éviter tout re-render si aucune modification
function areTasksEqual(listA, listB) {
  if (listA === listB) return true;
  if (!Array.isArray(listA) || !Array.isArray(listB)) return false;
  if (listA.length !== listB.length) return false;
  const mapA = new Map();
  for (const a of listA) {
    mapA.set(Number(a.id), a);
  }
  for (const b of listB) {
    const a = mapA.get(Number(b.id));
    if (!a) return false;
    if (
      Number(a.is_done) !== Number(b.is_done) ||
      a.title !== b.title ||
      a.start_time !== b.start_time ||
      (a.due_date || a.scheduled_date) !== (b.due_date || b.scheduled_date) ||
      a.priority !== b.priority
    ) {
      return false;
    }
  }
  return true;
}

// Icônes SVG vectorielles standard (remplace les emojis)
function EyeIcon({ size = 18, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon({ size = 18, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

function AlertIcon({ size = 16, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

function CheckCircleIcon({ size = 16, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

function BellIcon({ size = 16, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('agenda_token') || sessionStorage.getItem('agenda_token') || '');
  const [usernameInput, setUsernameInput] = useState(() => localStorage.getItem('agenda_username') || '');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(() => !!(localStorage.getItem('agenda_token') || sessionStorage.getItem('agenda_token')));
  const [error, setError] = useState('');

  // États Inscription (Créer un compte)
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  // États Electron (par défaut en LIBRE)
  const isElectron = !!window.electronAPI?.isElectron;
  const [isPinned, setIsPinned] = useState(false);

  // États Calendrier & Tâches
  const [todayStr, setTodayStr] = useState(() => toIsoDate(new Date()));
  const [selectedDate, setSelectedDate] = useState(() => toIsoDate(new Date()));
  const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => new Date().getMonth());
  const [calendarOpen, setCalendarOpen] = useState(true);

  // États Notifications & Rappels automatiques (Windows & Téléphone)
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [phoneTopic, setPhoneTopic] = useState(() => {
    return localStorage.getItem('agenda_phone_topic') ||
      `agenda-${(localStorage.getItem('agenda_username') || 'perso').toLowerCase().replace(/[^a-z0-9]/g, '') || 'focus'}`;
  });
  const [testSentStatus, setTestSentStatus] = useState('');
  const notifiedAlarmsRef = useRef(new Set());

  // Récupère les alarmes déjà émises pour éviter tout doublon
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem('agenda_notified_alarms');
      if (stored) {
        const arr = JSON.parse(stored);
        if (Array.isArray(arr)) {
          notifiedAlarmsRef.current = new Set(arr);
        }
      }
    } catch {}
  }, []);

  // Fonction de réinitialisation vers la date du jour actuelle
  const resetToToday = (dateObj = new Date()) => {
    const todayIso = toIsoDate(dateObj);
    setTodayStr(todayIso);
    setSelectedDate(todayIso);
    setViewYear(dateObj.getFullYear());
    setViewMonth(dateObj.getMonth());
  };

  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);

  // Protection contre les retours réseau en retard (évite réapparition ou désactivation de case)
  const pendingDeletesRef = useRef(new Map()); // id -> expireTimestamp
  const pendingTogglesRef = useRef(new Map()); // id -> { is_done, expireTimestamp }
  const isInitialLoadRef = useRef(true);

  // Formulaire d'ajout rapide
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('');
  const [priority, setPriority] = useState('normal');

  const inputRef = useRef(null);

  useEffect(() => {
    if (!isAuthenticated) return;

    // 1. Chargement initial
    fetchTasks();
    setTimeout(() => inputRef.current?.focus(), 100);

    // 2. Écoute directe du raccourci overlay Electron (AltGr + =)
    const unsubscribeShown = window.electronAPI?.onWindowShown?.(() => {
      resetToToday();
      fetchTasks(undefined, true);
      setTimeout(() => inputRef.current?.focus(), 50);
    });

    // 3. Rafraîchit dès qu'on affiche l'overlay ou revient sur l'onglet
    const handleFocus = () => {
      const now = new Date();
      const currentIso = toIsoDate(now);
      setTodayStr((prevToday) => {
        if (prevToday !== currentIso) {
          setSelectedDate((prevSelected) => (prevSelected === prevToday ? currentIso : prevSelected));
          setViewYear(now.getFullYear());
          setViewMonth(now.getMonth());
          return currentIso;
        }
        return prevToday;
      });
      fetchTasks(undefined, true);
    };

    const handleVisibility = () => {
      if (!document.hidden) {
        handleFocus();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    // 4. Synchronisation silencieuse, détection passage à minuit et vérification des alarmes (2.5s)
    const interval = setInterval(() => {
      const now = new Date();
      const currentIso = toIsoDate(now);
      setTodayStr((prevToday) => {
        if (prevToday !== currentIso) {
          setSelectedDate((prevSelected) => (prevSelected === prevToday ? currentIso : prevSelected));
          setViewYear(now.getFullYear());
          setViewMonth(now.getMonth());
          return currentIso;
        }
        return prevToday;
      });

      fetchTasks(undefined, true);
      checkUpcomingAlarms();
    }, 2500);

    return () => {
      if (unsubscribeShown) unsubscribeShown();
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      clearInterval(interval);
    };
  }, [isAuthenticated, token, tasks, phoneTopic]);

  // Fonction robuste d'envoi de notification mobile (avec encodage sécurisé & fallback serveur)
  const sendPhonePush = async (topic, notifTitle, messageText) => {
    const cleanTopic = (topic || phoneTopic || 'agenda-notifications-blue-rising').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    const safeTitle = encodeURIComponent(notifTitle || 'Rappel Agenda');
    const safeMsg = messageText || 'Événement prévu dans votre agenda.';
    const directUrl = `https://ntfy.sh/${cleanTopic}?title=${safeTitle}&priority=high&tags=alarm_clock,calendar`;

    try {
      // 1. Envoi direct via URL query parameters (évite les erreurs d'en-têtes HTTP non-ASCII du navigateur)
      const res = await fetch(directUrl, {
        method: 'POST',
        body: safeMsg,
      });
      if (res.ok) return true;
      throw new Error('Erreur statut HTTP ' + res.status);
    } catch (directErr) {
      // 2. Repli serveur : envoi via l'API PHP (aucun blocage réseau ou CORS possible)
      try {
        const sep = API_URL.includes('?') ? '&' : '?';
        const proxyUrl = `${API_URL}${sep}action=send_push&topic=${cleanTopic}&title=${safeTitle}&_t=${Date.now()}`;
        const proxyRes = await fetch(proxyUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: safeMsg }),
        });
        return proxyRes.ok;
      } catch (proxyErr) {
        throw new Error('Échec d’envoi de la notification');
      }
    }
  };

  // --- SURVEILLANCE DES HORAIRES ET DÉCLENCHEMENT DES RAPPELS (PC & TÉLÉPHONE) ---
  const checkUpcomingAlarms = () => {
    if (!tasks || tasks.length === 0) return;

    const now = new Date();
    const currentIso = toIsoDate(now);
    const nowHours = now.getHours();
    const nowMinutes = now.getMinutes();
    const nowTotalMins = nowHours * 60 + nowMinutes;

    tasks.forEach((t) => {
      const taskDate = t.due_date || t.scheduled_date;
      if (taskDate !== currentIso || !t.start_time || Number(t.is_done) === 1) {
        return;
      }

      const [th, tm] = t.start_time.split(':').map(Number);
      const taskTotalMins = th * 60 + tm;

      const diffMins = nowTotalMins - taskTotalMins;
      // Se déclenche à l'heure prévue (entre 0 et 2 minutes de tolérance)
      if (diffMins >= 0 && diffMins <= 2) {
        const timeKey = t.start_time.slice(0, 5);
        const alarmKey = `${currentIso}_${t.id}_${timeKey}`;

        if (!notifiedAlarmsRef.current.has(alarmKey)) {
          notifiedAlarmsRef.current.add(alarmKey);
          try {
            sessionStorage.setItem('agenda_notified_alarms', JSON.stringify([...notifiedAlarmsRef.current]));
          } catch {}

          const notifTitle = `⏰ C'est l'heure : ${t.title}`;
          const notifBody = `Rappel prévu pour ${timeKey} aujourd'hui.`;

          // 1. Notification Windows Native (sur votre PC)
          if (window.electronAPI?.showNotification) {
            window.electronAPI.showNotification({
              title: notifTitle,
              body: notifBody,
            });
          } else if ('Notification' in window && Notification.permission === 'granted') {
            new Notification(notifTitle, {
              body: notifBody,
              icon: focusIcon,
            });
          }

          // 2. Notification Téléphone (via Push instantané)
          sendPhonePush(
            phoneTopic,
            `C'est l'heure : ${t.title}`,
            `Votre tâche « ${t.title} » est prévue maintenant (${timeKey}).`
          ).catch(() => {});
        }
      }
    });
  };

  const handleTestWindowsNotification = () => {
    if (window.electronAPI?.showNotification) {
      window.electronAPI.showNotification({
        title: '🔔 Test Notification Windows',
        body: 'Parfait ! Vos alertes Windows de l’agenda fonctionnent parfaitement.',
      });
      setTestSentStatus('✅ Notification Windows envoyée sur votre écran !');
    } else if ('Notification' in window) {
      Notification.requestPermission().then((perm) => {
        if (perm === 'granted') {
          new Notification('🔔 Test Notification', {
            body: 'Parfait ! Les alertes fonctionnent sur votre navigateur.',
            icon: focusIcon,
          });
          setTestSentStatus('✅ Notification envoyée !');
        } else {
          setTestSentStatus('⚠️ Veuillez autoriser les notifications dans votre navigateur.');
        }
      });
    }
  };

  const handleTestPhoneNotification = async () => {
    setTestSentStatus('Envoi de l’alerte vers votre téléphone en cours...');
    try {
      const topicToUse = phoneTopic || 'agenda-notifications-blue-rising';
      await sendPhonePush(
        topicToUse,
        'Rappel Agenda Blue Rising',
        'Super ! Votre téléphone est parfaitement connecté à votre Agenda !'
      );
      setTestSentStatus('✅ Notification envoyée ! Regardez l’écran de votre téléphone.');
    } catch {
      setTestSentStatus('❌ Erreur lors de l’envoi. Vérifiez votre connexion Internet.');
    }
  };

  const handleSavePhoneTopic = (newTopic) => {
    const clean = newTopic.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    setPhoneTopic(clean);
    localStorage.setItem('agenda_phone_topic', clean);
  };

  const handleTogglePin = async () => {
    if (!window.electronAPI?.togglePin) return;
    const next = await window.electronAPI.togglePin();
    setIsPinned(next);
  };

  useEffect(() => {
    if (window.electronAPI?.getPin) {
      window.electronAPI.getPin().then((pinned) => {
        if (typeof pinned === 'boolean') {
          setIsPinned(pinned);
        }
      });
    }
  }, []);

  const handleHideWindow = () => {
    window.electronAPI?.hideWindow?.();
  };

  const performLoginWithToken = async (rawToken, username = '') => {
    const cleanToken = rawToken.trim();
    if (!cleanToken) {
      setError('Veuillez renseigner un identifiant ou un mot de passe.');
      return;
    }

    setIsLoggingIn(true);
    setError('');

    let tokenToVerify = cleanToken;
    let userToSave = username;

    // Vérifie d'abord si ce compte existe dans les comptes locaux enregistrés
    try {
      const rawAccounts = localStorage.getItem('agenda_local_accounts');
      if (rawAccounts) {
        const accs = JSON.parse(rawAccounts);
        const match = accs[cleanToken.toLowerCase()] || (username && accs[username.toLowerCase()]);
        if (match) {
          if (!passwordInput.trim() || match.password === passwordInput.trim()) {
            tokenToVerify = match.token || 'arteus';
            userToSave = match.username;
          }
        }
      }
    } catch {}

    try {
      const sep = API_URL.includes('?') ? '&' : '?';
      const testUrl = `${API_URL}${sep}_t=${Date.now()}`;
      const res = await fetch(testUrl, {
        headers: {
          Authorization: `Bearer ${tokenToVerify}`,
          'X-API-Token': tokenToVerify,
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
        cache: 'no-store',
      });

      if (res.status === 401) {
        setError('Identifiant ou mot de passe incorrect.');
        setIsLoggingIn(false);
        return;
      }

      if (!res.ok) {
        throw new Error('Erreur serveur');
      }

      if (rememberMe) {
        localStorage.setItem('agenda_token', tokenToVerify);
        if (userToSave) localStorage.setItem('agenda_username', userToSave);
      } else {
        sessionStorage.setItem('agenda_token', tokenToVerify);
        localStorage.removeItem('agenda_token');
        if (userToSave) localStorage.setItem('agenda_username', userToSave);
      }

      setToken(tokenToVerify);
      setIsAuthenticated(true);
      setError('');
      resetToToday();
      fetchTasks(tokenToVerify);
    } catch {
      setError('Impossible de joindre le serveur. Vérifiez votre connexion Internet.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLoginFormSubmit = (e) => {
    e.preventDefault();
    const candidate = passwordInput.trim() || usernameInput.trim();
    performLoginWithToken(candidate, usernameInput.trim());
  };

  const handleRegisterFormSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    const cleanUser = regUsername.trim();
    const cleanPass = regPassword.trim();
    const cleanConfirm = regConfirmPassword.trim();

    if (!cleanUser) {
      setError('Veuillez renseigner un nom d’utilisateur.');
      return;
    }
    if (cleanUser.length < 3) {
      setError('L’identifiant doit contenir au moins 3 caractères.');
      return;
    }
    if (!cleanPass) {
      setError('Veuillez définir un mot de passe.');
      return;
    }
    if (cleanPass.length < 4) {
      setError('Le mot de passe doit contenir au moins 4 caractères.');
      return;
    }
    if (cleanPass !== cleanConfirm) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setIsLoggingIn(true);

    try {
      let assignedToken = 'arteus';

      // Tentative d'enregistrement sur l'API backend si l'action existe
      try {
        const sep = API_URL.includes('?') ? '&' : '?';
        const regUrl = `${API_URL}${sep}action=register&_t=${Date.now()}`;
        const res = await fetch(regUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: cleanUser, password: cleanPass }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.token) assignedToken = data.token;
        }
      } catch {}

      // Mémorisation dans le registre local des comptes enregistrés
      try {
        const raw = localStorage.getItem('agenda_local_accounts');
        const accs = raw ? JSON.parse(raw) : {};
        accs[cleanUser.toLowerCase()] = {
          username: cleanUser,
          password: cleanPass,
          token: assignedToken,
          createdAt: new Date().toISOString()
        };
        localStorage.setItem('agenda_local_accounts', JSON.stringify(accs));
      } catch {}

      setSuccessMessage('Compte créé avec succès ! Connexion en cours...');

      setTimeout(() => {
        performLoginWithToken(assignedToken, cleanUser);
      }, 700);
    } catch {
      setError('Une erreur est survenue lors de la création du compte.');
      setIsLoggingIn(false);
    }
  };

  const handleQuickLogin = (demoName, demoToken) => {
    setUsernameInput(demoName);
    setPasswordInput(demoToken);
    performLoginWithToken(demoToken, demoName);
  };

  const handleLogout = () => {
    localStorage.removeItem('agenda_token');
    sessionStorage.removeItem('agenda_token');
    setToken('');
    setIsAuthenticated(false);
    setPasswordInput('');
    setError('');
    setSuccessMessage('');
  };

  // --- API PHP AVEC ANTI-CACHE & SYNCHRONISATION INVISIBLE ---
  const fetchTasks = async (overrideToken, silent = false) => {
    // Affiche le statut chargement UNIQUEMENT au premier lancement si aucune tâche n'est encore affichée
    if (!silent && isInitialLoadRef.current && tasks.length === 0) {
      setLoading(true);
    }
    const tokenToUse = overrideToken ?? token ?? '';
    if (!tokenToUse) {
      setLoading(false);
      return;
    }

    try {
      // Anti-cache LiteSpeed / Navigateur : timestamp dynamique + no-store
      const sep = API_URL.includes('?') ? '&' : '?';
      const fetchUrl = `${API_URL}${sep}_t=${Date.now()}`;

      const res = await fetch(fetchUrl, {
        headers: {
          Authorization: `Bearer ${tokenToUse}`,
          'X-API-Token': tokenToUse,
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
        cache: 'no-store',
      });

      if (res.status === 401) {
        setError('MOT DE PASSE INVALIDE');
        handleLogout();
        return;
      }

      if (!res.ok) {
        return;
      }

      const serverData = await res.json();
      if (!Array.isArray(serverData)) return;

      const now = Date.now();

      // Nettoyage des expirations des actions optimistes
      for (const [id, exp] of pendingDeletesRef.current.entries()) {
        if (now > exp) pendingDeletesRef.current.delete(id);
      }
      for (const [id, val] of pendingTogglesRef.current.entries()) {
        if (now > val.expireTimestamp) pendingTogglesRef.current.delete(id);
      }

      // Réconciliation des données reçues avec les actions locales en cours
      const reconciled = [];
      for (const item of serverData) {
        const itemId = Number(item.id);

        // Si la tâche a été supprimée localement il y a moins de 5 secondes, on ne la laisse PAS réapparaître
        if (pendingDeletesRef.current.has(itemId)) {
          continue;
        }

        const task = { ...item };

        // Si la tâche a été cochée/décochée récemment, on préserve l'état de l'utilisateur
        if (pendingTogglesRef.current.has(itemId)) {
          const pending = pendingTogglesRef.current.get(itemId);
          if (Number(task.is_done) === Number(pending.is_done)) {
            pendingTogglesRef.current.delete(itemId);
          } else {
            task.is_done = pending.is_done;
          }
        }

        reconciled.push(task);
      }

      // Met à jour l'état UNIQUEMENT si les données ont réellement changé (invisibilité totale)
      setTasks((prev) => {
        if (areTasksEqual(prev, reconciled)) {
          return prev;
        }
        return reconciled;
      });

      setError('');
    } catch {
      if (!silent && isInitialLoadRef.current) {
        setError('API INJOIGNABLE (VÉRIFIE TA CONNEXION)');
      }
    } finally {
      isInitialLoadRef.current = false;
      setLoading(false);
    }
  };

  const addTask = async (e) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const payload = {
      title: cleanTitle,
      due_date: selectedDate,
      scheduled_date: selectedDate,
      start_time: startTime.trim() || null,
      priority,
    };

    setTitle('');
    setStartTime('');
    inputRef.current?.focus();

    try {
      const sep = API_URL.includes('?') ? '&' : '?';
      const res = await fetch(`${API_URL}${sep}_t=${Date.now()}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-API-Token': token,
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
        cache: 'no-store',
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const created = await res.json();
        setTasks((prev) => {
          if (prev.some((t) => t.id === created.id)) return prev;
          return [...prev, created];
        });
        setTimeout(() => fetchTasks(undefined, true), 200);
      } else {
        setError(`ERREUR API (${res.status})`);
      }
    } catch {
      setError("ÉCHEC DE L'ENVOI VERS L'API");
    }
  };

  const toggleDone = async (task) => {
    const taskId = Number(task.id);
    const nextState = Number(task.is_done) ? 0 : 1;

    // 1. Verrouille l'état cliqué pendant 5 secondes pour empêcher toute désactivation intempestive
    pendingTogglesRef.current.set(taskId, {
      is_done: nextState,
      expireTimestamp: Date.now() + 5000,
    });

    // 2. Mise à jour immédiate et sans lag dans l'interface
    setTasks((prev) =>
      prev.map((t) => (Number(t.id) === taskId ? { ...t, is_done: nextState } : t))
    );

    // 3. Envoi asynchrone à l'API avec anti-cache
    try {
      const sep = API_URL.includes('?') ? '&' : '?';
      await fetch(`${API_URL}${sep}id=${taskId}&_t=${Date.now()}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-API-Token': token,
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
        cache: 'no-store',
        body: JSON.stringify({ id: taskId, is_done: nextState }),
      });
      setTimeout(() => fetchTasks(undefined, true), 300);
    } catch (err) {
      console.error('Erreur toggleDone:', err);
    }
  };

  const deleteTask = async (id) => {
    const taskId = Number(id);

    // 1. Verrouille la suppression pendant 5 secondes pour empêcher toute réapparition
    pendingDeletesRef.current.set(taskId, Date.now() + 5000);

    // 2. Disparition immédiate et fluide de l'écran
    setTasks((prev) => prev.filter((t) => Number(t.id) !== taskId));

    // 3. Envoi asynchrone de suppression à l'API avec anti-cache
    try {
      const sep = API_URL.includes('?') ? '&' : '?';
      await fetch(`${API_URL}${sep}id=${taskId}&_t=${Date.now()}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-API-Token': token,
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
        cache: 'no-store',
        body: JSON.stringify({ id: taskId }),
      });
      setTimeout(() => fetchTasks(undefined, true), 300);
    } catch (err) {
      console.error('Erreur deleteTask:', err);
    }
  };

  // --- LOGIQUE CALENDRIER ---
  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    resetToToday();
    inputRef.current?.focus();
  };

  const selectDay = (iso, monthIndex, yearVal) => {
    setSelectedDate(iso);
    setViewMonth(monthIndex);
    setViewYear(yearVal);
    inputRef.current?.focus();
  };

  // Compteur d'événements par date
  const countsByDate = useMemo(() => {
    const map = {};
    for (const t of tasks) {
      const d = t.due_date || t.scheduled_date;
      if (d) map[d] = (map[d] || 0) + 1;
    }
    return map;
  }, [tasks]);

  // Grille 6x7 (42 jours) alignée sur Lundi
  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstOfMonth.getDay() + 6) % 7; // Lundi = 0
    const startDate = new Date(viewYear, viewMonth, 1 - startOffset);

    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
      cells.push({
        iso: toIsoDate(d),
        day: d.getDate(),
        month: d.getMonth(),
        year: d.getFullYear(),
        inMonth: d.getMonth() === viewMonth,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  // Tâches du jour sélectionné triées chronologiquement (de la plus tôt à la plus tard)
  const dayTasks = useMemo(() => {
    return tasks
      .filter((t) => (t.due_date || t.scheduled_date || todayStr) === selectedDate)
      .sort((a, b) => {
        const timeA = a.start_time ? a.start_time.slice(0, 5) : null;
        const timeB = b.start_time ? b.start_time.slice(0, 5) : null;

        // Les tâches avec heure précise passent en premier, classées du matin au soir
        if (timeA && !timeB) return -1;
        if (!timeA && timeB) return 1;

        if (timeA && timeB) {
          const comp = timeA.localeCompare(timeB);
          if (comp !== 0) return comp;
        }

        // Si même horaire ou pas d'horaire, tri par identifiant croissant (ordre de création)
        return (a.id || 0) - (b.id || 0);
      });
  }, [tasks, selectedDate, todayStr]);

  const selDateObj = useMemo(() => parseIsoDate(selectedDate), [selectedDate]);
  const selWeekdayIdx = (selDateObj.getDay() + 6) % 7;

  // --- ÉCRAN DE CONNEXION & INSCRIPTION UNIVERSEL ---
  if (!isAuthenticated) {
    return (
      <div className="br-overlay br-auth-overlay">
        {/* 1. BARRE SUPÉRIEURE DÉPLAÇABLE AVEC CONTRÔLES D'OVERLAY */}
        <header className="br-topbar app-drag">
          <div className="br-brand app-drag">
            <img src={focusIcon} alt="Logo" className="br-logo" />
            <span className="br-app-name">Mon Agenda</span>
          </div>

          <div className="br-actions app-no-drag">
            {isElectron && (
              <button
                type="button"
                className={isPinned ? 'br-btn-canard' : 'br-btn-dark'}
                onClick={handleTogglePin}
                title={isPinned ? 'Fenêtre toujours au premier plan (cliquez pour rendre libre)' : 'Fenêtre libre (cliquez pour épingler)'}
              >
                {isPinned ? 'ÉPINGLÉ' : 'LIBRE'}
              </button>
            )}

            {isElectron && (
              <button
                type="button"
                className="br-btn-close"
                onClick={handleHideWindow}
                title="Masquer (AltGr + =)"
              >
                ✕
              </button>
            )}
          </div>
        </header>

        {/* 2. ZONE CENTRALE DÉPLAÇABLE */}
        <div className="br-auth app-drag">
          <div className="br-auth-card app-no-drag">
            <div className="br-auth-header app-drag">
              <img src={focusIcon} alt="Logo" className="br-auth-logo" />
              <div>
                <h1 className="br-auth-main-title">
                  {authMode === 'login' ? 'Espace Connexion' : 'Créer un Compte'}
                </h1>
                <p className="br-auth-subtitle">
                  {authMode === 'login'
                    ? 'Accédez à votre planning et vos tâches quotidiennes'
                    : 'Rejoignez l’Agenda pour organiser votre emploi du temps'}
                </p>
              </div>
            </div>

            {/* Onglets Connexion / Inscription */}
            <div className="br-auth-tabs app-no-drag">
              <button
                type="button"
                className={`br-auth-tab ${authMode === 'login' ? 'active' : ''}`}
                onClick={() => {
                  setAuthMode('login');
                  setError('');
                  setSuccessMessage('');
                }}
              >
                Se connecter
              </button>
              <button
                type="button"
                className={`br-auth-tab ${authMode === 'register' ? 'active' : ''}`}
                onClick={() => {
                  setAuthMode('register');
                  setError('');
                  setSuccessMessage('');
                }}
              >
                Créer un compte
              </button>
            </div>

            {error && (
              <div className="br-auth-alert-error" role="alert">
                <AlertIcon size={16} />
                <span>{error}</span>
              </div>
            )}

            {successMessage && (
              <div className="br-auth-alert-success" role="alert">
                <CheckCircleIcon size={16} />
                <span>{successMessage}</span>
              </div>
            )}

            {authMode === 'login' ? (
              /* FORMULAIRE DE CONNEXION */
              <form onSubmit={handleLoginFormSubmit} className="br-auth-form">
                <div className="br-auth-field">
                  <label htmlFor="auth-username" className="br-auth-label">
                    Identifiant
                  </label>
                  <div className="br-auth-input-wrapper">
                    <input
                      id="auth-username"
                      type="text"
                      placeholder="Entrez votre identifiant..."
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      autoComplete="username"
                      className="br-auth-input app-no-drag"
                    />
                  </div>
                </div>

                <div className="br-auth-field">
                  <label htmlFor="auth-password" className="br-auth-label">
                    Mot de passe
                  </label>
                  <div className="br-auth-input-wrapper">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Entrez votre mot de passe..."
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      autoComplete="current-password"
                      className="br-auth-input app-no-drag"
                    />
                    <button
                      type="button"
                      className="br-auth-toggle-pwd app-no-drag"
                      onClick={() => setShowPassword((v) => !v)}
                      title={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    >
                      {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                    </button>
                  </div>
                </div>

                <div className="br-auth-options app-no-drag">
                  <label className="br-auth-checkbox-label">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="br-auth-checkbox"
                    />
                    <span>Rester connecté</span>
                  </label>
                </div>

                <button
                  type="submit"
                  className="br-auth-submit-btn app-no-drag"
                  disabled={isLoggingIn}
                >
                  {isLoggingIn ? (
                    <span className="br-auth-loading-text">
                      <span className="br-auth-spinner" /> Connexion en cours...
                    </span>
                  ) : (
                    'SE CONNECTER'
                  )}
                </button>

                <div className="br-auth-switch-prompt">
                  Pas encore de compte ?{' '}
                  <button
                    type="button"
                    className="br-auth-switch-btn"
                    onClick={() => {
                      setAuthMode('register');
                      setError('');
                      setSuccessMessage('');
                    }}
                  >
                    Créer un compte
                  </button>
                </div>
              </form>
            ) : (
              /* FORMULAIRE DE CRÉATION DE COMPTE */
              <form onSubmit={handleRegisterFormSubmit} className="br-auth-form">
                <div className="br-auth-field">
                  <label htmlFor="reg-username" className="br-auth-label">
                    Nouvel Identifiant
                  </label>
                  <div className="br-auth-input-wrapper">
                    <input
                      id="reg-username"
                      type="text"
                      placeholder="Choisissez un nom d'utilisateur..."
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      autoComplete="username"
                      className="br-auth-input app-no-drag"
                    />
                  </div>
                </div>

                <div className="br-auth-field">
                  <label htmlFor="reg-password" className="br-auth-label">
                    Mot de passe
                  </label>
                  <div className="br-auth-input-wrapper">
                    <input
                      id="reg-password"
                      type={showRegPassword ? 'text' : 'password'}
                      placeholder="Créez un mot de passe (min. 4 car.)..."
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      autoComplete="new-password"
                      className="br-auth-input app-no-drag"
                    />
                    <button
                      type="button"
                      className="br-auth-toggle-pwd app-no-drag"
                      onClick={() => setShowRegPassword((v) => !v)}
                      title={showRegPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      aria-label={showRegPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    >
                      {showRegPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                    </button>
                  </div>
                </div>

                <div className="br-auth-field">
                  <label htmlFor="reg-confirm-password" className="br-auth-label">
                    Confirmer le mot de passe
                  </label>
                  <div className="br-auth-input-wrapper">
                    <input
                      id="reg-confirm-password"
                      type={showRegConfirmPassword ? 'text' : 'password'}
                      placeholder="Retapez votre mot de passe..."
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      className="br-auth-input app-no-drag"
                    />
                    <button
                      type="button"
                      className="br-auth-toggle-pwd app-no-drag"
                      onClick={() => setShowRegConfirmPassword((v) => !v)}
                      title={showRegConfirmPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      aria-label={showRegConfirmPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    >
                      {showRegConfirmPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="br-auth-submit-btn app-no-drag"
                  disabled={isLoggingIn}
                >
                  {isLoggingIn ? (
                    <span className="br-auth-loading-text">
                      <span className="br-auth-spinner" /> Création en cours...
                    </span>
                  ) : (
                    'CRÉER MON COMPTE'
                  )}
                </button>

                <div className="br-auth-switch-prompt">
                  Vous avez déjà un compte ?{' '}
                  <button
                    type="button"
                    className="br-auth-switch-btn"
                    onClick={() => {
                      setAuthMode('login');
                      setError('');
                      setSuccessMessage('');
                    }}
                  >
                    Se connecter
                  </button>
                </div>
              </form>
            )}

            <footer className="br-auth-footer">
              <span>Synchronisation Cloud & Overlay Desktop</span>
            </footer>
          </div>
        </div>
      </div>
    );
  }

  // --- OVERLAY PRINCIPAL ---
  return (
    <div className="br-overlay">
      {/* 1. BARRE SUPÉRIEURE DÉPLAÇABLE */}
      <header className="br-topbar app-drag">
        <div className="br-brand app-drag">
          <img
            src={focusIcon}
            alt="Logo"
            className="br-logo"
          />
          <span className="br-app-name">Calendrier</span>
        </div>
        <div className="br-nav app-no-drag">
          <button type="button" className="br-icon-btn" onClick={prevMonth}>◀</button>
          <span className="br-month-title">{MOIS_LONGS[viewMonth]} {viewYear}</span>
          <button type="button" className="br-icon-btn" onClick={nextMonth}>▶</button>
          <button type="button" className="br-btn-dark" onClick={goToday}>AUJOURD'HUI</button>
        </div>

        <div className="br-actions app-no-drag">
          <button
            type="button"
            className="br-btn-dark"
            onClick={() => setCalendarOpen((v) => !v)}
          >
            {calendarOpen ? 'MASQUER MOIS' : 'AFFICHER MOIS'}
          </button>

          <button
            type="button"
            className="br-btn-dark br-btn-notif"
            onClick={() => {
              setNotifModalOpen(true);
              setTestSentStatus('');
            }}
            title="Gérer les notifications Windows & Mobile"
          >
            <BellIcon size={14} />
            <span>NOTIFS</span>
          </button>

          {isElectron && (
            <button
              type="button"
              className={isPinned ? 'br-btn-canard' : 'br-btn-dark'}
              onClick={handleTogglePin}
            >
              {isPinned ? 'ÉPINGLÉ' : 'LIBRE'}
            </button>
          )}

          <button type="button" className="br-btn-dark" onClick={handleLogout} title="Changer de compte">
            {localStorage.getItem('agenda_username') ? `Déconnexion (${localStorage.getItem('agenda_username')})` : 'Déconnexion'}
          </button>

          {isElectron && (
            <button type="button" className="br-btn-close" onClick={handleHideWindow} title="Masquer (AltGr + =)">
              ✕
            </button>
          )}
        </div>
      </header>

      {/* 2. GRILLE DU CALENDRIER MENSUEL */}
      {calendarOpen && (
        <section className="br-calendar">
          <div className="br-cal-weekdays">
            {JOURS_COURTS.map((j) => (
              <div key={j} className="br-cal-weekday">{j}</div>
            ))}
          </div>
          <div className="br-cal-grid">
            {calendarCells.map((cell) => {
              const count = countsByDate[cell.iso] || 0;
              const isSelected = cell.iso === selectedDate;
              const isToday = cell.iso === todayStr;
              let cls = 'br-cal-cell';
              if (isSelected) cls += ' selected';
              else if (isToday) cls += ' today';
              else if (!cell.inMonth) cls += ' outside';
              else if (count > 0) cls += ' has-tasks';

              return (
                <button
                  key={cell.iso}
                  type="button"
                  className={cls}
                  onClick={() => selectDay(cell.iso, cell.month, cell.year)}
                >
                  {String(cell.day).padStart(2, '0')}
                  {count > 0 ? ` • ${count}` : ''}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. BARRE D'AJOUT RAPIDE */}
      <form className="br-input-row" onSubmit={addTask}>
        <div className="br-selected-badge">
          {JOURS_COURTS[selWeekdayIdx]} {String(selDateObj.getDate()).padStart(2, '0')}/{String(selDateObj.getMonth() + 1).padStart(2, '0')}/{String(selDateObj.getFullYear()).slice(2)}
        </div>

        <input
          ref={inputRef}
          type="text"
          className="br-input-title"
          placeholder="AJOUTER UN ÉVÉNEMENT À CETTE DATE..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />

        <select
          className="br-select-time"
          value={startTime}
          onChange={(e) => setStartTime(e.target.value)}
          title="Sélectionner un horaire"
        >
          <option value="">HORAIRE (OPTIONNEL)</option>
          {TIME_SLOTS.map((slot) => (
            <option key={slot} value={slot}>
              {slot}
            </option>
          ))}
        </select>

        <select
          className="br-select-prio"
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
        >
          <option value="normal">NORMALE</option>
          <option value="high">URGENTE</option>
          <option value="low">CHILL</option>
        </select>

        <button type="submit" className="br-btn-canard br-btn-submit">+</button>
      </form>

      {error && <div className="br-error-bar">{error}</div>}

      {/* 4. LISTE DES ÉVÉNEMENTS DU JOUR SÉLECTIONNÉ */}
      <main className="br-list-area">
        <div className="br-day-banner">
          {JOURS_LONGS[selWeekdayIdx]} {String(selDateObj.getDate()).padStart(2, '0')} {MOIS_LONGS[selDateObj.getMonth()]} {selDateObj.getFullYear()}
          {selectedDate === todayStr ? "  •  AUJOURD'HUI" : ''}
          {`   (${dayTasks.length})`}
        </div>

        {loading && tasks.length === 0 ? (
          <div className="br-empty">CHARGEMENT DU PLANNING...</div>
        ) : dayTasks.length === 0 ? (
          <div className="br-empty">AUCUN ÉVÉNEMENT PLANIFIÉ POUR CE JOUR</div>
        ) : (
          <div className="br-task-list">
            {dayTasks.map((task) => {
              const done = !!Number(task.is_done);
              const formattedTime = task.start_time ? task.start_time.slice(0, 5) : null;
              return (
                <div key={task.id} className={`br-task-row prio-${task.priority || 'normal'} ${done ? 'done' : ''}`}>
                  <div className="br-prio-bar" />
                  <label className="br-task-label">
                    <input
                      type="checkbox"
                      checked={done}
                      onChange={() => toggleDone(task)}
                    />
                    <div className="br-task-info">
                      {formattedTime ? (
                        <span className="br-time-badge" title={`Horaire : ${formattedTime}`}>
                          <svg className="br-time-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                          </svg>
                          {formattedTime}
                        </span>
                      ) : (
                        <span className="br-time-badge br-time-allday" title="Événement sur toute la journée">
                          Journée
                        </span>
                      )}
                      <span className="br-task-text">
                        {task.title}
                      </span>
                    </div>
                  </label>
                  <button
                    type="button"
                    className="br-del-btn"
                    onClick={() => deleteTask(task.id)}
                    title="Supprimer"
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* 4. MODALE DES NOTIFICATIONS WINDOWS & MOBILE */}
      {notifModalOpen && (
        <div className="br-modal-overlay" onClick={() => setNotifModalOpen(false)}>
          <div className="br-modal-card app-no-drag" onClick={(e) => e.stopPropagation()}>
            <div className="br-modal-header">
              <div className="br-modal-title">
                <BellIcon size={18} />
                <span>Rappels & Notifications (PC & Téléphone)</span>
              </div>
              <button
                type="button"
                className="br-btn-close"
                onClick={() => setNotifModalOpen(false)}
                title="Fermer"
              >
                ✕
              </button>
            </div>

            {testSentStatus && (
              <div className="br-modal-status">
                {testSentStatus}
              </div>
            )}

            {/* Section 1 : Notification Windows */}
            <div className="br-modal-section">
              <div className="br-modal-section-title">
                <span>💻 1. Notification sur votre PC (Windows)</span>
              </div>
              <p className="br-modal-desc">
                Dès que votre PC est allumé et que l'heure d'une tâche arrive, l'Overlay Windows vous envoie automatiquement une alerte avec son et bannière en bas à droite.
              </p>
              <button
                type="button"
                className="br-btn-dark"
                onClick={handleTestWindowsNotification}
                style={{ alignSelf: 'flex-start', padding: '6px 14px' }}
              >
                🔔 Tester la notification Windows
              </button>
            </div>

            {/* Section 2 : Notification Téléphone */}
            <div className="br-modal-section">
              <div className="br-modal-section-title">
                <span>📱 2. Notification sur votre Téléphone (Même si PC éteint)</span>
              </div>
              <p className="br-modal-desc">
                Pour recevoir l'alerte sur votre iPhone ou Android à l'heure exacte :
              </p>
              <ol className="br-modal-steps">
                <li>
                  Sur votre smartphone, installez l'application gratuite <strong>ntfy</strong> (sur <a href="https://apps.apple.com/app/ntfy/id1625396347" target="_blank" rel="noreferrer">App Store iOS</a> ou <a href="https://play.google.com/store/apps/details?id=io.heckel.ntfy" target="_blank" rel="noreferrer">Google Play</a>) ou ouvrez le lien dans votre navigateur.
                </li>
                <li>
                  Abonnez-vous à votre canal personnel ci-dessous :
                </li>
              </ol>

              <div className="br-modal-input-row">
                <input
                  type="text"
                  className="br-modal-input"
                  value={phoneTopic}
                  onChange={(e) => handleSavePhoneTopic(e.target.value)}
                  placeholder="Nom de votre canal (ex: agenda-ethan)"
                />
                <a
                  href={`https://ntfy.sh/${phoneTopic}`}
                  target="_blank"
                  rel="noreferrer"
                  className="br-btn-canard"
                  style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', padding: '0 12px', fontSize: '12px', height: '36px' }}
                >
                  Ouvrir le canal
                </a>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  className="br-btn-canard"
                  onClick={handleTestPhoneNotification}
                  style={{ padding: '8px 14px', fontWeight: 'bold' }}
                >
                  📲 Tester la notification sur mon téléphone
                </button>
              </div>
            </div>

            {/* Section 3 : Automatisation Cloud quand le PC est éteint */}
            <div className="br-modal-section">
              <div className="br-modal-section-title">
                <span>☁️ 3. Fonctionnement 24h/24 quand le PC est éteint</span>
              </div>
              <p className="br-modal-desc">
                Le script cloud tourne sur le serveur Hostinger. Si votre PC est éteint, votre téléphone recevra quand même l'alerte. URL du Cron :
              </p>
              <code className="br-modal-code">
                {`https://sioslam.com/27_PHILI/agenda/backend-php/api/cron-notifications.php?topic=${phoneTopic}`}
              </code>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}