import { createHash, timingSafeEqual } from 'node:crypto';
import { HOST_TOKEN_HEADER } from './host-token-header';

export { HOST_TOKEN_HEADER };
const digest = (value: string) => createHash('sha256').update(value).digest();

// Gate for routes that change results. Returns an error response, or null when the caller is the host.
// Fails closed: an unset or too-short server token rejects everyone rather than allowing everyone.
export function requireHost(req: Request, expected = process.env.HOST_ADMIN_TOKEN): Response | null {
    if (!expected || expected.length < 16) {
        return Response.json({ error: 'Results editing is not configured on this server.' }, { status: 503 });
    }
    const supplied = req.headers.get(HOST_TOKEN_HEADER) ?? '';
    // Hashing first gives equal-length buffers, so the comparison doesn't leak the token's length.
    if (!timingSafeEqual(digest(supplied), digest(expected))) {
        return Response.json({ error: 'Host token missing or incorrect.' }, { status: 401 });
    }
    return null;
}
