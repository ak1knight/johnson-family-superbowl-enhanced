import Image from 'next/image';
import { useId } from 'react';
import type { Question } from '../../../data/formdata';

export default function ChoiceField({ question, value, onChange, error }: {
    question: Question; value: string | undefined; onChange: (answer: string) => void; error?: string;
}) {
    const id = useId();
    return <fieldset aria-describedby={`${id}-help ${id}-error`}>
        <legend className="pool-h2">{question.question}</legend>
        {question.extrainfo && <p id={`${id}-help`} className="pool-muted mt-1 text-sm">{question.extrainfo}</p>}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {question.options?.map(option => <div key={option.name} className="min-w-0 space-y-2">
                {option.embed && <iframe className="aspect-video w-full rounded" src={option.embed} title={option.name} />}
                <label className="choice">
                    <input type="radio" name={id} value={option.name} checked={value === option.name} onChange={() => onChange(option.name)} />
                    {option.image && <Image src={option.image} alt="" width={36} height={36} className="h-9 w-9 flex-none object-contain" />}
                    <span className="min-w-0 flex-1 font-bold">{option.name}</span>
                    <span className="pool-muted whitespace-nowrap text-sm">{option.score} pts</span>
                </label>
            </div>)}
        </div>
        {error && <p id={`${id}-error`} className="pool-error mt-2 text-sm">{error}</p>}
    </fieldset>;
}
