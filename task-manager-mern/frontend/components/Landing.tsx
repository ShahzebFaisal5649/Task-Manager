'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/context/Auth';
import { formatDue, localToday } from '@/lib/dates';
import { parseTask } from '@/lib/parseTask';
import { STATUS_LABEL } from '@/lib/types';
import { Icon } from './Icon';
import { LogoMark, Reveal, Spinner } from './ui';

const HeroBoard = dynamic(() => import('@/three/HeroBoard'), { ssr: false, loading: () => <div className="hero-canvas"><Spinner label="Loading the board" /></div> });

const SENTENCES = [
    'Email the venue next Friday, high priority #events',
    'Renew the domain in 2 weeks #admin',
    'Write the launch note tomorrow, in progress #copy',
    'Order new badges by 15 March, low priority',
];

/** The same reader the app uses, running live on the page. */
function Sentence() {
    const [text, setText] = useState(SENTENCES[0]);
    const [typing, setTyping] = useState(true);
    const [today, setToday] = useState('');

    useEffect(() => {
        const first = setTimeout(() => setToday(localToday()), 0);
        return () => clearTimeout(first);
    }, []);

    useEffect(() => {
        if (!typing || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        let sentence = 0;
        let length = SENTENCES[0].length;
        let hold = 40;
        const tick = setInterval(() => {
            if (hold > 0) {
                hold -= 1;
                return;
            }
            if (length >= SENTENCES[sentence].length) {
                sentence = (sentence + 1) % SENTENCES.length;
                length = 0;
            }
            length += 1;
            setText(SENTENCES[sentence].slice(0, length));
            if (length >= SENTENCES[sentence].length) hold = 50;
        }, 55);
        return () => clearInterval(tick);
    }, [typing]);

    const draft = today && text.trim() ? parseTask(text, today) : null;
    return (
        <div className="reader">
            <label>
                Type a task the way you would say it
                <input value={text} maxLength={120} onFocus={() => setTyping(false)} onChange={(e) => setText(e.target.value)} />
            </label>
            <dl aria-live="off">
                <div><dt>Title</dt><dd>{draft?.title ?? '—'}</dd></div>
                <div><dt>Due</dt><dd>{draft?.dueDate ? formatDue(draft.dueDate) : 'no date'}</dd></div>
                <div><dt>Priority</dt><dd>{draft && <span className={`priority ${draft.priority}`}>{draft.priority}</span>}</dd></div>
                <div><dt>Stage</dt><dd>{draft ? STATUS_LABEL[draft.status] : '—'}</dd></div>
                <div><dt>Tags</dt><dd>{draft?.tags.length ? draft.tags.map((t) => <span key={t} className="chip tag">#{t}</span>) : 'none'}</dd></div>
            </dl>
        </div>
    );
}

const SCREENS = [
    ['board', 'Board', 'Four stages, drag and drop with mouse, touch or keyboard, and changes from teammates arrive on their own.'],
    ['stacks', '3D view', 'Each column as a stack of cards on a table. Cards fly across when a task moves, and a click opens it.'],
    ['insights', 'Insights', 'Who is due what over the coming weeks, what was added against what was finished, and how often you hit the date.'],
    ['calendar', 'Calendar', 'A month grid and a landscape of the next six weeks, so a crowded Thursday stands out early.'],
] as const;

const FEATURES = [
    ['tasks', 'My tasks', 'Everything assigned to you across projects, sorted into overdue, today and later.'],
    ['users', 'Roles that mean something', 'Owner, admin, member and viewer are enforced on the server for every request.'],
    ['comment', 'The story stays with the task', 'Comments, checklists, assignments and a history of who changed what.'],
    ['bell', 'Told when it matters', 'A notice when someone assigns you work, comments on it or finishes something you added.'],
    ['search', 'Find anything', 'Press Ctrl K to jump to a task, a project or a page without touching the mouse.'],
    ['download', 'Spreadsheets in and out', 'Import and export boards as CSV, send due dates to your calendar and print a status report.'],
] as const;

/** Screens captured from the app itself. */
function Screens() {
    const [shown, setShown] = useState(0);
    const [file, name, text] = SCREENS[shown];
    return (
        <>
            <div role="group" aria-label="Choose a view" className="segmented">
                {SCREENS.map(([key, label], i) => <button key={key} aria-pressed={shown === i} onClick={() => setShown(i)}>{label}</button>)}
            </div>
            <div className="showcase">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img key={file} src={`/screens/${file}.jpg`} alt={`The ${name} screen of TaskFlow with example tasks`} width={1280} height={800} loading="lazy" />
            </div>
            <p className="caption">{text}</p>
        </>
    );
}

const ABILITIES = [
    ['See every project', [1, 1, 1, 1]],
    ['Comment on tasks', [1, 1, 1, 1]],
    ['Create, move and edit tasks', [1, 1, 1, 0]],
    ['Invite and manage people', [1, 1, 0, 0]],
    ['Delete the project', [1, 0, 0, 0]],
] as const;
const ROLES = ['Owner', 'Admin', 'Member', 'Viewer'];

export function Landing() {
    const { user } = useAuth();
    const [role, setRole] = useState(2);

    return (
        <div className="landing">
            <header className="land-nav">
                <Link href="/" className="brand"><LogoMark /> TaskFlow</Link>
                <nav aria-label="Page">
                    <a href="#writing">Quick entry</a>
                    <a href="#views">Views</a>
                    <a href="#teams">Teams</a>
                </nav>
                {user ? (
                    <Link href="/dashboard" className="btn primary">Open workspace</Link>
                ) : (
                    <span className="nav-actions">
                        <Link href="/login" className="btn ghost">Sign in</Link>
                        <Link href="/register" className="btn primary">Create account</Link>
                    </span>
                )}
            </header>

            <main>
                <section className="hero">
                    <div className="hero-words">
                        <h1>Work that moves where <em>everyone</em> can see it.</h1>
                        <p>Boards, deadlines and a team with clear roles. Write a task as one sentence, drag it across, and know what is late before it is.</p>
                        <div className="actions">
                            <Link href={user ? '/dashboard' : '/register'} className="btn primary big">{user ? 'Open workspace' : 'Start a board'} <Icon name="arrow" size={16} /></Link>
                            <a href="#writing" className="btn big">Try the quick entry</a>
                        </div>
                        <ul className="facts">
                            {['Mouse, touch and keyboard', 'Light and dark', 'CSV in and out'].map((fact) => <li key={fact}><Icon name="check" size={15} />{fact}</li>)}
                        </ul>
                    </div>
                    <div className="hero-stage">
                        <HeroBoard />
                        <p>Click a card to send it on.</p>
                    </div>
                </section>

                <section id="writing" className="band">
                    <Reveal>
                        <div className="band-words">
                            <h2>One sentence, a whole task</h2>
                            <p>Dates, priority, stage and tags are read out of what you write. You see the result before anything is saved, and you can change any of it.</p>
                        </div>
                    </Reveal>
                    <Reveal delay={100}><Sentence /></Reveal>
                </section>

                <section id="views" className="band views">
                    <Reveal>
                        <h2>The same work, seen the way you need it</h2>
                    </Reveal>
                    <Reveal delay={80}>
                        <Screens />
                    </Reveal>
                </section>

                <section className="band features" aria-labelledby="features-title">
                    <Reveal>
                        <h2 id="features-title">Everything a small team needs on one table</h2>
                    </Reveal>
                    <ol>
                        {FEATURES.map(([icon, name, text], i) => (
                            <li key={name}>
                                <Reveal delay={(i % 3) * 80}>
                                    <div className="feature">
                                        <span><Icon name={icon} size={22} /></span>
                                        <h3>{name}</h3>
                                        <p>{text}</p>
                                    </div>
                                </Reveal>
                            </li>
                        ))}
                    </ol>
                </section>

                <section id="teams" className="band tint">
                    <Reveal>
                        <div className="band-words">
                            <h2>Invite people without handing them the keys</h2>
                            <p>Each project has its own team. Send a private link, choose a role, and change it later. Comments, assignments and an activity trail keep the story with the task.</p>
                        </div>
                    </Reveal>
                    <Reveal delay={100}>
                        <div className="matrix">
                            <div role="group" aria-label="Choose a role" className="tabs">
                                {ROLES.map((r, i) => <button key={r} aria-pressed={role === i} onClick={() => setRole(i)}>{r}</button>)}
                            </div>
                            <ul>
                                {ABILITIES.map(([name, allowed]) => (
                                    <li key={name} className={allowed[role] ? 'yes' : 'no'}>
                                        <span><Icon name={allowed[role] ? 'check' : 'close'} size={14} /></span>
                                        {name}
                                        <span className="sr-only">{allowed[role] ? ': allowed' : ': not allowed'}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </Reveal>
                </section>

                <section className="closing">
                    <Reveal>
                        <h2>Put the first card on the board.</h2>
                        <Link href={user ? '/dashboard' : '/register'} className="btn primary big">{user ? 'Open workspace' : 'Create your account'}</Link>
                    </Reveal>
                </section>
            </main>
            <footer className="land-foot">
                <span><LogoMark size={20} /> TaskFlow</span>
                <a href="https://github.com/ShahzebFaisal5649/Task-Manager">Source on GitHub</a>
            </footer>
        </div>
    );
}
