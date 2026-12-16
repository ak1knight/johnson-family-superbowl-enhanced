'use client';

import React, { useState, useEffect, useRef } from 'react';
import ChoiceField from "./pool/ChoiceField";
import { Question, periodNames, teams, TeamName } from "../../data/formdata";
import { categoriesForSeason, getSeason, type Category } from "../../data/seasons";
import { periodKey, toStoredResults, type LiveWinningEntry } from "../../data/results-form";
import { HOST_TOKEN_HEADER } from "../../data/host-token-header";

const HOST_TOKEN_KEY = 'johnson:host-token';
// Storage can be blocked (private mode, strict settings); the token then lasts for the page only.
const readStoredToken = () => { try { return localStorage.getItem(HOST_TOKEN_KEY) ?? ''; } catch { return ''; } };
const storeToken = (value: string) => { try { if (value) localStorage.setItem(HOST_TOKEN_KEY, value); else localStorage.removeItem(HOST_TOKEN_KEY); } catch { /* page-only */ } };

// Helper function to parse score input with proper 0 handling
const parseScore = (value: string): number | undefined => {
    // Handle empty string explicitly
    if (value === '') {
        return undefined;
    }
    const parsed = parseInt(value, 10);
    // Explicitly check for 0 to ensure it's preserved
    if (parsed === 0) {
        return 0;
    }
    return isNaN(parsed) ? undefined : Math.max(0, Math.min(999, parsed));
};

type GamePhase = 'pre-game' | 'q1' | 'q2' | 'halftime' | 'q3' | 'q4' | 'post-game';


type LiveWinningEntryFormProps = {
    year: number;
    questions: Question[];
};

