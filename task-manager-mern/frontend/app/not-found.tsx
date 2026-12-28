import Link from 'next/link';

export default function NotFound() {
    return (
        <main className="invite">
            <div className="panel">
                <h1>Page not found</h1>
                <p className="muted">That address does not lead anywhere.</p>
                <Link href="/" className="btn primary">Go to the home page</Link>
            </div>
        </main>
    );
}
