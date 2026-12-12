'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';

export default function EntryReceipt({ entryId, year, name }: { entryId: number; year: number; name: string }) {
    const heading = useRef<HTMLHeadingElement>(null);
    useEffect(() => { heading.current?.focus(); window.scrollTo(0, 0); }, []);
    return <section className="board-shell board-panel space-y-4" aria-labelledby="receipt-title" role="status">
        <p className="board-eyebrow">Entry saved · {year}</p>
        <h2 ref={heading} tabIndex={-1} id="receipt-title" className="text-2xl font-semibold">You’re on the board.</h2>
        <p className="break-words">{name}, your predictions are saved for {year}.</p>
        <p className="break-all text-sm">Receipt #{entryId}</p>
        <Link className="board-button inline-flex" href={`/big_board?year=${year}&entry=${entryId}`}>Open My Picks</Link>
        <p className="text-sm text-slate-300">Bookmark your My Picks link or pin your entry on this device. This is a public view link.</p>
    </section>;
}
