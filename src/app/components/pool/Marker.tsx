import type { ReactNode } from 'react';

// Hand-cut block letters. Each letter tilts on its own; screen readers get the plain title.
export function Lettering({ children, className = '' }: { children: string; className?: string }) {
    return <h1 className={`lettering ${className}`} aria-label={children}>
        {children.split(' ').map((word, i) => <span key={i} aria-hidden="true">
            {i > 0 && ' '}<span className="whitespace-nowrap">{[...word].map((letter, j) => <span key={j} className="letter">{letter}</span>)}</span>
        </span>)}
    </h1>;
}

export function Ring({ children }: { children: ReactNode }) {
    return <span className="circled">{children}
        <svg viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true"><path d="M58 4C28 0 3 10 3 27S30 48 56 47 98 38 97 23 70 2 38 5" /></svg>
    </span>;
}

// Counting the way you'd count on cardboard: four strokes, then one across.
export function Tally({ count }: { count: number }) {
    return <span className="flex flex-wrap gap-2" aria-hidden="true">
        {Array.from({ length: Math.ceil(count / 5) }, (_, group) => {
            const strokes = Math.min(5, count - group * 5);
            return <svg key={group} width="34" height="26" viewBox="0 0 34 26" fill="none" stroke="#ffe04a" strokeWidth="3" strokeLinecap="round">
                <path d={['M4 3l-1 20', 'M12 2v21', 'M20 3l-1 20', 'M27 2l1 21', 'M1 20L33 5'].slice(0, strokes).join('')} />
            </svg>;
        })}
    </span>;
}

export function Dedication() {
    return <p className="pool-wrap py-7 text-center font-semibold">In memory of Grandpa Charlie, who started our family pool.</p>;
}
