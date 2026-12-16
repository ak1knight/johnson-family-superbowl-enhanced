'use client';

import { useSyncExternalStore } from 'react';

const never = () => () => {};

// The server doesn't know the viewer's time zone, so the text only appears in the browser.
export default function LocalTime({ iso }: { iso: string }) {
    const text = useSyncExternalStore(never, () => new Date(iso).toLocaleString(undefined, {
        weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
    }), () => '…');
    return <time dateTime={iso}>{text}</time>;
}
