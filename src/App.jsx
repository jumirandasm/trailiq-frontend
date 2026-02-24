import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

const defaultBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

const supabase = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

const NAV_ITEMS = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'planes', label: 'Planes' },
  { id: 'calendario', label: 'Calendario' },
  { id: 'edicion', label: 'Edicion' },
  { id: 'debug', label: 'Debug' },
];

function safeJsonParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

function shortId(value) {
  if (!value) return '-';
  if (value.length <= 14) return value;
  return `${value.slice(0, 6)}...${value.slice(-6)}`;
}

function SectionTitle({ title, subtitle }) {
  return (
    <div className="section-title">
      <h2>{title}</h2>
      {subtitle ? <p>{subtitle}</p> : null}
    </div>
  );
}

function StatusBadge({ value }) {
  const normalized = String(value || '').toLowerCase();
  const cls =
    normalized === 'published' || normalized === 'healthy'
      ? 'ok'
      : normalized === 'archived'
        ? 'muted'
        : normalized === 'draft' || normalized === 'planned'
          ? 'warn'
          : 'neutral';
  return <span className={`badge ${cls}`}>{value || 'unknown'}</span>;
}

export default function App() {
  const [view, setView] = useState('resumen');
  const [baseUrl, setBaseUrl] = useState(defaultBaseUrl);

  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [userId, setUserId] = useState('');
  const [planId, setPlanId] = useState('');
  const [planName, setPlanName] = useState('Plan MVP UI');
  const [raceName, setRaceName] = useState('PDA Valdaran');
  const [totalWeeks, setTotalWeeks] = useState(4);
  const [baseKm, setBaseKm] = useState(40);
  const [baseElevation, setBaseElevation] = useState(800);
  const [goal, setGoal] = useState('trail_30k');

  const [loading, setLoading] = useState(false);
  const [lastAction, setLastAction] = useState('');
  const [error, setError] = useState('');
  const [healthStatus, setHealthStatus] = useState('-');

  const [syncData, setSyncData] = useState(null);
  const [insightData, setInsightData] = useState(null);
  const [plansData, setPlansData] = useState([]);
  const [overviewData, setOverviewData] = useState(null);
  const [weeksData, setWeeksData] = useState([]);
  const [calendarData, setCalendarData] = useState(null);
  const [rawResult, setRawResult] = useState(null);
  const [workoutsData, setWorkoutsData] = useState([]);
  const [includeArchived, setIncludeArchived] = useState(false);

  const [editPlanName, setEditPlanName] = useState('');
  const [editPlanRaceName, setEditPlanRaceName] = useState('');
  const [editPlanStatus, setEditPlanStatus] = useState('');

  const [selectedWeekId, setSelectedWeekId] = useState('');
  const [editWeekFocus, setEditWeekFocus] = useState('');
  const [editWeekTargetKm, setEditWeekTargetKm] = useState('');
  const [editWeekTargetElevation, setEditWeekTargetElevation] = useState('');
  const [editWeekStatus, setEditWeekStatus] = useState('');

  const [selectedWorkoutId, setSelectedWorkoutId] = useState('');
  const [editWorkoutTitle, setEditWorkoutTitle] = useState('');
  const [editWorkoutType, setEditWorkoutType] = useState('');
  const [editWorkoutDay, setEditWorkoutDay] = useState('');
  const [editWorkoutDuration, setEditWorkoutDuration] = useState('');
  const [editWorkoutStatus, setEditWorkoutStatus] = useState('');

  useEffect(() => {
    if (!supabase) return undefined;

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session || null);
      const sessionUserId = data.session?.user?.id;
      if (sessionUserId) setUserId(sessionUserId);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession || null);
      const sessionUserId = nextSession?.user?.id;
      if (sessionUserId) {
        setUserId(sessionUserId);
      }
    });

    return () => {
      data.subscription.unsubscribe();
    };
  }, []);

  const headers = useMemo(() => {
    const h = { 'Content-Type': 'application/json' };
    const accessToken = session?.access_token;
    if (accessToken) h.Authorization = `Bearer ${accessToken}`;
    return h;
  }, [session]);

  useEffect(() => {
    if (planId) {
      void loadPlanViews(planId);
    }
  }, [includeArchived]); // eslint-disable-line react-hooks/exhaustive-deps

  async function signIn() {
    if (!supabase) {
      setError('Supabase Auth no esta configurado en el frontend (.env).');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) throw signInError;
      setLastAction('Login OK');
    } catch (err) {
      setError(err.message || 'No se pudo iniciar sesion');
    } finally {
      setLoading(false);
    }
  }

  async function signUp() {
    if (!supabase) {
      setError('Supabase Auth no esta configurado en el frontend (.env).');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { error: signUpError } = await supabase.auth.signUp({ email, password });
      if (signUpError) throw signUpError;
      setLastAction('Signup enviado (revisa confirmacion email si aplica)');
    } catch (err) {
      setError(err.message || 'No se pudo crear la cuenta');
    } finally {
      setLoading(false);
    }
  }

  async function signOut() {
    if (!supabase) return;
    setLoading(true);
    setError('');
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      setLastAction('Logout OK');
    } catch (err) {
      setError(err.message || 'No se pudo cerrar sesion');
    } finally {
      setLoading(false);
    }
  }

  async function callApi(label, path, options = {}) {
    setLoading(true);
    setError('');
    setLastAction(label);

    try {
      const response = await fetch(`${baseUrl}${path}`, {
        ...options,
        headers: {
          ...headers,
          ...(options.headers || {}),
        },
      });

      const text = await response.text();
      const data = safeJsonParse(text);

      if (!response.ok) {
        throw new Error(typeof data?.detail === 'string' ? data.detail : JSON.stringify(data));
      }

      setRawResult(data);
      return data;
    } catch (err) {
      setError(err.message || 'Error no controlado');
      return null;
    } finally {
      setLoading(false);
    }
  }

  function requirePlanId() {
    if (!planId.trim()) {
      setError('Necesitas un plan_id. Crea plan primero o selecciona uno.');
      return false;
    }
    return true;
  }

  async function onHealth() {
    const data = await callApi('Health', '/health', { method: 'GET', headers: {} });
    if (data?.status) setHealthStatus(data.status);
  }

  async function onSyncPreview() {
    const data = await callApi('Sync preview', '/sync/preview?per_page=20', { method: 'GET' });
    if (data) setSyncData(data);
  }

  async function onSyncReal() {
    const data = await callApi('Sync real', '/sync', {
      method: 'POST',
      body: JSON.stringify({ per_page: 20 }),
    });
    if (data) setSyncData(data);
  }

  async function onCoachingInsight() {
    const data = await callApi('Coaching insight', '/coaching/insight?per_page=20', { method: 'GET' });
    if (data) setInsightData(data);
  }

  async function onListPlans() {
    const query = userId ? `?user_id=${encodeURIComponent(userId)}` : '';
    const data = await callApi('Listar planes', `/training/plans${query}`, { method: 'GET' });
    if (Array.isArray(data)) {
      setPlansData(data);
      if (!planId && data.length > 0) {
        const firstPlanId = data[0]?.id;
        if (firstPlanId) {
          setPlanId(firstPlanId);
          setPlanName(data[0]?.name || planName);
          await loadPlanViews(firstPlanId);
        }
      }
    }
  }

  async function onGetActivePlan() {
    const query = userId ? `?user_id=${encodeURIComponent(userId)}` : '';
    const data = await callApi('Traer plan activo', `/training/plans/active${query}`, { method: 'GET' });
    if (data?.id) {
      const activePlanId = data.id;
      setPlanId(activePlanId);
      setPlanName(data.name || planName);
      await loadPlanViews(activePlanId);
    }
  }

  async function onSelectPlan(planIdValue) {
    setPlanId(planIdValue);
    const selected = plansData.find((p) => p.id === planIdValue);
    if (selected?.name) setPlanName(selected.name);
    if (planIdValue) await loadPlanViews(planIdValue);
  }

  async function loadPlanViews(targetPlanId) {
    const overview = await callApi('Ver overview (auto)', `/training/plans/${targetPlanId}/overview`, { method: 'GET' });
    if (overview) setOverviewData(overview);

    const weeks = await callApi('Ver semanas (auto)', `/training/plans/${targetPlanId}/weeks`, { method: 'GET' });
    if (Array.isArray(weeks)) {
      setWeeksData(weeks);
      if (weeks.length > 0) {
        const firstWeekId = weeks[0]?.id;
        setSelectedWeekId(firstWeekId || '');
        if (firstWeekId) await loadWeekWorkouts(firstWeekId);
      } else {
        setSelectedWeekId('');
        setWorkoutsData([]);
      }
    }

    const includeArchivedQuery = includeArchived ? 'true' : 'false';
    const calendar = await callApi(
      'Ver calendario (auto)',
      `/training/plans/${targetPlanId}/calendar?include_archived=${includeArchivedQuery}`,
      { method: 'GET' }
    );
    if (calendar) setCalendarData(calendar);
  }

  async function onCreatePlan() {
    if (!userId) {
      setError('No hay user_id. Inicia sesion o ingresalo manualmente.');
      return;
    }
    const data = await callApi('Crear plan', '/training/plans', {
      method: 'POST',
      body: JSON.stringify({ user_id: userId, name: planName, race_name: raceName, status: 'draft' }),
    });

    if (data?.id) {
      setPlanId(data.id);
      setPlanName(data.name || planName);
      await onListPlans();
      await loadPlanViews(data.id);
    }
  }

  async function onAutogenerate() {
    if (!requirePlanId()) return;

    await callApi('Autogenerar semanas', `/training/plans/${planId}/autogenerate`, {
      method: 'POST',
      body: JSON.stringify({ total_weeks: totalWeeks, base_km: baseKm, base_elevation_m: baseElevation, goal }),
    });
    await loadPlanViews(planId);
  }

  async function onOverview() {
    if (!requirePlanId()) return;

    const data = await callApi('Ver overview', `/training/plans/${planId}/overview`, { method: 'GET' });
    if (data) setOverviewData(data);
  }

  async function onWeeks() {
    if (!requirePlanId()) return;

    const data = await callApi('Ver semanas', `/training/plans/${planId}/weeks`, { method: 'GET' });
    if (Array.isArray(data)) {
      setWeeksData(data);
      if (data.length > 0) {
        const firstWeekId = data[0]?.id;
        setSelectedWeekId(firstWeekId || '');
        if (firstWeekId) await loadWeekWorkouts(firstWeekId);
      } else {
        setSelectedWeekId('');
        setWorkoutsData([]);
      }
    }
  }

  async function onCalendar() {
    if (!requirePlanId()) return;

    const includeArchivedQuery = includeArchived ? 'true' : 'false';
    const data = await callApi('Ver calendario', `/training/plans/${planId}/calendar?include_archived=${includeArchivedQuery}`, { method: 'GET' });
    if (data) setCalendarData(data);
  }

  async function onPublish() {
    if (!requirePlanId()) return;

    const data = await callApi('Publicar plan', `/training/plans/${planId}/publish`, {
      method: 'POST',
      body: JSON.stringify({ deactivate_others: true }),
    });

    if (data?.id) {
      setPlanName(data.name || planName);
      await onListPlans();
      await loadPlanViews(planId);
    }
  }

  async function loadWeekWorkouts(weekId) {
    const data = await callApi('Ver workouts semana', `/training/weeks/${weekId}/workouts?limit=200&offset=0&order=asc`, { method: 'GET' });
    if (data?.items && Array.isArray(data.items)) {
      setWorkoutsData(data.items);
      if (data.items.length > 0) {
        const firstWorkout = data.items[0];
        setSelectedWorkoutId(firstWorkout.id || '');
      } else {
        setSelectedWorkoutId('');
      }
    }
  }

  function toNumberOrUndefined(value) {
    if (value === '' || value === null || value === undefined) return undefined;
    const parsed = Number(value);
    return Number.isNaN(parsed) ? undefined : parsed;
  }

  async function onPatchPlan() {
    if (!requirePlanId()) return;
    const payload = {};
    if (editPlanName.trim()) payload.name = editPlanName.trim();
    if (editPlanRaceName.trim()) payload.race_name = editPlanRaceName.trim();
    if (editPlanStatus.trim()) payload.status = editPlanStatus.trim();
    if (Object.keys(payload).length === 0) {
      setError('Completa al menos un campo para editar el plan.');
      return;
    }
    const data = await callApi('Editar plan', `/training/plans/${planId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (data?.name) setPlanName(data.name);
    await onListPlans();
    await loadPlanViews(planId);
  }

  async function onPatchWeek() {
    if (!selectedWeekId) {
      setError('Selecciona una semana para editar.');
      return;
    }
    const payload = {};
    if (editWeekFocus.trim()) payload.focus = editWeekFocus.trim();
    const km = toNumberOrUndefined(editWeekTargetKm);
    const elev = toNumberOrUndefined(editWeekTargetElevation);
    if (km !== undefined) payload.target_km = km;
    if (elev !== undefined) payload.target_elevation_m = elev;
    if (editWeekStatus.trim()) payload.status = editWeekStatus.trim();
    if (Object.keys(payload).length === 0) {
      setError('Completa al menos un campo para editar la semana.');
      return;
    }
    await callApi('Editar semana', `/training/weeks/${selectedWeekId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (planId) await loadPlanViews(planId);
  }

  async function onPatchWorkout() {
    if (!selectedWorkoutId) {
      setError('Selecciona un workout para editar.');
      return;
    }
    const payload = {};
    if (editWorkoutTitle.trim()) payload.title = editWorkoutTitle.trim();
    if (editWorkoutType.trim()) payload.workout_type = editWorkoutType.trim();
    const day = toNumberOrUndefined(editWorkoutDay);
    const duration = toNumberOrUndefined(editWorkoutDuration);
    if (day !== undefined) payload.day_of_week = day;
    if (duration !== undefined) payload.duration_min = duration;
    if (editWorkoutStatus.trim()) payload.status = editWorkoutStatus.trim();
    if (Object.keys(payload).length === 0) {
      setError('Completa al menos un campo para editar el workout.');
      return;
    }
    await callApi('Editar workout', `/training/workouts/${selectedWorkoutId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (selectedWeekId) await loadWeekWorkouts(selectedWeekId);
    if (planId) await loadPlanViews(planId);
  }

  async function onArchivePlan() {
    if (!requirePlanId()) return;
    if (!window.confirm('Archivar plan actual?')) return;
    await callApi('Archivar plan', `/training/plans/${planId}`, { method: 'DELETE' });
    setPlanId('');
    setWeeksData([]);
    setCalendarData(null);
    setOverviewData(null);
    setWorkoutsData([]);
    setSelectedWeekId('');
    setSelectedWorkoutId('');
    await onListPlans();
  }

  async function onArchiveWeek() {
    if (!selectedWeekId) {
      setError('Selecciona una semana para archivar.');
      return;
    }
    if (!window.confirm('Archivar semana seleccionada?')) return;
    await callApi('Archivar semana', `/training/weeks/${selectedWeekId}`, { method: 'DELETE' });
    if (planId) await loadPlanViews(planId);
  }

  async function onArchiveWorkout() {
    if (!selectedWorkoutId) {
      setError('Selecciona un workout para archivar.');
      return;
    }
    if (!window.confirm('Archivar workout seleccionado?')) return;
    await callApi('Archivar workout', `/training/workouts/${selectedWorkoutId}`, { method: 'DELETE' });
    if (selectedWeekId) await loadWeekWorkouts(selectedWeekId);
    if (planId) await loadPlanViews(planId);
  }

  const visibleWeeks = weeksData.filter((week) => includeArchived || String(week.status || '').toLowerCase() !== 'archived');
  const visibleWorkouts = workoutsData.filter((workout) => includeArchived || String(workout.status || '').toLowerCase() !== 'archived');

  const kpis = [
    { label: 'Plan activo', value: planId ? shortId(planId) : '-' },
    { label: 'Semanas', value: overviewData?.weeks_count ?? '-' },
    { label: 'Workouts', value: overviewData?.workouts_count ?? '-' },
    { label: 'Backend', value: healthStatus },
  ];

  return (
    <div className="ui2-layout">
      <aside className="ui2-sidebar">
        <div className="brand">
          <p className="eyebrow">TrailIQ</p>
          <h1>MVP Coach</h1>
        </div>

        <nav className="nav-list">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${view === item.id ? 'active' : ''}`}
              onClick={() => setView(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="session-box">
          <p>Sesion</p>
          <strong>{shortId(session?.user?.id)}</strong>
        </div>
      </aside>

      <main className="ui2-main">
        <header className="topbar card">
          <div>
            <h2>Panel de entrenamiento</h2>
            <p>Operativo y seguro. Base lista para diseño final.</p>
          </div>
          <div className="topbar-actions">
            <button onClick={onHealth} disabled={loading}>Health</button>
            <button onClick={onGetActivePlan} disabled={loading}>Traer plan activo</button>
          </div>
        </header>

        <section className="kpi-grid">
          {kpis.map((kpi) => (
            <article key={kpi.label} className="kpi card">
              <p>{kpi.label}</p>
              <h3>{kpi.value}</h3>
            </article>
          ))}
        </section>

        {error ? <section className="card"><pre className="error">{error}</pre></section> : null}

        {view === 'resumen' ? (
          <>
            <section className="card">
              <SectionTitle title="Autenticacion" subtitle="Supabase Auth obligatorio." />
              <div className="grid three">
                <label>
                  Email
                  <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@email.com" />
                </label>
                <label>
                  Password
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="********" />
                </label>
                <label>
                  User ID
                  <input value={userId} onChange={(e) => setUserId(e.target.value)} />
                </label>
              </div>
              <div className="actions auth-actions">
                <button onClick={signIn} disabled={loading}>Login</button>
                <button onClick={signUp} disabled={loading}>Signup</button>
                <button onClick={signOut} disabled={loading}>Logout</button>
              </div>
            </section>

            <section className="card">
              <SectionTitle title="Acciones rapidas" subtitle="Datos, coaching y estado del sistema." />
              <div className="actions">
                <button onClick={onSyncPreview} disabled={loading}>Sync preview</button>
                <button onClick={onSyncReal} disabled={loading}>Sync real</button>
                <button onClick={onCoachingInsight} disabled={loading}>Coaching insight</button>
                <button onClick={onListPlans} disabled={loading}>Listar planes</button>
              </div>
            </section>

            <section className="stats-grid">
              <article className="card">
                <h3>Sync</h3>
                <p>Actividades: <strong>{syncData?.activities_fetched ?? '-'}</strong></p>
                <p>Procesadas: <strong>{syncData?.activities_processed ?? syncData?.activities_saved ?? '-'}</strong></p>
              </article>
              <article className="card">
                <h3>Insight</h3>
                <p>Readiness: <strong>{insightData?.recommendation?.readiness || '-'}</strong></p>
                <p>Objetivo semana: <strong>{insightData?.next_week_target || '-'}</strong></p>
              </article>
              <article className="card">
                <h3>Ultima accion</h3>
                <p><strong>{lastAction || '-'}</strong></p>
              </article>
            </section>
          </>
        ) : null}

        {view === 'planes' ? (
          <>
            <section className="card">
              <SectionTitle title="Plan activo" subtitle="Creacion, publicacion y seleccion de plan." />
              <div className="grid three">
                <label>
                  Base URL
                  <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
                </label>
                <label>
                  Plan ID
                  <input value={planId} onChange={(e) => setPlanId(e.target.value)} placeholder="se autocompleta" />
                </label>
                <label>
                  Nombre plan
                  <input value={planName} onChange={(e) => setPlanName(e.target.value)} />
                </label>
              </div>
              <div className="grid two">
                <label>
                  Race name
                  <input value={raceName} onChange={(e) => setRaceName(e.target.value)} />
                </label>
                <label>
                  Planes disponibles
                  <select value={planId} onChange={async (e) => { await onSelectPlan(e.target.value); }}>
                    <option value="">Seleccionar plan</option>
                    {plansData.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name || plan.id} ({plan.status || 'unknown'})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid three">
                <label>
                  total_weeks
                  <input type="number" min="1" max="16" value={totalWeeks} onChange={(e) => setTotalWeeks(Number(e.target.value))} />
                </label>
                <label>
                  base_km
                  <input type="number" min="5" max="300" value={baseKm} onChange={(e) => setBaseKm(Number(e.target.value))} />
                </label>
                <label>
                  base_elevation_m
                  <input type="number" min="0" max="20000" value={baseElevation} onChange={(e) => setBaseElevation(Number(e.target.value))} />
                </label>
              </div>
              <label>
                goal
                <input value={goal} onChange={(e) => setGoal(e.target.value)} />
              </label>
              <div className="actions">
                <button onClick={onCreatePlan} disabled={loading}>Crear plan</button>
                <button onClick={onAutogenerate} disabled={loading}>Autogenerar semanas</button>
                <button onClick={onPublish} disabled={loading}>Publicar plan</button>
                <button onClick={onOverview} disabled={loading}>Ver overview</button>
                <button onClick={onWeeks} disabled={loading}>Ver semanas</button>
              </div>
            </section>

            <section className="card">
              <SectionTitle title="Semanas" subtitle="Resumen de cargas del plan seleccionado." />
              {visibleWeeks.length === 0 ? (
                <p className="muted">No hay semanas visibles.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Week</th>
                        <th>Focus</th>
                        <th>Target km</th>
                        <th>Elevacion m</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleWeeks.map((week) => (
                        <tr key={week.id}>
                          <td>{week.week_index ?? '-'}</td>
                          <td>{week.focus ?? '-'}</td>
                          <td>{week.target_km ?? '-'}</td>
                          <td>{week.target_elevation_m ?? '-'}</td>
                          <td><StatusBadge value={week.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        ) : null}

        {view === 'calendario' ? (
          <>
            <section className="card">
              <SectionTitle title="Calendario" subtitle="Distribucion semanal por dias y sesiones." />
              <label className="check-line">
                <input type="checkbox" checked={includeArchived} onChange={(e) => setIncludeArchived(e.target.checked)} />
                Mostrar archivados
              </label>
              <div className="actions">
                <button onClick={onCalendar} disabled={loading}>Recargar calendario</button>
              </div>
            </section>

            <section className="card">
              {!calendarData?.weeks?.length ? (
                <p className="muted">No hay calendario cargado.</p>
              ) : (
                <div className="calendar-grid">
                  {calendarData.weeks.map((week) => (
                    <article key={week.week_id} className="week-card">
                      <h3>Semana {week.week_index ?? '-'}</h3>
                      <p className="muted">{week.focus || 'Sin foco'}</p>
                      <ul>
                        {(week.days || []).map((day) => (
                          <li key={`${week.week_id}-${day.day_of_week}`}>
                            <strong>Dia {day.day_of_week}:</strong>{' '}
                            {(day.sessions || []).map((s) => s.title).join(', ') || 'Sin sesiones'}
                          </li>
                        ))}
                      </ul>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : null}

        {view === 'edicion' ? (
          <section className="card">
            <SectionTitle title="Edicion" subtitle="PATCH y archivado de plan, semana y workout." />
            <label className="check-line">
              <input type="checkbox" checked={includeArchived} onChange={(e) => setIncludeArchived(e.target.checked)} />
              Mostrar archivados en selectores
            </label>

            <div className="editor-grid">
              <article className="editor-block">
                <h3>Editar plan</h3>
                <label>
                  name
                  <input value={editPlanName} onChange={(e) => setEditPlanName(e.target.value)} placeholder="Nuevo nombre" />
                </label>
                <label>
                  race_name
                  <input value={editPlanRaceName} onChange={(e) => setEditPlanRaceName(e.target.value)} placeholder="Nueva carrera" />
                </label>
                <label>
                  status
                  <input value={editPlanStatus} onChange={(e) => setEditPlanStatus(e.target.value)} placeholder="draft/published/archived" />
                </label>
                <div className="editor-actions">
                  <button onClick={onPatchPlan} disabled={loading}>Guardar plan</button>
                  <button className="danger" onClick={onArchivePlan} disabled={loading}>Archivar plan</button>
                </div>
              </article>

              <article className="editor-block">
                <h3>Editar semana</h3>
                <label>
                  Semana
                  <select value={selectedWeekId} onChange={async (e) => { setSelectedWeekId(e.target.value); if (e.target.value) await loadWeekWorkouts(e.target.value); }}>
                    <option value="">Seleccionar semana</option>
                    {visibleWeeks.map((week) => (
                      <option key={week.id} value={week.id}>
                        Semana {week.week_index ?? '-'} ({week.focus ?? '-'})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  focus
                  <input value={editWeekFocus} onChange={(e) => setEditWeekFocus(e.target.value)} placeholder="Base / Descarga..." />
                </label>
                <label>
                  target_km
                  <input value={editWeekTargetKm} onChange={(e) => setEditWeekTargetKm(e.target.value)} placeholder="45" />
                </label>
                <label>
                  target_elevation_m
                  <input value={editWeekTargetElevation} onChange={(e) => setEditWeekTargetElevation(e.target.value)} placeholder="1200" />
                </label>
                <label>
                  status
                  <input value={editWeekStatus} onChange={(e) => setEditWeekStatus(e.target.value)} placeholder="planned/archived" />
                </label>
                <div className="editor-actions">
                  <button onClick={onPatchWeek} disabled={loading}>Guardar semana</button>
                  <button className="danger" onClick={onArchiveWeek} disabled={loading}>Archivar semana</button>
                </div>
              </article>

              <article className="editor-block">
                <h3>Editar workout</h3>
                <label>
                  Workout
                  <select value={selectedWorkoutId} onChange={(e) => setSelectedWorkoutId(e.target.value)}>
                    <option value="">Seleccionar workout</option>
                    {visibleWorkouts.map((workout) => (
                      <option key={workout.id} value={workout.id}>
                        Dia {workout.day_of_week ?? '-'} - {workout.title ?? workout.id}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  title
                  <input value={editWorkoutTitle} onChange={(e) => setEditWorkoutTitle(e.target.value)} placeholder="Nuevo titulo" />
                </label>
                <label>
                  workout_type
                  <input value={editWorkoutType} onChange={(e) => setEditWorkoutType(e.target.value)} placeholder="easy_run / long_run..." />
                </label>
                <label>
                  day_of_week
                  <input value={editWorkoutDay} onChange={(e) => setEditWorkoutDay(e.target.value)} placeholder="1-7" />
                </label>
                <label>
                  duration_min
                  <input value={editWorkoutDuration} onChange={(e) => setEditWorkoutDuration(e.target.value)} placeholder="60" />
                </label>
                <label>
                  status
                  <input value={editWorkoutStatus} onChange={(e) => setEditWorkoutStatus(e.target.value)} placeholder="planned/done/archived" />
                </label>
                <div className="editor-actions">
                  <button onClick={onPatchWorkout} disabled={loading}>Guardar workout</button>
                  <button className="danger" onClick={onArchiveWorkout} disabled={loading}>Archivar workout</button>
                </div>
              </article>
            </div>
          </section>
        ) : null}

        {view === 'debug' ? (
          <section className="card output">
            <SectionTitle title="Debug tecnico" subtitle={`Ultima accion: ${lastAction || '-'} | Planes en memoria: ${plansData.length}`} />
            <details open>
              <summary>Raw JSON</summary>
              <pre>{JSON.stringify(rawResult, null, 2)}</pre>
            </details>
          </section>
        ) : null}
      </main>
    </div>
  );
}
