import React, { FormEvent, useContext, useEffect, useRef, useState } from 'react';
import EntryReceipt from './EntryReceipt';
import { getSeason } from '../../data/seasons';
import { validateEntry } from '../../data/entry-validation';
import Scores from './scores';
import Yards from './yards';
import { Question } from "../../data/formdata";
import { FormContext, ValidationErrors } from '@/data/form-context';
import ChoiceField from './pool/ChoiceField';
import { observer } from 'mobx-react';
import { usePerformanceMonitor } from '../../utils/performance';


// Client and server name their errors differently; both need to land on a section that exists.
const sectionFor = (key: string) => key === 'name' || key.startsWith('question_') ? key : /yards$/i.test(key) ? 'yards' : 'scores';

type EntryFormProps = {
    year: number,
    questions: Question[],
    isAdmin?: boolean,
    endpoint?: string,
    sectionRefs?: React.RefObject<HTMLDivElement | null>[],
    onSaved?: (receipt: { entryId: number; year: number; name: string }) => void
}

const EntryForm = observer(({year, questions, onSaved, isAdmin = false, endpoint = "/api/entry/new"}:EntryFormProps) => {
    const [receipt, setReceipt] = useState<{ entryId: number; year: number; name: string } | null>(null);
    const formStore = useContext(FormContext);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [validationErrors, setValidationErrors] = useState<ValidationErrors>({});

    // Performance monitoring
    usePerformanceMonitor('EntryForm', process.env.NODE_ENV === 'development');

    // Use centralized validation from FormStore (immediate for form submission)
    const validateForm = () => {
        const season = getSeason(year);
        const errors = { ...formStore.getValidationErrors(questions), ...(season ? validateEntry(formStore.entry, season).errors : { year: 'Unsupported season.' }) };
        setValidationErrors(errors);
        return Object.keys(errors).length === 0;
    };

    // After an edit, drop that section's errors that no longer apply. Answers still missing keep theirs.
    const recheck = (section: string) => setValidationErrors(previous => {
        const current = formStore.getValidationErrors(questions);
        return Object.fromEntries(Object.entries(previous).filter(([key]) => sectionFor(key) !== section || current[key]));
    });

    // Each failed submit moves to the error list, which would otherwise open below the screen on a phone.
    const errorList = useRef<HTMLDivElement>(null);
    const [failedAttempts, setFailedAttempts] = useState(0);
    useEffect(() => {
        if (!failedAttempts) return;
        errorList.current?.focus({ preventScroll: true });
        errorList.current?.scrollIntoView({ block: 'start' });
    }, [failedAttempts]);

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (isSubmitting) return;
        setSubmitError(null);
        
        if (!isAdmin && !validateForm()) {
            setFailedAttempts(n => n + 1);
            return;
        }

        const submittedEntry = formStore.entry;
        setIsSubmitting(true);

        try {
            const response = await fetch(endpoint, {
                method: "POST",
                body: JSON.stringify({ year, entry: submittedEntry }),
                headers: {
                    'Content-Type': 'application/json',
                }
            });

            if (!response.ok) {
                const errorData = await response.json();
                if (errorData.errors) {
                    setValidationErrors(errorData.errors);
                    setFailedAttempts(n => n + 1);
                }
                throw new Error(errorData.error || 'Failed to submit entry');
            }

            const saved = await response.json();
            if (!isAdmin && (!Number.isSafeInteger(saved.entryId) || saved.entryId <= 0 || saved.year !== year)) {
                throw new Error('The server did not confirm your receipt. Check the board before retrying.');
            }
            if (isAdmin) setSubmitError('Results saved.');
            else {
                const receipt = { entryId: saved.entryId, year: saved.year, name: submittedEntry.name.trim() };
                setReceipt(receipt);
                onSaved?.(receipt);
            }
        } catch (error) {
            setSubmitError(error instanceof TypeError ? 'Unable to confirm your save. Your answers are still here. Check the board before retrying.' : error instanceof Error ? error.message : 'An unexpected error occurred');
        } finally {
            setIsSubmitting(false);
        }
    };

    if (receipt) return <EntryReceipt {...receipt} />;

    const fieldErrors = (...keys: string[]) => keys.filter(key => validationErrors[key]).map(key => <p key={key} className="pool-error mt-3 text-sm">{validationErrors[key]}</p>);

    const hasErrors = (section: string) => Object.keys(validationErrors).some(key => sectionFor(key) === section);

    // "Go" on a phone keyboard would otherwise submit a half-finished sheet, and picks can't be changed afterwards.
    const ignoreEnter = (event: React.KeyboardEvent) => { if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault(); };

    return <form className="space-y-5" noValidate onKeyDown={ignoreEnter} onSubmit={handleSubmit}>
        <section id="name" className="board-panel scroll-mt-24">
            <label className="pool-h2" htmlFor="entry-name">Your name</label>
            <input
                id="entry-name" type="text" name="name" autoComplete="name" className="pool-input mt-2"
                aria-invalid={!!validationErrors.name}
                value={formStore.name}
                onChange={(e) => {
                    formStore.name = e.target.value;
                    recheck('name');
                }}
            />
            {fieldErrors('name')}
        </section>

        <section id="scores" className="board-panel scroll-mt-24">
            <h2 className="pool-h2">Score at the end of each period</h2>
            <p className="pool-muted mb-4 mt-1 text-sm">Closest to both scores wins. The tiebreaker settles ties.</p>
            <Scores showMissing={hasErrors('scores')} onEdit={() => recheck('scores')} />
            {fieldErrors('team1Scores', 'team2Scores', 'tiebreakers')}
        </section>

        <section id="yards" className="board-panel scroll-mt-24">
            <h2 className="pool-h2 mb-3">Total yards for the game</h2>
            <Yards showMissing={hasErrors('yards')} onEdit={() => recheck('yards')} />
            {fieldErrors('team1Yards', 'team2Yards')}
        </section>

        {questions.map((q, i) => {
            const key = `question_${i}`;
            const answer = (value: string) => {
                formStore.setQuestionAnswer(i, value);
                recheck(key);
            };
            return <section key={i} id={key} className="board-panel scroll-mt-24">
                {q.options ? <ChoiceField question={q} value={formStore.questionAnswers[i]} onChange={answer} error={validationErrors[key]} /> : <>
                    <label className="pool-h2" htmlFor={`${key}-input`}>{q.question}</label>
                    {q.extrainfo && <p className="pool-muted mt-1 text-sm">{q.extrainfo}</p>}
                    <input id={`${key}-input`} type="text" className="pool-input mt-3" aria-invalid={!!validationErrors[key]}
                        value={formStore.questionAnswers[i] ?? ''} placeholder={q.config?.placeholder} onChange={(e) => answer(e.target.value)} />
                    {fieldErrors(key)}
                </>}
            </section>;
        })}

        <section className="board-panel space-y-4">
            {submitError && <p className="pool-error" role="alert">{submitError}</p>}
            {Object.keys(validationErrors).length > 0 && <div ref={errorList} tabIndex={-1} role="group" aria-labelledby="error-list-title" className="scroll-mt-24">
                <p id="error-list-title" className="font-bold">Fix these and submit again. Your other answers are safe.</p>
                <ul className="mt-2 list-disc pl-5">{Object.entries(validationErrors).map(([key, message]) => <li key={key}><a className="pool-error inline-block py-1.5 underline" href={`#${sectionFor(key)}`}>{message}</a></li>)}</ul>
            </div>}
            <button type="submit" className="board-button primary w-full text-lg" disabled={isSubmitting}>{isSubmitting ? 'Submitting your picks…' : 'Submit picks'}</button>
            <p className="pool-muted text-sm">You can’t change picks after you submit. Everyone in the family can see them on the board.</p>
        </section>
    </form>
})

export default EntryForm
