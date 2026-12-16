import type { ReactNode } from 'react';

export default function CardboardBoard({ className = '', children }: { className?: string; children: ReactNode }) {
    return <div className={`kraft ${className}`}>{children}</div>;
}

export function PlayDoodle({ className = '' }: { className?: string }) {
    return <svg className={className} viewBox="0 0 196 95" aria-hidden="true" fill="none" stroke="#1c3976" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 79l14-14m-15 1l14 14m42-7l15-15m-17 1l19 14m-40-53l15-13m-16 0l16 14" />
        <ellipse cx="45" cy="66" rx="9" ry="8" /><ellipse cx="99" cy="57" rx="8" ry="10" />
        <path d="M47 51Q48 32 82 29T129 10" strokeDasharray="7 8" /><path d="M117 9l17-4-1 17" />
        <g transform="rotate(-34 151 58)" stroke="#30281d">
            <path d="M113 60Q143 21 187 57Q157 96 113 60Z" />
            <path d="M125 50Q132 55 127 70M172 48Q168 55 174 69M136 59H165M142 53V65M150 52V65M158 52V65" />
        </g>
    </svg>;
}

// Handwriting is for short Latin names; anything longer, or outside the font, stays in readable sans.
export function PlayerName({ name }: { name: string }) {
    return <span className={/^[\p{Script=Latin}\p{N}\p{P}\p{Zs}]{1,18}$/u.test(name) ? 'ink-name' : 'font-bold'}>{name}</span>;
}

export function Dedication() {
    return <p className="pool-dedication mt-8 px-4 pb-8 text-sm">In memory of Grandpa Charlie, who started our family pool.</p>;
}
