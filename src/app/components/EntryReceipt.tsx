'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import CardboardBoard, { PlayerName } from './pool/CardboardBoard';

export default function EntryReceipt({ entryId, year, name }: { entryId: number; year: number; name: string }) {
    const heading = useRef<HTMLHeadingElement>(null);
    const [copied, setCopied] = useState('');
    useEffect(() => { heading.current?.focus(); window.scrollTo(0, 0); }, []);
    const path = `/big_board?year=${year}&entry=${entryId}`;
    const copyLink = async () => {
        const url = window.location.origin + path;
        try { await navigator.clipboard.writeText(url); setCopied('Link copied.'); }
        catch { setCopied(`This browser can’t copy for you. Here’s the link: ${url}`); }
    };
    return <CardboardBoard className="mx-auto max-w-[590px] text-center">
        <section aria-labelledby="receipt-title">
            <h1 ref={heading} tabIndex={-1} id="receipt-title" className="ink-title !text-5xl !outline-none sm:!text-6xl">You’re on the board.</h1>
            <div className="ticket-stub">
                <p className="text-3xl"><PlayerName name={name} /></p>
                <p className="mt-2 font-bold">Super Bowl {year}, ticket #{entryId}</p>
                <div className="ticket-bars" aria-hidden="true" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
                <Link className="board-button primary" href={path}>Open My Picks</Link>
                <button className="board-button" onClick={copyLink}>Copy link to my picks</button>
            </div>
            <p role="status" className="mt-2 text-sm">{copied}</p>
            <p className="pool-muted mt-2 text-sm">Your picks are saved. Anyone with the link can see them.</p>
            {/* A full reload is what guarantees the next person gets an empty form. */}
            <button className="board-button mt-5" onClick={() => window.location.reload()}>Start another entry</button>
        </section>
    </CardboardBoard>;
}
