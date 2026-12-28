export function LogoMark({ size = 32 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
            <rect width="32" height="32" rx="9" fill="#6366f1" />
            <rect x="7" y="8" width="5" height="16" rx="2" fill="#fff" />
            <rect x="13.5" y="8" width="5" height="11" rx="2" fill="#fff" opacity=".75" />
            <rect x="20" y="8" width="5" height="7" rx="2" fill="#fff" opacity=".5" />
        </svg>
    );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
    return (
        <div role="status" className="flex min-h-[40vh] items-center justify-center">
            <span className="h-9 w-9 animate-spin rounded-full border-2 border-indigo-400/30 border-t-indigo-400" />
            <span className="sr-only">{label}</span>
        </div>
    );
}
