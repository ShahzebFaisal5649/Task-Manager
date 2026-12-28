import jwt from 'jsonwebtoken';

function secret() {
    const value = process.env.JWT_SECRET;
    if (!value) throw new Error('JWT_SECRET is not set');
    return value;
}

export function signToken(userId: string) {
    return jwt.sign({ id: userId }, secret(), { expiresIn: '30d' });
}

export function readToken(header: string | null): string | null {
    if (!header?.startsWith('Bearer ')) return null;
    const key = secret();
    try {
        return (jwt.verify(header.slice(7), key) as { id: string }).id;
    } catch {
        return null;
    }
}
