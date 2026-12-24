'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Dedication, Lettering } from './pool/Marker';

export default function EntryReceipt({ entryId, year, name }: { entryId: number; year: number; name: string }) {
    const heading = useRef<HTMLDivElement>(null);
    const [copied, setCopied] = useState('');
    useEffect(() => { heading.current?.focus(); window.scrollTo(0, 0); }, []);
    const path = `/big_board?year=${year}&entry=${entryId}`;
    const copyLink = async () => {
        const url = window.location.origin + path;
        try { await navigator.clipboard.writeText(url); setCopied('Link copied.'); }
        catch { setCopied(`This browser can’t copy for you. Here’s the link: ${url}`); }
    };
    return <main>
        <div className="pool-form pt-6">
            <div ref={heading} tabIndex={-1} className="!outline-none"><Lettering className="smaller">You’re on the board.</Lettering></div>
            <section className="board-panel mt-6" aria-label="Your entry">
                <h2 className="card-title">Super Bowl {year}</h2>
                <p className="written text-4xl leading-tight">{name}</p>
                <p className="mt-2">Ticket #{entryId}</p>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    <Link className="board-button primary" href={path}>Open My Picks</Link>
                    <button className="board-button" onClick={copyLink}>Copy link to my picks</button>
                </div>
                <p role="status" className="mt-2">{copied}</p>
                <p className="pool-muted">Your picks are saved. Anyone with the link can see them.</p>
            </section>
            {/* A full reload is what guarantees the next person gets an empty form. */}
            <button className="board-button mt-5 w-full" onClick={() => window.location.reload()}>Start another entry</button>
        </div>
        <Dedication />
    </main>;
}
