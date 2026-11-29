import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, ArrowUpRight, AudioLines, BookOpen, Bookmark, Download,
  Check, ChevronDown, ChevronRight, CircleHelp, Clock3, Command, FileCode2, FileText,
  Folder, FolderOpen, Library, ListChecks, LoaderCircle, MessageCircle, MoreHorizontal,
  Pencil, Plus, Search, Settings2, Sparkles, Star, X,
} from 'lucide-react';
import { toPng } from 'html-to-image';

type View = 'study' | 'library' | 'due' | 'chat' | 'settings';
type FolderRow = { id: string; name: string; pinned: number; relate_to_neighbours: number | boolean };
type ArtifactRow = { id: string; folder_id: string; name: string; kind: string; pinned: number; manifest_json: string };
type SourceRow = { id: string; folder_id: string; name: string; type: string; item_count: number };
type Workspace = { folders: FolderRow[]; artifacts: ArtifactRow[]; sources: SourceRow[]; due: { id: string; concept_id: string }[]; knowledge: { concept_id: string; status: string; score_avg: number }[] };

const initialWorkspace: Workspace = {
  folders: [{ id: 'rhetoric', name: 'Rhetoric & Style', pinned: 1, relate_to_neighbours: true }, { id: 'literature', name: 'Close Reading', pinned: 0, relate_to_neighbours: false }],
  artifacts: [
    { id: 'zeugma-trainer', folder_id: 'rhetoric', name: 'Zeugma Trainer', kind: 'jsx', pinned: 1, manifest_json: '{"role":"Practice identifying and writing zeugma"}' },
    { id: 'clause-builder', folder_id: 'rhetoric', name: 'Clause Builder', kind: 'lesson_runner', pinned: 0, manifest_json: '{"role":"Build clauses with concrete and abstract nouns"}' },
    { id: 'passage-notes', folder_id: 'literature', name: 'Passage Notes', kind: 'jsx', pinned: 0, manifest_json: '{"role":"Practice close reading with a source passage"}' },
  ],
  sources: [{ id: 'pride-and-prejudice', folder_id: 'rhetoric', name: 'Pride and Prejudice', type: 'sample', item_count: 0 }],
  due: [{ id: 'srs-zeugma', concept_id: 'zeugma' }],
  knowledge: [{ concept_id: 'zeugma', status: 'in_progress', score_avg: 0.72 }, { concept_id: 'metaphor', status: 'unread', score_avg: 0 }],
};

const navItems: { id: View; label: string; icon: typeof BookOpen }[] = [
  { id: 'study', label: 'Study', icon: BookOpen },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'due', label: 'Due today', icon: Clock3 },
  { id: 'chat', label: 'Studio chat', icon: MessageCircle },
];

const passage = '“She took her leave of the parlour and left behind every trace of her patience.”';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? `Request failed (${response.status})`);
  return body as T;
}

function PencilRule({ accent = false }: { accent?: boolean }) {
  return <svg aria-hidden="true" className={`pencil-rule${accent ? ' is-accent' : ''}`} viewBox="0 0 320 6" preserveAspectRatio="none"><path d="M0 3 32 2.1 64 3.8 96 2.2 128 3.7 160 2.3 192 3.8 224 2.1 256 3.7 288 2.3 320 3" /></svg>;
}