const LiveWinningEntryForm: React.FC<LiveWinningEntryFormProps> = ({ year, questions }) => {
    const [winningEntry, setWinningEntry] = useState<LiveWinningEntry>({});
    const [gamePhase, setGamePhase] = useState<GamePhase>('pre-game');
    const [autoSaveEnabled, setAutoSaveEnabled] = useState(true);
    const [lastSaved, setLastSaved] = useState<Date | null>(null);
    const [saving, setSaving] = useState(false);
    const [settled, setSettled] = useState<Record<string, boolean>>({});
    const [loadState, setLoadState] = useState<'loading' | 'loaded' | 'error'>('loading');
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [hostToken, setHostToken] = useState('');
    const [tokenDraft, setTokenDraft] = useState('');
    useEffect(() => setHostToken(readStoredToken()), []);
    // The last values known to match the server; autosave only fires once state diverges from them.
    const savedRef = useRef<{ entry: LiveWinningEntry; settled: Record<string, boolean> } | null>(null);

    // Load the stored results row. Saving is blocked until this succeeds, so a failed
    // or slow read can never cause the blank form to be written over real results.
    useEffect(() => {
        const controller = new AbortController();
        setLoadState('loading');
        (async () => {
            try {
                const response = await fetch(`/api/winningentry/${year}`, { cache: 'no-store', signal: controller.signal });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const row = await response.json();
                const entry = row?.entry ? fromStoredFormat(row.entry) : {};
                const markers = row?.settled ?? {};
                savedRef.current = { entry, settled: markers };
                setWinningEntry(entry);
                setSettled(markers);
                setLoadState('loaded');
            } catch (error) {
                if (controller.signal.aborted) return;
                console.error('Failed to load results:', error);
                setLoadState('error');
            }
        })();
        return () => controller.abort();
    }, [year, loadAttempt]);

    const isDirty = loadState === 'loaded' &&
        (winningEntry !== savedRef.current?.entry || settled !== savedRef.current?.settled);

    useEffect(() => {
        if (!autoSaveEnabled || !isDirty || !hostToken || saving) return;
        const saveTimer = setTimeout(() => saveWinningEntry(), 5000);
        return () => clearTimeout(saveTimer);
    }, [winningEntry, settled, autoSaveEnabled, isDirty, hostToken, saving]);

    const saveWinningEntry = async () => {
        if (loadState !== 'loaded' || !hostToken || saving) return;
        const snapshot = { entry: winningEntry, settled };
        setSaving(true);
        try {
            const response = await fetch(`/api/winningentry/update/${year}`, {
                method: "PATCH",
                body: JSON.stringify({ entry: toStoredResults(snapshot.entry, teams[year], questions), settled: snapshot.settled }),
                headers: { 'Content-Type': 'application/json', [HOST_TOKEN_HEADER]: hostToken },
            });
            if (response.status === 401) {
                // Drop a bad token so autosave stops retrying it every few seconds.
                storeToken('');
                setHostToken('');
            }
            if (!response.ok) {
                const body = await response.json().catch(() => ({}));
                throw new Error(body.error ?? `HTTP ${response.status}`);
            }
            savedRef.current = snapshot;
            setSaveError(null);
            setLastSaved(new Date());
        } catch (error) {
            console.error('Save failed:', error);
            setSaveError(error instanceof Error ? error.message : 'Save failed');
        } finally {
            setSaving(false);
        }
    };

    // Inverse of toStoredResults: stored results row `entry` -> live form state.
    const fromStoredFormat = (stored: Record<string, any>): LiveWinningEntry => {
        const live: LiveWinningEntry = { questionAnswers: {} };
        teams[year].forEach(team => {
            const data = stored[team.name] ?? {};
            if (data.yards !== undefined) live[team.name] = { yards: data.yards };
            periodNames.forEach(period => {
                const score = data[period]?.score;
                if (score !== undefined) {
                    const key = periodKey(period);
                    live[key] = { ...live[key], [team.name]: score };
                }
            });
        });
        periodNames.forEach(period => {
            const tiebreaker = stored[period]?.tiebreaker;
            if (tiebreaker !== undefined) {
                const key = periodKey(period);
                live[key] = { ...live[key], tiebreaker };
            }
        });
        questions.forEach((_q, i) => {
            const response = stored[i]?.response;
            if (typeof response !== 'string') return;
            if (i === 0) live.anthemTime = response;
            else live.questionAnswers![i] = response;
        });
        return live;
    };

    const updateScore = (quarter: keyof LiveWinningEntry, team: TeamName, value: string) => {
        const score = parseScore(value);
        setWinningEntry(prev => ({
            ...prev,
            [quarter]: {
                ...prev[quarter] as any,
                [team]: score
            }
        }));
    };

    const updateTiebreaker = (quarter: keyof LiveWinningEntry, value: string) => {
        const tiebreakerValue = parseScore(value);
        setWinningEntry(prev => ({
            ...prev,
            [quarter]: {
                ...prev[quarter] as any,
                tiebreaker: tiebreakerValue
            }
        }));
    };

    const updateYards = (team: TeamName, value: string) => {
        const yards = parseScore(value);
        setWinningEntry(prev => ({
            ...prev,
            [team]: { yards }
        }));
    };

    const updateQuestionAnswer = (index: number, answer: string) => {
        setWinningEntry(prev => ({
            ...prev,
            questionAnswers: {
                ...prev.questionAnswers,
                [index]: answer
            }
        }));
    };

    const getAvailableSections = () => {
        const sections = [];
        
        // Pre-game always available
        sections.push('pre-game');
        
        // Quarter sections based on game phase
        if (['q1', 'q2', 'halftime', 'q3', 'q4', 'post-game'].includes(gamePhase)) {
            sections.push('quarter1');
            sections.push('q1-questions');
        }
        if (['q2', 'halftime', 'q3', 'q4', 'post-game'].includes(gamePhase)) {
            sections.push('quarter2');
            sections.push('q2-questions');
        }
        if (['halftime', 'q3', 'q4', 'post-game'].includes(gamePhase)) {
            sections.push('halftime-questions');
        }
        if (['q3', 'q4', 'post-game'].includes(gamePhase)) {
            sections.push('quarter3');
            sections.push('q3-questions');
        }
        if (['q4', 'post-game'].includes(gamePhase)) {
            sections.push('quarter4');
            sections.push('q4-questions');
        }
        if (gamePhase === 'post-game') {
            sections.push('final-stats');
            sections.push('post-game-questions');
        }
        
        return sections;
    };

    const renderGamePhaseSelector = () => {
        const phases: { phase: GamePhase; label: string }[] = [
            { phase: 'pre-game', label: 'Pregame' },
            { phase: 'q1', label: 'Q1' },
            { phase: 'q2', label: 'Q2' },
            { phase: 'halftime', label: 'Half' },
            { phase: 'q3', label: 'Q3' },
            { phase: 'q4', label: 'Q4' },
            { phase: 'post-game', label: 'Final' },
        ];
        return <section className="space-y-2">
            <h2 className="font-bold" id="phase-label">Where’s the game?</h2>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-7" role="group" aria-labelledby="phase-label">
                {phases.map(({ phase, label }) => <button key={phase} type="button" className="board-button !px-1 text-sm" aria-pressed={gamePhase === phase} onClick={() => setGamePhase(phase)}>{label}</button>)}
            </div>
            <p className="pool-muted text-sm">Later sections appear as the game moves along.</p>
        </section>;
    };

    const renderPanel = (title: string, children: React.ReactNode) => <section className="board-panel space-y-6">
        <h2 className="pool-h2">{title}</h2>
        {children}
    </section>;

    const renderNumber = (label: string, value: number | undefined, onChange: (value: string) => void) => <label key={label} className="min-w-0">
        <span className="text-sm">{label}</span>
        <input type="number" min={0} inputMode="numeric" className="pool-input mt-1" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    </label>;

    const renderQuestion = (q: Question) => {
        const index = questions.indexOf(q);
        const answer = winningEntry.questionAnswers?.[index];
        if (q.options) return <ChoiceField key={index} question={q} value={answer} onChange={(value) => updateQuestionAnswer(index, value)} />;
        return <label key={index} className="block">
            <span className="font-bold">{q.question}</span>
            <input type="text" className="pool-input mt-1" placeholder={q.config?.placeholder} value={answer || ''} onChange={(e) => updateQuestionAnswer(index, e.target.value)} />
        </label>;
    };

    // Question 0 is the anthem, which has its own input.
    const renderPreGameSection = () => renderPanel('Before kickoff', <>
        <label className="block">
            <span className="font-bold">National anthem time (M:SS)</span>
            <input type="text" className="pool-input mt-1" placeholder="1:45" value={winningEntry.anthemTime || ''}
                onChange={(e) => setWinningEntry(prev => ({ ...prev, anthemTime: e.target.value }))} />
        </label>
        {questions.filter((q, i) => i > 0 && q.gamePhase === 'pre-game').map(renderQuestion)}
    </>);

    const renderQuestionsByPhase = (phase: 'q1' | 'q2' | 'q3' | 'q4' | 'halftime' | 'post-game') => {
        const phaseQuestions = questions.filter(q => q.gamePhase === phase);
        if (phaseQuestions.length === 0) return null;
        const phaseNames = { q1: 'First quarter props', q2: 'Second quarter props', q3: 'Third quarter props', q4: 'Fourth quarter props', halftime: 'Halftime props', 'post-game': 'After the game props' };
        return renderPanel(phaseNames[phase], phaseQuestions.map(renderQuestion));
    };

    const renderScoreFields = (quarter: 'quarter1' | 'quarter2' | 'quarter3' | 'final', tiebreaker?: string) => {
        const quarterData = winningEntry[quarter] as any;
        return <div className="grid grid-cols-2 gap-4">
            {teams[year].map(team => renderNumber(`${team.name} score`, quarterData?.[team.name], value => updateScore(quarter, team.name, value)))}
            {renderNumber(tiebreaker ? `Tiebreaker: ${tiebreaker}` : 'Tiebreaker', quarterData?.tiebreaker, value => updateTiebreaker(quarter, value))}
        </div>;
    };

    const renderQuarterSection = (quarter: 'quarter1' | 'quarter2' | 'quarter3' | 'final', displayName: string, tiebreaker?: string) =>
        renderPanel(displayName, renderScoreFields(quarter, tiebreaker));

    const renderFinalSection = () => renderPanel('Final score and yards', <>
        {renderScoreFields('final')}
        <div className="grid grid-cols-2 gap-4">
            {teams[year].map(team => renderNumber(`${team.name} total yards`, winningEntry[team.name]?.yards, value => updateYards(team.name, value)))}
        </div>
    </>);

    const renderHostToken = () => !hostToken && (
        <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
                e.preventDefault();
                const value = tokenDraft.trim();
                if (!value) return;
                storeToken(value);
                setHostToken(value);
                setTokenDraft('');
                setSaveError(null);
            }}
        >
            <label className="min-w-[12rem] flex-1">
                <span className="text-sm font-bold">Host token (required to save results)</span>
                <input type="password" autoComplete="current-password" className="pool-input mt-1" value={tokenDraft} onChange={(e) => setTokenDraft(e.target.value)} />
            </label>
            <button type="submit" className="board-button">Use token</button>
        </form>
    );

    // One bar, always on screen: what the board has, and what it doesn't have yet.
    const renderSaveBar = () => (
        <div className="sticky top-0 z-10 space-y-2 border-b border-[--pool-line] bg-[--pool-desk] py-3">
            <div className="flex items-center justify-between gap-3">
                {saveError
                    ? <p className="pool-error text-sm" role="alert">Save failed: {saveError}</p>
                    : <p className="text-sm font-bold" role="status">
                        {saving ? 'Saving…'
                            : isDirty ? `Unsaved changes.${!hostToken ? ' Add the host token to save.' : autoSaveEnabled ? ' Saving in a few seconds.' : ''}`
                            : lastSaved ? `Last saved: ${lastSaved.toLocaleTimeString()}` : 'No changes to save yet'}
                    </p>}
                <button type="button" className="board-button primary flex-none" onClick={() => saveWinningEntry()} disabled={saving || loadState !== 'loaded' || !hostToken}>Save Now</button>
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" className="h-5 w-5 accent-[--pool-action]" checked={autoSaveEnabled} onChange={(e) => setAutoSaveEnabled(e.target.checked)} />
                Save automatically, 5 seconds after a change
            </label>
        </div>
    );

    const season = getSeason(year);
    const categoryLabel = (category: Category) => {
        const [kind, rest] = category.split(':') as [string, string | undefined];
        if (kind === 'score') return `${rest} score`;
        if (kind === 'tiebreaker') return `${rest} tiebreaker (${season?.tiebreakers[rest as keyof typeof season.tiebreakers] ?? ''})`;
        if (kind === 'yards') return `${rest} yards`;
        if (kind === 'anthem') return 'Anthem length';
        return questions[Number(rest)]?.short ?? category;
    };

    const renderSettlement = () => season && renderPanel('Confirm results', <>
        <p className="pool-muted text-sm">A saved value stays Pending on the board until you check it here. Uncheck it to take a result back.</p>
        <div className="grid gap-x-4 sm:grid-cols-2">
            {categoriesForSeason(season).map(category => (
                <label key={category} className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5">
                    <input
                        type="checkbox"
                        className="h-5 w-5 flex-none accent-[--pool-confirmed]"
                        checked={settled[category] === true}
                        onChange={(e) => setSettled(prev => ({ ...prev, [category]: e.target.checked }))}
                    />
                    <span>{categoryLabel(category)}</span>
                </label>
            ))}
        </div>
    </>);

    if (loadState !== 'loaded') {
        return loadState === 'loading' ? <p className="board-panel" role="status">Loading results…</p> : <div className="board-panel space-y-3" role="alert">
            <p>Couldn’t load the current results. Editing is off so nothing gets overwritten.</p>
            <button type="button" className="board-button primary" onClick={() => setLoadAttempt(n => n + 1)}>Retry</button>
        </div>;
    }

    const sections = getAvailableSections();
    return (
        <div className="space-y-5">
            {renderSaveBar()}
            {renderHostToken()}
            {renderGamePhaseSelector()}
            {sections.includes('pre-game') && renderPreGameSection()}
            {sections.includes('quarter1') && renderQuarterSection('quarter1', 'Quarter 1', season?.tiebreakers['Quarter 1'])}
            {sections.includes('q1-questions') && renderQuestionsByPhase('q1')}
            {sections.includes('quarter2') && renderQuarterSection('quarter2', 'Quarter 2', season?.tiebreakers['Quarter 2'])}
            {sections.includes('q2-questions') && renderQuestionsByPhase('q2')}
            {sections.includes('halftime-questions') && renderQuestionsByPhase('halftime')}
            {sections.includes('quarter3') && renderQuarterSection('quarter3', 'Quarter 3', season?.tiebreakers['Quarter 3'])}
            {sections.includes('q3-questions') && renderQuestionsByPhase('q3')}
            {/* The final score is entered during Q4 and stays with the yards once the game ends. */}
            {sections.includes('quarter4') && !sections.includes('final-stats') && renderQuarterSection('final', 'Final score')}
            {sections.includes('q4-questions') && renderQuestionsByPhase('q4')}
            {sections.includes('final-stats') && renderFinalSection()}
            {sections.includes('post-game-questions') && renderQuestionsByPhase('post-game')}
            {renderSettlement()}
        </div>
    );
};

export default LiveWinningEntryForm;
