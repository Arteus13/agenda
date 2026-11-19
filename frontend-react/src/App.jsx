import { useState, useEffect, useRef } from 'react';
import './App.css';

// En local (npm run dev), pointe vers ton serveur PHP local.
// En production (npm run build), pointe automatiquement vers ton hébergement.
const API_URL = import.meta.env.DEV
  ? 'http://localhost/agenda/backend-php/api/index.php'
  : '/agenda/api/index.php';

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('agenda_token') || '');
  const [pinInput, setPinInput] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(() => !!localStorage.getItem('agenda_token'));
  const [error, setError] = useState('');

  const [tasks, setTasks] = useState([]);
  const [filter, setFilter] = useState('today'); // 'today' | 'week' | 'all'
  const [loading, setLoading] = useState(false);

  // États du formulaire d'ajout rapide
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [priority, setPriority] = useState('normal');

  const inputRef = useRef(null);

  useEffect(() => {
    if (isAuthenticated) {
      fetchTasks();
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isAuthenticated]);

  const handleLogin = (e) => {
    e.preventDefault();
    if (!pinInput.trim()) return;
    localStorage.setItem('agenda_token', pinInput.trim());
    setToken(pinInput.trim());
    setIsAuthenticated(true);
    setError('');
  };

  const handleLogout = () => {
    localStorage.removeItem('agenda_token');
    setToken('');
    setIsAuthenticated(false);
    setPinInput('');
  };

  // --- APPELS VERS L'API PHP ---
  const fetchTasks = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(API_URL, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setError('Code secret incorrect (vérifie config.php).');
        handleLogout();
        return;
      }
      const data = await res.json();
      setTasks(Array.isArray(data) ? data : []);
    } catch {
      setError('Impossible de joindre l’API PHP. Vérifie que ton serveur local tourne.');
    } finally {
      setLoading(false);
    }
  };

  const addTask = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;

    const payload = {
      title: title.trim(),
      scheduled_date: date || null,
      start_time: startTime || null,
      end_time: endTime || null,
      priority,
    };

    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const created = await res.json();
        setTasks((prev) => [created, ...prev]);
        setTitle('');
        setStartTime('');
        setEndTime('');
        setPriority('normal');
        inputRef.current?.focus();
      }
    } catch {
      setError("Erreur lors de l'ajout de la tâche.");
    }
  };

  const toggleDone = async (task) => {
    const nextState = Number(task.is_done) ? 0 : 1;
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, is_done: nextState } : t))
    );

    await fetch(`${API_URL}?id=${task.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ is_done: nextState }),
    });
  };

  const deleteTask = async (id) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));

    await fetch(`${API_URL}?id=${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
  };

  // --- FILTRES ---
  const todayStr = new Date().toISOString().split('T')[0];
  const nextWeekStr = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];

  const filteredTasks = tasks.filter((t) => {
    if (filter === 'today') return !t.scheduled_date || t.scheduled_date <= todayStr;
    if (filter === 'week') return !t.scheduled_date || t.scheduled_date <= nextWeekStr;
    return true;
  });

  // --- ÉCRAN DE CONNEXION ---
  if (!isAuthenticated) {
    return (
      <div className="auth-container">
        <form className="auth-card" onSubmit={handleLogin}>
          <h1>Accès Agenda</h1>
          <p>Entre le code secret défini dans <code>config.php</code></p>
          {error && <div className="error-banner">{error}</div>}
          <input
            type="password"
            placeholder="Mot de passe"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            autoFocus
          />
          <button type="submit">Déverrouiller</button>
        </form>
      </div>
    );
  }

  // --- INTERFACE PRINCIPALE ---
  return (
    <div className="app-container">
      <header className="topbar">
        <div>
          <h1>Focus</h1>
          {import.meta.env.DEV && <span className="badge-dev">API MAMP Locale</span>}
        </div>
        <button className="btn-lock" onClick={handleLogout} title="Verrouiller">
        </button>
      </header>

      {error && <div className="error-banner" style={{ marginBottom: '1rem' }}>{error}</div>}

      <form className="quick-add" onSubmit={addTask}>
        <input
          ref={inputRef}
          type="text"
          className="input-title"
          placeholder="Nouvelle tâche ou créneau... (Entrée pour valider)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
        <div className="quick-options">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <input
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            title="Heure de début"
          />
          <input
            type="time"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            title="Heure de fin"
          />
          <select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="normal">Normale</option>
            <option value="high">Urgente</option>
            <option value="low">Basse</option>
          </select>
          <button type="submit" className="btn-add">+ Ajouter</button>
        </div>
      </form>

      <div className="tabs">
        <button className={filter === 'today' ? 'active' : ''} onClick={() => setFilter('today')}>
          Aujourd'hui
        </button>
        <button className={filter === 'week' ? 'active' : ''} onClick={() => setFilter('week')}>
          7 jours
        </button>
        <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>
          Tout ({tasks.length})
        </button>
      </div>

      {loading ? (
        <p className="empty">Chargement...</p>
      ) : filteredTasks.length === 0 ? (
        <p className="empty">Rien de prévu ici. Ajoute une tâche ci-dessus !</p>
      ) : (
        <ul className="task-list">
          {filteredTasks.map((task) => (
            <li
              key={task.id}
              className={`task-item priority-${task.priority} ${Number(task.is_done) ? 'done' : ''}`}
            >
              <input
                type="checkbox"
                checked={!!Number(task.is_done)}
                onChange={() => toggleDone(task)}
              />
              <div className="task-content" onClick={() => toggleDone(task)}>
                <span className="task-title">{task.title}</span>
                <div className="task-meta">
                  {task.scheduled_date && <span>{task.scheduled_date}</span>}
                  {task.start_time && (
                    <span>
                      {task.start_time.slice(0, 5)}
                      {task.end_time ? ` - ${task.end_time.slice(0, 5)}` : ''}
                    </span>
                  )}
                </div>
              </div>
              <button className="btn-del" onClick={() => deleteTask(task.id)} title="Supprimer">
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}