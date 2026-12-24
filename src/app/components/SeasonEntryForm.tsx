'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { reaction } from 'mobx'
import EntryForm from "./entryform"
import EntryReceipt from "./EntryReceipt"
import LocalTime from "./pool/LocalTime"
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

    const sections = [
        Boolean(formStore.name.trim()),
        [...formStore.team1Scores, ...formStore.team2Scores, ...formStore.tiebreakers.slice(0, 3)].every(s => s != null),
        formStore.team1Yards != null && formStore.team2Yards != null,
        ...questions.map((_q, i) => Boolean(formStore.questionAnswers[i]?.trim())),
    ];
    const done = sections.filter(Boolean).length;

    if (receipt) return <main className="pool-ground px-[3%] py-10"><EntryReceipt {...receipt} /></main>;

    return <main className="pool-desk pool-form py-8">
        <h1 className="pool-h1">Make your picks</h1>
        <p className="mt-2 text-lg">{season.teams[0].name} vs. {season.teams[1].name}, Super Bowl {year}</p>
        {season.entryWindow && <p className="pool-muted">Entries close <LocalTime iso={season.entryWindow.locksAt} />.</p>}
        <div className="sticky top-0 z-10 my-4 bg-[--pool-desk] py-3">
            <label className="mb-1.5 block text-sm font-bold" htmlFor="pick-progress">{done} of {sections.length} sections done</label>
            <progress id="pick-progress" className="pool-progress" value={done} max={sections.length} />
        </div>
        {restored && <div className="board-panel mb-5 flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="min-w-0 flex-1 basis-56">These are the unfinished picks saved on this device.</p>
            <button type="button" className="board-button" onClick={() => { forgetDraft(); window.location.reload(); }}>Start over</button>
        </div>}
        <EntryForm year={year} questions={questions} onSaved={saved => { forgetDraft(); setReceipt(saved); }} />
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
