'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LogoMark, Spinner } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { api } from '@/lib/api';

type Invite = Awaited<ReturnType<typeof api.lookInvite>>;

export default function InvitePage() {
    const { token } = useParams<{ token: string }>();
    const { user, loading, logout } = useAuth();
    const [invite, setInvite] = useState<Invite | null>(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        api.lookInvite(token).then(setInvite).catch((e) => setError((e as Error).message));
    }, [token]);

    const accept = async () => {
        setBusy(true);
        try {
            const { project } = await api.acceptInvite(token);
            window.location.assign(`/project/${project}`);
        } catch (e) {
            setError((e as Error).message);
            setBusy(false);
        }
    };

    const next = `?next=/invite/${token}`;
    return (
        <main className="invite">
            <Link href="/" className="brand"><LogoMark /> TaskFlow</Link>
            {!invite && !error && <Spinner />}
            {(invite || error) && (
                <div className="panel" style={{ borderTopColor: invite?.color }}>
                    {invite ? (
                        <>
                            <p className="eyebrow">{invite.inviter} invited you</p>
                            <h1>{invite.project}</h1>
                            <p className="muted">You would join as {invite.role === 'admin' ? 'an' : 'a'} {invite.role}.{invite.locked && ' This link works only for the email address it was made for.'}</p>
                        </>
                    ) : (
                        <h1>Invitation unavailable</h1>
                    )}
                    {error && <p role="alert" className="alert">{error}</p>}
                    {invite && !loading && (user ? (
                        <div className="actions">
                            <button className="btn primary big" onClick={accept} disabled={busy}>Join as {user.name}</button>
                            <button className="btn ghost" onClick={logout}>Use another account</button>
                        </div>
                    ) : (
                        <div className="actions">
                            <Link className="btn primary big" href={`/register${next}`}>Create an account to join</Link>
                            <Link className="btn" href={`/login${next}`}>Sign in</Link>
                        </div>
                    ))}
                    {!invite && <Link className="btn" href="/">Go to the home page</Link>}
                </div>
            )}
        </main>
    );
}