function App() {
  const [view, setView] = useState<View>('study');
  const [workspace, setWorkspace] = useState(initialWorkspace);
  const [activeFolder, setActiveFolder] = useState('rhetoric');
  const [activeArtifact, setActiveArtifact] = useState('zeugma-trainer');
  const [loaded, setLoaded] = useState(false);
  const [answer, setAnswer] = useState('');
  const [checked, setChecked] = useState(false);
  const [query, setQuery] = useState('');
  const [sourceMatches, setSourceMatches] = useState<{ id: string; sourceId: string; sortIndex: number; text: string; meta: { chapter?: number } }[]>([]);
  const [endpoint, setEndpoint] = useState({ baseURL: '', apiKey: '' });
  const [endpointReady, setEndpointReady] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [model, setModel] = useState('');
  const [effort, setEffort] = useState('Medium');
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'assistant'; text: string }[]>([]);
  const [chatBusy, setChatBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [endpointError, setEndpointError] = useState('');

  useEffect(() => {
    request<Workspace>('/api/workspace').then(setWorkspace).catch(() => undefined).finally(() => setLoaded(true));
    request<{ baseURL: string; configured: boolean }>('/api/settings/endpoint').then((value) => {
      setEndpoint((current) => ({ ...current, baseURL: value.baseURL }));
      setEndpointReady(value.configured);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!query.trim()) {
      setSourceMatches([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      Promise.all(workspace.sources.map((source) => request<{ items: typeof sourceMatches }>(`/api/sources/${source.id}/search?q=${encodeURIComponent(query)}`)))
        .then((results) => { if (active) setSourceMatches(results.flatMap((result) => result.items)); })
        .catch(() => { if (active) setSourceMatches([]); });
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query, workspace.sources]);

  const folder = workspace.folders.find((item) => item.id === activeFolder) ?? workspace.folders[0];
  const artifact = workspace.artifacts.find((item) => item.id === activeArtifact) ?? workspace.artifacts[0];
  const visibleArtifacts = useMemo(() => workspace.artifacts.filter((item) => item.name.toLowerCase().includes(query.toLowerCase())), [workspace.artifacts, query]);

  function notify(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 2600);
  }

  async function captureLesson() {
    const target = document.querySelector('.lesson-column');
    if (!(target instanceof HTMLElement)) return;
    try {
      await document.fonts.ready;
      const image = await toPng(target, { backgroundColor: '#FAF8F4', pixelRatio: 2, cacheBust: true });
      const link = document.createElement('a');
      link.download = `${artifact?.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') ?? 'study-note'}.png`;
      link.href = image;
      link.click();
      notify('Study card exported');
    } catch {
      notify('Could not capture this study card');
    }
  }

  async function refreshModels() {
    setEndpointError('');
    try {
      const result = await request<{ data: { id: string }[] }>('/api/ai/models');
      const available = result.data.map((item) => item.id);
      setModels(available);
      if (!model && available.length) setModel(available[0]);
      notify(`${available.length} models found`);
    } catch (error) {
      setEndpointError(error instanceof Error ? error.message : 'Could not discover models.');
    }
  }

  async function saveEndpoint() {
    setEndpointError('');
    try {
      await request('/api/settings/endpoint', { method: 'PUT', body: JSON.stringify(endpoint) });
      setEndpointReady(true);
      notify('Endpoint saved');
      await refreshModels();
    } catch (error) {
      setEndpointError(error instanceof Error ? error.message : 'Could not save endpoint.');
    }
  }

  async function sendChat(event: React.FormEvent) {
    event.preventDefault();
    if (!chatInput.trim()) return;
    const prompt = chatInput.trim();
    setChatMessages((items) => [...items, { role: 'user', text: prompt }]);
    setChatInput('');
    if (!endpointReady) {
      setChatMessages((items) => [...items, { role: 'assistant', text: 'Connect an OpenAI-compatible endpoint in Settings to start a studio conversation.' }]);
      return;
    }
    setChatBusy(true);
    try {
      const result = await request<{ choices: { message: { content: string | null } }[] }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ model: model || models[0], reasoning_effort: effort.toLowerCase(), messages: [{ role: 'system', content: `You are a concise writing and rhetoric tutor. Current folder: ${folder.name}. Active artifact: ${artifact.name}.` }, ...chatMessages.map((item) => ({ role: item.role, content: item.text })), { role: 'user', content: prompt }] }),
      });
      setChatMessages((items) => [...items, { role: 'assistant', text: result.choices[0]?.message.content ?? 'The model returned an empty response.' }]);
    } catch (error) {
      setChatMessages((items) => [...items, { role: 'assistant', text: error instanceof Error ? error.message : 'The endpoint request failed.' }]);
    } finally {
      setChatBusy(false);
    }
  }

  async function rateRecall(rating: 'again' | 'hard' | 'good' | 'easy') {
    try { await request(`/api/srs/${workspace.due[0]?.concept_id ?? 'zeugma'}/review`, { method: 'POST', body: JSON.stringify({ rating }) }); } catch { /* local session remains usable if API is unavailable */ }
    setWorkspace((current) => ({ ...current, due: current.due.slice(1) }));
    notify(rating === 'again' ? 'We’ll revisit this soon' : 'Recall scheduled');
    setChecked(false);
    setAnswer('');
  }

  function selectFolder(id: string) {
    setActiveFolder(id);
    const first = workspace.artifacts.find((item) => item.folder_id === id);
    if (first) setActiveArtifact(first.id);
  }

  async function toggleFolderContext() {
    if (!folder) return;
    const relateToNeighbours = !Boolean(folder.relate_to_neighbours);
    try {
      await request(`/api/folders/${folder.id}`, { method: 'PATCH', body: JSON.stringify({ relateToNeighbours }) });
      setWorkspace((current) => ({ ...current, folders: current.folders.map((item) => item.id === folder.id ? { ...item, relate_to_neighbours: relateToNeighbours } : item) }));
      notify(`Folder context ${relateToNeighbours ? 'on' : 'off'}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not update folder context');
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => setView('study')} aria-label="Folio home"><span className="brand-mark"><Pencil size={17} /></span><span>folio</span></button>
        <div className="workspace-switch"><div className="workspace-avatar">A</div><div className="workspace-name"><strong>Artem’s studio</strong><span>Personal workspace</span></div><ChevronDown size={15} /></div>
        <div className="side-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Workspace">
          {navItems.map(({ id, label, icon: Icon }) => <button key={id} className={`nav-item${view === id ? ' active' : ''}`} onClick={() => setView(id)}><Icon size={17} strokeWidth={1.8} /><span>{label}</span>{id === 'due' && <span className="nav-count">{workspace.due.length}</span>}</button>)}
        </nav>
        <div className="tree-head"><span className="side-label">YOUR FOLDERS</span><button className="icon-button small" title="New folder" onClick={() => notify('Folder creation is coming next')}><Plus size={15} /></button></div>
        <div className="folder-tree">
          {workspace.folders.map((item) => <div key={item.id}>
            <button className={`tree-folder${activeFolder === item.id ? ' selected' : ''}`} onClick={() => selectFolder(item.id)}><ChevronDown size={13} /><FolderOpen size={16} /><span>{item.name}</span>{item.pinned ? <Star size={12} className="pin-star" fill="currentColor" /> : null}</button>
            {activeFolder === item.id && workspace.artifacts.filter((entry) => entry.folder_id === item.id).map((entry) => <button key={entry.id} className={`tree-file${activeArtifact === entry.id ? ' current' : ''}`} onClick={() => { setActiveArtifact(entry.id); setView('study'); }}><FileCode2 size={15} /><span>{entry.name}</span></button>)}
          </div>)}
        </div>
        <div className="sidebar-bottom"><button className={`nav-item${view === 'settings' ? ' active' : ''}`} onClick={() => setView('settings')}><Settings2 size={17} /><span>Settings</span></button><div className="profile-row"><div className="profile-avatar">AC</div><div><strong>Artem C.</strong><span>Local workspace</span></div><MoreHorizontal size={17} /></div></div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>{folder?.name ?? 'Workspace'}</span><ChevronRight size={14} /><strong>{view === 'settings' ? 'Settings' : view === 'due' ? 'Due today' : view === 'chat' ? 'Studio chat' : view === 'library' ? 'Library' : artifact?.name ?? 'Study'}</strong></div>
          <div className="top-actions"><button className="search-trigger" onClick={() => setView('library')}><Search size={15} /><span>Search</span><kbd><Command size={11} /> K</kbd></button>{view === 'study' && <button className="icon-button" title="Export study card as PNG" aria-label="Export study card as PNG" onClick={captureLesson}><Download size={16} /></button>}<button className="icon-button" title="Help" aria-label="Help" onClick={() => notify('Study Studio')}><CircleHelp size={17} /></button><button className="endpoint-indicator" onClick={() => setView('settings')}><span className={`status-dot${endpointReady ? ' connected' : ''}`} />{endpointReady ? 'Endpoint connected' : 'Connect endpoint'}</button></div>
        </header>

        {view === 'study' && <section className="content study-page">
          <div className="page-heading"><div><div className="eyebrow">A SMALL DAILY PRACTICE</div><h1>Make language <em>linger.</em></h1><p>One thoughtful exercise at a time. Pick up where you left off.</p></div><button className="outline-pill" onClick={() => setView('library')}><Library size={15} /> Browse library</button></div>
          <div className="study-layout">
            <div className="lesson-column">
              <div className="lesson-meta"><span className="lesson-tag"><span className="tag-dot" /> RHETORIC · FIGURES OF SPEECH</span><span className="lesson-count">{checked ? '5' : '4'} <span>/ 12</span></span></div>
              <div className="progress-line"><span style={{ width: checked ? '42%' : '34%' }} /></div>
              <div className="source-line"><BookOpen size={14} /><span>Pride and Prejudice</span><span className="source-divider">·</span><span>Chapter 14</span><button title="Source details" onClick={() => setView('library')}><ArrowUpRight size={13} /></button></div>
              <p className="passage">{passage}</p>
              <p className="exercise-prompt">Reshape the sentence into a single <strong>zeugma</strong>, governed by one verb.</p>
              <label className="answer-field"><span className="eyebrow">YOUR ZEUGMA</span><input value={answer} onChange={(event) => { setAnswer(event.target.value); setChecked(false); }} onKeyDown={(event) => { if (event.key === 'Enter') setChecked(true); }} placeholder="She took her cloak and his patience" /><PencilRule accent={Boolean(answer)} /></label>
              {checked && <div className="feedback-note"><span className="feedback-score">8.5 <small>/ 10</small></span><p>A crisp pivot on <strong>“took”</strong> links a physical object with an emotional state. Try ending right on the punchline.</p></div>}
              <div className="lesson-actions">{checked ? <button className="primary-pill" onClick={() => rateRecall('good')}>Continue <ArrowRight size={15} /></button> : <><button className="primary-pill" disabled={!answer.trim()} onClick={() => setChecked(true)}>Check answer <ArrowRight size={15} /></button><button className="quiet-button" onClick={() => { setAnswer(''); notify('A new prompt is ready'); }}>New sentence</button></>}</div>
              {checked && <div className="recall-section"><span className="eyebrow">HOW WELL DID THIS CLICK?</span><div className="recall-options"><button onClick={() => rateRecall('again')}>Again <small>10m</small></button><button onClick={() => rateRecall('hard')}>Hard <small>1d</small></button><button onClick={() => rateRecall('good')}>Good <small>4d</small></button><button onClick={() => rateRecall('easy')}>Easy <small>9d</small></button></div></div>}
            </div>
            <aside className="study-rail">
              <div className="rail-block"><div className="rail-title"><span className="eyebrow">TODAY’S RHYTHM</span><MoreHorizontal size={16} /></div><div className="streak-row"><span className="streak-number">04</span><div><strong>day streak</strong><span>Small steps add up.</span></div><div className="streak-mark">✳</div></div><div className="week-dots">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => <div key={`${day}-${index}`} className={index < 4 ? 'done' : ''}><span>{day}</span><i>{index < 4 ? <Check size={11} /> : null}</i></div>)}</div></div>
              <div className="rail-block focus-block"><span className="eyebrow">CURRENT FOCUS</span><h3>Zeugma</h3><p>One word, two meanings. Let the second meaning turn the sentence.</p><div className="focus-meter"><span style={{ width: `${Math.round((workspace.knowledge.find((item) => item.concept_id === 'zeugma')?.score_avg ?? 0.72) * 100)}%` }} /></div><div className="meter-caption"><span>Developing</span><span>72%</span></div><button className="rail-link" onClick={() => setView('library')}>View study map <ArrowRight size={13} /></button></div>
              <div className="rail-block source-block"><div className="eyebrow">IN THIS FOLDER</div><div className="rail-source"><BookOpen size={15} /><span>Pride and Prejudice</span><span className="source-kind">BOOK</span></div><div className="rail-source"><ListChecks size={15} /><span>Clause Builder</span><span className="source-kind">LESSON</span></div></div>
            </aside>
          </div>
        </section>}

        {view === 'library' && <section className="content library-page">
          <div className="page-heading library-heading"><div><div className="eyebrow">YOUR PERSONAL VAULT</div><h1>Library</h1><p>Books, lessons, and the ideas you’re collecting.</p></div><button className="primary-pill" onClick={() => notify('Import supports plain text in this preview')}><Plus size={15} /> Add to library</button></div>
          <div className="library-controls"><label className="library-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a lesson or source" /></label><button className="filter-button"><span>All items</span><ChevronDown size={14} /></button></div>
          <div className="library-section"><div className="section-title-row"><span className="eyebrow">LESSONS</span><span>{visibleArtifacts.length} items</span></div>{visibleArtifacts.filter((item) => item.folder_id === activeFolder).map((item, index) => <button key={item.id} className="library-row" onClick={() => { setActiveArtifact(item.id); setView('study'); }}><span className={`file-glyph glyph-${index % 3}`}>{item.kind === 'lesson_runner' ? <ListChecks size={17} /> : <FileCode2 size={17} />}</span><span className="library-row-copy"><strong>{item.name}</strong><small>{JSON.parse(item.manifest_json || '{}').role ?? 'Interactive study artifact'}</small></span><span className="library-row-meta">{item.kind === 'lesson_runner' ? 'LESSON' : 'INTERACTIVE'}</span><ArrowUpRight size={15} className="row-arrow" /></button>)}</div>
          <div className="library-section"><div className="section-title-row"><span className="eyebrow">{query.trim() ? 'MATCHING PASSAGES' : 'SOURCES'}</span><span>{query.trim() ? `${sourceMatches.length} matches` : `${workspace.sources.filter((item) => item.folder_id === activeFolder).length} items`}</span></div>{query.trim() ? sourceMatches.map((item) => { const source = workspace.sources.find((entry) => entry.id === item.sourceId); return <div key={item.id} className="library-row source-row"><span className="file-glyph source-glyph"><BookOpen size={17} /></span><span className="library-row-copy"><strong>{source?.name ?? 'Source passage'} · Chapter {item.meta.chapter ?? '—'}</strong><small>{item.text}</small></span><span className="library-row-meta">PASSAGE</span></div>; }) : workspace.sources.filter((item) => item.folder_id === activeFolder).map((item) => <div key={item.id} className="library-row source-row"><span className="file-glyph source-glyph"><BookOpen size={17} /></span><span className="library-row-copy"><strong>{item.name}</strong><small>Connected source · sample collection</small></span><span className="library-row-meta">BOOK</span><button className="icon-button small" onClick={() => notify('Source is ready to use in lessons')} title="Source details"><MoreHorizontal size={17} /></button></div>)}</div>
          <div className="study-map"><div className="section-title-row"><span className="eyebrow">STUDY MAP</span><button className="text-link" onClick={() => setView('due')}>See due queue <ArrowRight size={13} /></button></div><div className="map-items">{workspace.knowledge.map((item) => <div key={item.concept_id} className={`map-item ${item.status}`}><span className="map-state">{item.status === 'in_progress' ? <Pencil size={13} /> : <Bookmark size={13} />}</span><div><strong>{item.concept_id[0].toUpperCase() + item.concept_id.slice(1)}</strong><span>{item.status === 'unread' ? 'Not started' : 'In progress'}</span></div><span className="map-progress">{item.status === 'unread' ? '—' : `${Math.round(item.score_avg * 100)}%`}</span></div>)}</div></div>
        </section>}

        {view === 'due' && <section className="content due-page"><div className="page-heading"><div><div className="eyebrow">SPACED RECALL</div><h1>Due today</h1><p>Bring a few useful ideas back to mind.</p></div><div className="due-total"><strong>{workspace.due.length}</strong><span>to review</span></div></div>{workspace.due.length ? <div className="due-card"><div className="lesson-meta"><span className="lesson-tag"><span className="tag-dot" /> RHETORIC · RECALL</span><span className="lesson-count">01 <span>/ {String(workspace.due.length).padStart(2, '0')}</span></span></div><hr className="soft-rule" /><div className="due-question"><span className="eyebrow">ZEUGMA</span><h2>What makes a zeugma memorable?</h2>{checked && <div className="answer-reveal"><span className="eyebrow">A USEFUL ANSWER</span><p>One governing word connects two unlike ideas, creating a surprising turn in meaning.</p></div>}</div><div className="due-bottom">{checked ? <><span className="eyebrow">HOW WELL DID YOU RECALL IT?</span><div className="recall-options wide">{(['again', 'hard', 'good', 'easy'] as const).map((rating) => <button key={rating} onClick={() => rateRecall(rating)}>{rating[0].toUpperCase() + rating.slice(1)}<small>{{ again: '10m', hard: '1d', good: '4d', easy: '9d' }[rating]}</small></button>)}</div></> : <button className="primary-pill" onClick={() => setChecked(true)}>Show answer <ArrowRight size={15} /></button>}</div></div> : <div className="empty-state"><span className="empty-icon"><Check size={21} /></span><h2>Nothing due right now.</h2><p>You’re caught up. Come back when another idea is ready.</p><button className="outline-pill" onClick={() => setView('study')}>Back to study <ArrowRight size={14} /></button></div>}</section>}

        {view === 'chat' && <section className="content chat-page"><div className="chat-heading"><div><div className="eyebrow">META-AI · {folder?.name.toUpperCase()}</div><h1>Studio chat</h1></div><button className="outline-pill" onClick={() => setView('settings')}><Settings2 size={14} /> Endpoint settings</button></div><div className="chat-context"><span className="context-mark"><Folder size={15} /></span><span>{folder?.relate_to_neighbours ? <>Using notes and sources from <strong>{folder.name}</strong></> : <>Folder context is off for <strong>{folder?.name}</strong></>}</span><button className={`context-on${folder?.relate_to_neighbours ? '' : ' off'}`} onClick={toggleFolderContext}>{folder?.relate_to_neighbours ? 'Context on' : 'Context off'}</button></div><div className="chat-thread">{chatMessages.length === 0 ? <div className="chat-empty"><Sparkles size={17} /><p>Ask for a new exercise, a clearer explanation, or a fresh way into a passage.</p><button onClick={() => setChatInput('Make a short exercise about zeugma using a sentence from my source.')}>Make a zeugma exercise <ArrowUpRight size={13} /></button></div> : chatMessages.map((message, index) => <div key={`${message.role}-${index}`} className={`chat-message ${message.role}`}><span className="message-author">{message.role === 'user' ? 'YOU' : 'STUDIO'}</span><p>{message.text}</p></div>)}{chatBusy && <div className="quiet-thinking"><LoaderCircle size={14} className="spin" /> Thinking…</div>}</div><form className="chat-composer" onSubmit={sendChat}><textarea value={chatInput} onChange={(event) => setChatInput(event.target.value)} placeholder="Ask to refine or build a lesson…" rows={2} /><div className="composer-toolbar"><label className="model-select"><Sparkles size={14} /><select value={model} onChange={(event) => setModel(event.target.value)} aria-label="Model">{models.length ? models.map((item) => <option key={item}>{item}</option>) : <option value="">Discover models in Settings</option>}</select><ChevronDown size={13} /></label><div className="composer-right"><select className="effort-select" value={effort} onChange={(event) => setEffort(event.target.value)} aria-label="Reasoning effort"><option>Low</option><option>Medium</option><option>High</option></select><button className="send-button" type="submit" disabled={!chatInput.trim() || chatBusy} title="Send message"><ArrowRight size={16} /></button></div></div></form></section>}

        {view === 'settings' && <section className="content settings-page"><div className="page-heading"><div><div className="eyebrow">PREFERENCES</div><h1>Settings</h1><p>Choose how Folio connects and remembers.</p></div></div><div className="settings-layout"><nav className="settings-nav"><button className="active"><Sparkles size={15} /> AI endpoint</button><button onClick={() => notify('Workspace settings are stored locally')}><Folder size={15} /> Workspace</button><button onClick={() => notify('Storage is saved in your local database')}><DatabaseIcon /> Storage</button></nav><div className="settings-content"><div className="settings-title"><div><h2>OpenAI-compatible endpoint</h2><p>Connect a hosted provider or a local model server. Your API key stays on this server and is never sent to the browser after saving.</p></div><span className={`settings-status ${endpointReady ? 'ok' : ''}`}><span className="status-dot" />{endpointReady ? 'Connected' : 'Not connected'}</span></div><label className="setting-field"><span className="eyebrow">BASE URL</span><input value={endpoint.baseURL} onChange={(event) => setEndpoint({ ...endpoint, baseURL: event.target.value })} placeholder="https://api.openai.com/v1" /><PencilRule /></label><label className="setting-field"><span className="eyebrow">API KEY</span><input type="password" autoComplete="new-password" value={endpoint.apiKey} onChange={(event) => setEndpoint({ ...endpoint, apiKey: event.target.value })} placeholder={endpointReady ? 'Saved · enter a new key to replace' : 'sk-…'} /><PencilRule /></label>{endpointError && <p className="error-message"><X size={14} />{endpointError}</p>}<div className="settings-actions"><button className="primary-pill" onClick={saveEndpoint}>Save endpoint <Check size={15} /></button><button className="outline-pill" onClick={refreshModels}><AudioLines size={15} /> Discover models</button></div><div className="model-results"><div className="section-title-row"><span className="eyebrow">AVAILABLE MODELS</span><span>{models.length || (endpointReady ? 'Discover to refresh' : 'Not loaded')}</span></div>{models.slice(0, 8).map((item) => <div key={item} className="model-list-row"><span>{item}</span>{item === model && <span className="default-model">Selected</span>}</div>)}{!models.length && <div className="models-placeholder">Models appear here after connecting and discovering your endpoint.</div>}</div><p className="settings-footnote">For Vercel deployments, set <code>TURSO_DATABASE_URL</code> and <code>TURSO_AUTH_TOKEN</code>. Local development uses a SQLite file in <code>data/</code>.</p></div></div></section>}

        <footer className="app-footer"><span>Folio <span className="footer-dot">·</span> a quieter way to learn</span><span>{loaded ? 'All changes saved' : 'Connecting to your library…'} <span className="save-dot" /></span></footer>
      </main>
      <nav className="mobile-nav" aria-label="Main navigation">{navItems.map(({ id, label, icon: Icon }) => <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}><Icon size={18} /><span>{label === 'Due today' ? 'Due' : label === 'Studio chat' ? 'Chat' : label}</span></button>)}<button className={view === 'settings' ? 'active' : ''} onClick={() => setView('settings')}><Settings2 size={18} /><span>Settings</span></button></nav>
      {notice && <div className="toast" role="status"><Check size={15} />{notice}</div>}
    </div>
  );
}

function DatabaseIcon() { return <FileText size={15} />; }

export default App;
