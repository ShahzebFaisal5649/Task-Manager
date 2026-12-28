const PATHS: Record<string, string> = {
    home: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',
    check: 'M4 12.5l5 5L20 6.5',
    tasks: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
    board: 'M4 4h4v16H4zM10 4h4v11h-4zM16 4h4v7h-4z',
    calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
    chart: 'M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-7',
    bell: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4',
    settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
    search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l4 4',
    plus: 'M12 5v14M5 12h14',
    close: 'M6 6l12 12M18 6L6 18',
    menu: 'M4 7h16M4 12h16M4 17h16',
    left: 'M15 5l-7 7 7 7',
    right: 'M9 5l7 7-7 7',
    arrow: 'M4 12h16M14 6l6 6-6 6',
    sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
    moon: 'M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z',
    out: 'M14 4h5v16h-5M4 12h11M11 8l4 4-4 4',
    comment: 'M4 5h16v11H9l-5 4z',
    users: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-3.5 2.7-6 6-6s6 2.500 6 6M16 4.500a3.500 3.500 0 010 6.500M17 14.500c2.500.7 4 2.800 4 5.500',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    link: 'M10 14l4-4M9 7l2-2a4 4 0 016 6l-2 2M15 17l-2 2a4 4 0 01-6-6l2-2',
    download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
};

export function Icon({ name, size = 18 }: { name: keyof typeof PATHS | string; size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={PATHS[name]} />
        </svg>
    );
}
