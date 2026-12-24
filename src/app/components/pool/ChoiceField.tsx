import { useId } from 'react';
import type { Question } from '../../../data/formdata';
import { Ring } from './Marker';

export default function ChoiceField({ question, value, onChange, error }: {
    question: Question; value: string | undefined; onChange: (answer: string) => void; error?: string;
}) {
    const id = useId();
    return <fieldset className="min-w-0" aria-describedby={`${id}-help ${id}-error`}>
        <legend className="card-title">{question.question}</legend>
        <div>
            {question.extrainfo && <p id={`${id}-help`} className="pool-muted pb-1">{question.extrainfo}</p>}
            {question.options?.map(option => <div key={option.name} className="[&:last-child>.choice]:border-0">
                {option.embed && <iframe className="mt-2 aspect-video w-full" src={option.embed} title={option.name} />}
                <label className="choice">
                    <input type="radio" name={id} value={option.name} checked={value === option.name} onChange={() => onChange(option.name)} />
                    <span className="min-w-0 flex-1"><Ring>{option.name}</Ring></span>
                    <span className="whitespace-nowrap font-medium">{option.score} pts</span>
                </label>
            </div>)}
            {error && <p id={`${id}-error`} className="pool-error mt-2">{error}</p>}
        </div>
    </fieldset>;
}
