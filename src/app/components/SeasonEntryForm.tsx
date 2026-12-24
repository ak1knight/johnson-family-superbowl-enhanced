'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { reaction } from 'mobx'
import EntryForm from "./entryform"
import EntryReceipt from "./EntryReceipt"
import LocalTime from "./pool/LocalTime"
import { Lettering, Tally } from "./pool/Marker"
import { getSeason } from "../../data/seasons";
import { FormContext, FormStore } from '@/data/form-context';
import { observer } from 'mobx-react';

const HomeContent = observer(({ year }: { year: number }) => {
    const formStore = React.useContext(FormContext);
    const [receipt, setReceipt] = useState<{ entryId: number; year: number; name: string } | null>(null);
    const season = getSeason(year)!;
    const { questions } = season;
    const draftKey = `johnson:draft:${season.questionSetVersion}`;
    const [restored, setRestored] = useState(false);

    // Unfinished picks stay on this device until they're submitted. Storage can be blocked; the form still works without it.
    useEffect(() => {
        try {
            const saved = localStorage.getItem(draftKey);
            if (saved) {
                formStore.restoreDraft(JSON.parse(saved));
                setRestored(formStore.hasDraft);
            }
        } catch { /* start blank */ }
        return reaction(() => formStore.hasDraft ? JSON.stringify(formStore.draft) : null, draft => {
            try {
                if (draft) localStorage.setItem(draftKey, draft);
                else localStorage.removeItem(draftKey);
            } catch { /* page-only */ }
        });
    }, [formStore, draftKey]);
    const forgetDraft = () => { try { localStorage.removeItem(draftKey); } catch { /* nothing was saved */ } };

    const sections: [id: string, done: boolean][] = [
        ['name', Boolean(formStore.name.trim())],
        ['scores', [...formStore.team1Scores, ...formStore.team2Scores, ...formStore.tiebreakers.slice(0, 3)].every(s => s != null)],
        ['yards', formStore.team1Yards != null && formStore.team2Yards != null],
        ...questions.map((_q, i): [string, boolean] => [`question_${i}`, Boolean(formStore.questionAnswers[i]?.trim())]),
    ];
    const done = sections.filter(([, isDone]) => isDone).length;
    const next = sections.find(([, isDone]) => !isDone)?.[0];
    const goToNext = () => {
        const section = document.getElementById(next ?? 'submit');
        const blank = [...section?.querySelectorAll('input') ?? []].find(input => input.type === 'radio' || !input.value);
        (blank ?? section?.querySelector('button'))?.focus({ preventScroll: true });
        section?.scrollIntoView({ block: next === 'scores' ? 'nearest' : 'start' });
        if (next === 'scores') blank?.scrollIntoView({ block: 'center' });
    };

    if (receipt) return <EntryReceipt {...receipt} />;

    return <main>
        <div className="pool-form pb-6 pt-4">
            <Lettering className="smaller">Make your picks</Lettering>
            <p className="mt-3 text-lg">{season.teams[0].name} vs. {season.teams[1].name}, Super Bowl {year}</p>
            {season.entryWindow && <p>Entries close <LocalTime iso={season.entryWindow.locksAt} />.</p>}
            <p className="mb-5">For each question, circle one answer.</p>
            {restored && <div className="board-panel mb-5 flex flex-wrap items-center justify-between gap-3">
                <p role="status" className="min-w-0 flex-1 basis-56">These are the unfinished picks saved on this device.</p>
                <button type="button" className="board-button" onClick={() => { forgetDraft(); window.location.reload(); }}>Start over</button>
            </div>}
            <EntryForm year={year} questions={questions} onSaved={saved => { forgetDraft(); setReceipt(saved); }} />
        </div>
        <div className="ink-bar bottom-0">
            <div className="pool-form flex items-center justify-between gap-3 py-2.5">
                <div className="flex flex-wrap items-center gap-x-3"><Tally count={done} /><p>{done} of {sections.length} done</p></div>
                <button type="button" className="board-button flex-none" onClick={goToNext}>{next ? 'Next question' : 'Go to submit'}</button>
            </div>
        </div>
    </main>;
});

const Home = ({ year }: { year: number }) => {
    const formStore = useMemo(() => new FormStore(year.toString()), [year]);

    return (
        <FormContext.Provider value={formStore}>
            <HomeContent year={year} />
        </FormContext.Provider>
    );
};

export default Home
