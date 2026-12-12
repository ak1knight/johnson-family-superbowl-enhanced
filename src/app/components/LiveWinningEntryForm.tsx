import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from "next/navigation";
import Card from "./card";
import { Question, periodNames, teams, TeamName } from "../../data/formdata";
import { categoriesForSeason, getSeason, type Category } from "../../data/seasons";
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

type QuarterScore = {
    [K in TeamName]?: number;
} & {
    tiebreaker?: number;
};

type TeamYards = {
    yards?: number;
};

type LiveWinningEntry = {
    // Actual results as they happen
    anthemTime?: string;
    coinToss?: string;
    firstScore?: string;
    
    // Quarter scores (only populated as quarters complete)
    quarter1?: QuarterScore;
    quarter2?: QuarterScore;
    quarter3?: QuarterScore;
    final?: QuarterScore;
    
    // Questions answered as they're determined
    questionAnswers?: { [index: number]: string };
} & {
    // Yards for any team (using index signature for flexibility)
    [K in TeamName]?: TeamYards;
};

type LiveWinningEntryFormProps = {
    year: number;
    questions: Question[];
};

const LiveWinningEntryForm: React.FC<LiveWinningEntryFormProps> = ({ year, questions }) => {
    const router = useRouter();
    const [winningEntry, setWinningEntry] = useState<LiveWinningEntry>({});
    const [gamePhase, setGamePhase] = useState<GamePhase>('pre-game');
    const [autoSaveEnabled, setAutoSaveEnabled] = useState(true);
    const [lastSaved, setLastSaved] = useState<Date | null>(null);
    const [saving, setSaving] = useState(false);
    const [existingEntries, setExistingEntries] = useState<any[]>([]);
    const [selectedBaseEntry, setSelectedBaseEntry] = useState<string>('');
    const [showEntrySelector, setShowEntrySelector] = useState(false);
    const [settled, setSettled] = useState<Record<string, boolean>>({});
    const [loadState, setLoadState] = useState<'loading' | 'loaded' | 'error'>('loading');
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [hostToken, setHostToken] = useState('');
    const [tokenDraft, setTokenDraft] = useState('');
    useEffect(() => setHostToken(readStoredToken()), []);
    // The last values known to match the server; autosave only fires once state diverges from them.
    const savedRef = useRef<{ entry: LiveWinningEntry; settled: Record<string, boolean> } | null>(null);

    // Load existing entries for selection
    useEffect(() => {
        async function fetchEntries() {
            try {
                const response = await fetch(`/api/entry/${year}`);
                if (response.ok) {
                    const entries = await response.json();
                    setExistingEntries(entries);
                }
            } catch (error) {
                console.error('Failed to fetch existing entries:', error);
            }
        }
        fetchEntries();
    }, [year]);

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
        if (!autoSaveEnabled || !isDirty || !hostToken) return;
        const saveTimer = setTimeout(() => saveWinningEntry(), 5000);
        return () => clearTimeout(saveTimer);
    }, [winningEntry, settled, autoSaveEnabled, isDirty, hostToken]);

    const saveWinningEntry = async () => {
        if (loadState !== 'loaded' || !hostToken) return;
        const snapshot = { entry: winningEntry, settled };
        setSaving(true);
        try {
            const response = await fetch(`/api/winningentry/update/${year}`, {
                method: "PATCH",
                body: JSON.stringify({ entry: convertToExpectedFormat(snapshot.entry), settled: snapshot.settled }),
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

    const periodKey = (period: string) => period === 'Quarter 1' ? 'quarter1'
        : period === 'Quarter 2' ? 'quarter2'
        : period === 'Quarter 3' ? 'quarter3'
        : 'final';

    // Inverse of convertToExpectedFormat: stored results row `entry` -> live form state.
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

    const convertToExpectedFormat = (liveEntry: LiveWinningEntry) => {
        const converted: any = {
            name: "Winning Entry"
        };

        // Convert team scores and tiebreakers to expected format
        teams[year].forEach((team, _index) => {
            // Unknown yards stay absent; writing 0 would look like a real result.
            converted[team.name] = liveEntry[team.name]?.yards === undefined ? {} : { yards: liveEntry[team.name]!.yards };

            // Add quarter scores to team structure
            periodNames.forEach(period => {
                const quarterKey = period === 'Quarter 1' ? 'quarter1'
                    : period === 'Quarter 2' ? 'quarter2'
                    : period === 'Quarter 3' ? 'quarter3'
                    : 'final';
                
                const quarterData = liveEntry[quarterKey];
                if (quarterData && quarterData[team.name] !== undefined) {
                    converted[team.name][period] = {
                        score: quarterData[team.name]
                    };
                }
            });
        });

        // Convert tiebreakers to expected format
        periodNames.forEach((period, _index) => {
            const quarterKey = period === 'Quarter 1' ? 'quarter1'
                : period === 'Quarter 2' ? 'quarter2'
                : period === 'Quarter 3' ? 'quarter3'
                : 'final';
            
            const quarterData = liveEntry[quarterKey];
            if (quarterData && quarterData.tiebreaker !== undefined) {
                converted[period] = {
                    tiebreaker: quarterData.tiebreaker
                };
            }
        });

        // Convert anthem time to expected format (indexed question format)
        if (liveEntry.anthemTime) {
            converted[0] = {
                question: "How long will it take to sing the National Anthem?",
                response: liveEntry.anthemTime
            };
        }

        // Convert other question answers to indexed format
        if (liveEntry.questionAnswers) {
            Object.entries(liveEntry.questionAnswers).forEach(([index, answer]) => {
                const questionIndex = parseInt(index);
                if (questionIndex === 0 && liveEntry.anthemTime) return; // anthemTime is the source of truth
                converted[questionIndex] = {
                    question: questions[questionIndex]?.question || `Question ${questionIndex}`,
                    response: answer
                };
            });
        }

        return converted;
    };

    const loadFromExistingEntry = (entryId: string) => {
        const selectedEntry = existingEntries.find(e => e.id.toString() === entryId);
        if (selectedEntry && selectedEntry.entry) {
            // Convert the existing entry to our live format but keep future predictions blank
            const existingData = selectedEntry.entry;
            const baseEntry: LiveWinningEntry = {
                anthemTime: existingData[0]?.response as string || '', // Copy their anthem prediction as starting point
                questionAnswers: {}
            };

            // Copy question answers from the existing entry
            questions.forEach((_q, index) => {
                if (existingData[index]?.response) {
                    baseEntry.questionAnswers = baseEntry.questionAnswers || {};
                    baseEntry.questionAnswers[index] = existingData[index].response as string;
                }
            });

            // Copy team scores as starting points (these will be overwritten with actual results)
            teams[year].forEach(team => {
                if (existingData[team.name]) {
                    baseEntry[team.name] = {
                        yards: existingData[team.name].yards || 0
                    };
                }
            });

            // Copy predicted scores to give a starting point
            periodNames.forEach((period) => {
                const quarterKey = period === 'Quarter 1' ? 'quarter1'
                    : period === 'Quarter 2' ? 'quarter2'
                    : period === 'Quarter 3' ? 'quarter3'
                    : 'final';
                
                if (existingData[teams[year][0].name]?.[period] || existingData[teams[year][1].name]?.[period]) {
                    baseEntry[quarterKey] = {
                        [teams[year][0].name]: existingData[teams[year][0].name]?.[period]?.score || 0,
                        [teams[year][1].name]: existingData[teams[year][1].name]?.[period]?.score || 0,
                        tiebreaker: existingData[period]?.tiebreaker || 0
                    };
                }
            });

            setWinningEntry(baseEntry);
            setSelectedBaseEntry(entryId);
            setShowEntrySelector(false);
        }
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
        const phases: { phase: GamePhase; label: string; icon: string }[] = [
            { phase: 'pre-game', label: 'Pre-Game', icon: '🏟️' },
            { phase: 'q1', label: 'Quarter 1', icon: '1️⃣' },
            { phase: 'q2', label: 'Quarter 2', icon: '2️⃣' },
            { phase: 'halftime', label: 'Halftime', icon: '🎤' },
            { phase: 'q3', label: 'Quarter 3', icon: '3️⃣' },
            { phase: 'q4', label: 'Quarter 4', icon: '4️⃣' },
            { phase: 'post-game', label: 'Post-Game', icon: '🏆' },
        ];

        return (
            <div className="sticky top-4 z-40 bg-base-100/95 backdrop-blur-sm rounded-2xl shadow-lg border border-base-300 p-4 max-h-[calc(100vh-2rem)] overflow-y-auto">
                {/* Header */}
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-semibold text-base-content">Game Phase</h3>
                    <div className="text-sm text-base-content/70">
                        Live Controls
                    </div>
                </div>

                {/* Current Phase Indicator */}
                <div className="mb-4 p-3 bg-primary/10 rounded-lg border border-primary/20">
                    <div className="flex items-center gap-3">
                        <span className="text-2xl">
                            {phases.find(p => p.phase === gamePhase)?.icon}
                        </span>
                        <div>
                            <div className="font-medium text-primary">
                                {phases.find(p => p.phase === gamePhase)?.label}
                            </div>
                            <div className="text-xs text-primary/70">
                                Currently Active
                            </div>
                        </div>
                    </div>
                </div>

                {/* Phase List */}
                <div className="space-y-2">
                    {phases.map((phaseData, index) => {
                        const isActive = gamePhase === phaseData.phase;
                        const isPast = phases.findIndex(p => p.phase === gamePhase) > index;
                        
                        return (
                            <button
                                key={phaseData.phase}
                                type="button"
                                className={`w-full flex items-center gap-3 p-3 rounded-lg transition-all duration-200 text-left ${
                                    isActive
                                        ? 'bg-primary text-primary-content shadow-md'
                                        : isPast
                                        ? 'bg-success/20 text-success hover:bg-success/30'
                                        : 'bg-base-200 text-base-content/70 hover:bg-base-300'
                                }`}
                                onClick={() => setGamePhase(phaseData.phase)}
                            >
                                {/* Phase Icon */}
                                <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-200 ${
                                    isActive
                                        ? 'bg-primary-content/20 text-primary-content'
                                        : isPast
                                        ? 'bg-success text-success-content'
                                        : 'bg-base-300 text-base-content/60'
                                }`}>
                                    {isPast && !isActive ? (
                                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                        </svg>
                                    ) : (
                                        <span className="text-sm">{phaseData.icon}</span>
                                    )}
                                </div>

                                {/* Phase Name */}
                                <span className="text-sm font-medium flex-1">
                                    {phaseData.label}
                                </span>

                                {/* Status Indicator */}
                                {isActive && (
                                    <div className="ml-auto">
                                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-primary-content/20 text-primary-content">
                                            Active
                                        </span>
                                    </div>
                                )}
                                {isPast && !isActive && (
                                    <div className="ml-auto">
                                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-success/20 text-success">
                                            Complete
                                        </span>
                                    </div>
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* Game Status */}
                <div className="mt-4 pt-4 border-t border-base-300">
                    <div className="flex items-center gap-2 p-3 bg-info/10 rounded-lg border border-info/20">
                        <svg className="w-5 h-5 text-info" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                        </svg>
                        <span className="text-sm font-medium text-info">
                            Sections unlock as you progress through game phases
                        </span>
                    </div>
                </div>
            </div>
        );
    };

    const renderPreGameSection = () => {
        const preGameQuestions = questions.filter(q => q.gamePhase === 'pre-game');
        
        return (
            <Card title="Pre-Game Events">
                <div className="space-y-4">
                    <div>
                        <label className="label">
                            <span className="label-text font-medium">National Anthem Time (M:SS)</span>
                        </label>
                        <input
                            type="text"
                            className="input input-bordered w-full h-12 text-lg"
                            placeholder="1:45"
                            value={winningEntry.anthemTime || ''}
                            onChange={(e) => setWinningEntry(prev => ({ ...prev, anthemTime: e.target.value }))}
                        />
                    </div>
                    
                    {/* Render pre-game questions */}
                    {preGameQuestions.map((q) => {
                        const actualIndex = questions.indexOf(q);
                        return (
                            <div key={actualIndex}>
                                <label className="label">
                                    <span className="label-text font-medium">{q.question}</span>
                                </label>
                                {q.extrainfo && (
                                    <div className="text-sm text-gray-600 mb-2">{q.extrainfo}</div>
                                )}
                                {q.options ? (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {q.options.map(option => (
                                            <button
                                                key={option.name}
                                                type="button"
                                                className={`btn h-auto p-3 ${
                                                    winningEntry.questionAnswers?.[actualIndex] === option.name
                                                        ? 'btn-primary'
                                                        : 'btn-outline'
                                                } text-left`}
                                                onClick={() => updateQuestionAnswer(actualIndex, option.name)}
                                            >
                                                <div className="flex flex-col">
                                                    <span className="font-medium">{option.name}</span>
                                                    <span className="text-sm opacity-70">{option.score} pts</span>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                ) : (
                                    <input
                                        type="text"
                                        className="input input-bordered w-full h-12 text-lg"
                                        placeholder={q.config?.placeholder || "Enter answer..."}
                                        value={winningEntry.questionAnswers?.[actualIndex] || ''}
                                        onChange={(e) => updateQuestionAnswer(actualIndex, e.target.value)}
                                    />
                                )}
                            </div>
                        );
                    })}
                </div>
            </Card>
        );
    };

    const renderQuestionsByPhase = (phase: 'q1' | 'q2' | 'q3' | 'q4' | 'halftime' | 'post-game') => {
        const phaseQuestions = questions.filter(q => q.gamePhase === phase);
        if (phaseQuestions.length === 0) return null;

        const phaseNames = {
            'q1': 'First Quarter',
            'q2': 'Second Quarter',
            'q3': 'Third Quarter',
            'q4': 'Fourth Quarter',
            'halftime': 'Halftime',
            'post-game': 'Post-Game'
        };

        return (
            <Card title={`${phaseNames[phase]} Questions`}>
                <div className="space-y-4">
                    {phaseQuestions.map((q) => {
                        const actualIndex = questions.indexOf(q);
                        return (
                            <div key={actualIndex}>
                                <label className="label">
                                    <span className="label-text font-medium">{q.question}</span>
                                </label>
                                {q.extrainfo && (
                                    <div className="text-sm text-gray-600 mb-2">{q.extrainfo}</div>
                                )}
                                {q.options ? (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {q.options.map(option => (
                                            <button
                                                key={option.name}
                                                type="button"
                                                className={`btn h-auto p-3 ${
                                                    winningEntry.questionAnswers?.[actualIndex] === option.name
                                                        ? 'btn-primary'
                                                        : 'btn-outline'
                                                } text-left`}
                                                onClick={() => updateQuestionAnswer(actualIndex, option.name)}
                                            >
                                                <div className="flex flex-col">
                                                    <span className="font-medium">{option.name}</span>
                                                    <span className="text-sm opacity-70">{option.score} pts</span>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                ) : (
                                    <input
                                        type="text"
                                        className="input input-bordered w-full h-12 text-lg"
                                        placeholder={q.config?.placeholder || "Enter answer..."}
                                        value={winningEntry.questionAnswers?.[actualIndex] || ''}
                                        onChange={(e) => updateQuestionAnswer(actualIndex, e.target.value)}
                                    />
                                )}
                            </div>
                        );
                    })}
                </div>
            </Card>
        );
    };

    const renderQuarterSection = (quarter: 'quarter1' | 'quarter2' | 'quarter3' | 'final', displayName: string) => {
        const quarterData = winningEntry[quarter] as any;
        
        return (
            <Card title={`${displayName} Results`}>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                    {teams[year].map((team, _index) => (
                        <div key={team.name}>
                            <label className="label">
                                <span className="label-text font-medium">{team.name} Score</span>
                            </label>
                            <input
                                type="number"
                                className="input input-bordered w-full h-12 text-lg"
                                placeholder="0"
                                value={quarterData?.[team.name] ?? ''}
                                onChange={(e) => updateScore(quarter, team.name, e.target.value)}
                            />
                        </div>
                    ))}
                    <div>
                        <label className="label">
                            <span className="label-text font-medium">Tiebreaker</span>
                        </label>
                        <input
                            type="number"
                            className="input input-bordered w-full h-12 text-lg"
                            placeholder="0"
                            value={quarterData?.tiebreaker ?? ''}
                            onChange={(e) => updateTiebreaker(quarter, e.target.value)}
                        />
                    </div>
                </div>
            </Card>
        );
    };

    const renderFinalSection = () => (
        <Card title="Final Results & Stats">
            <div className="space-y-6">
                {/* Final scores */}
                <div>
                    <h3 className="text-lg font-semibold mb-3">Final Scores</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                        {teams[year].map((team, _index) => (
                            <div key={team.name}>
                                <label className="label">
                                    <span className="label-text font-medium">{team.name} Final Score</span>
                                </label>
                                <input
                                    type="number"
                                    className="input input-bordered w-full h-12 text-lg"
                                    placeholder="0"
                                    value={winningEntry.final?.[team.name as keyof typeof winningEntry.final] ?? ''}
                                    onChange={(e) => updateScore('final', team.name, e.target.value)}
                                />
                            </div>
                        ))}
                        <div>
                            <label className="label">
                                <span className="label-text font-medium">Final Tiebreaker</span>
                            </label>
                            <input
                                type="number"
                                className="input input-bordered w-full h-12 text-lg"
                                placeholder="0"
                                value={winningEntry.final?.tiebreaker ?? ''}
                                onChange={(e) => updateTiebreaker('final', e.target.value)}
                            />
                        </div>
                    </div>
                </div>

                {/* Yards */}
                <div>
                    <h3 className="text-lg font-semibold mb-3">Total Yards</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                        {teams[year].map((team, _index) => (
                            <div key={team.name}>
                                <label className="label">
                                    <span className="label-text font-medium">{team.name} Total Yards</span>
                                </label>
                                <input
                                    type="number"
                                    className="input input-bordered w-full h-12 text-lg"
                                    placeholder="0"
                                    value={winningEntry[team.name]?.yards ?? ''}
                                    onChange={(e) => updateYards(team.name, e.target.value)}
                                />
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </Card>
    );

    const renderHostToken = () => !hostToken && (
        <form
            className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end mt-4"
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
            <label className="form-control flex-grow">
                <span className="label-text text-sm font-medium mb-1">Host token (required to save results)</span>
                <input
                    type="password"
                    autoComplete="current-password"
                    className="input input-bordered input-sm"
                    value={tokenDraft}
                    onChange={(e) => setTokenDraft(e.target.value)}
                />
            </label>
            <button type="submit" className="btn btn-sm btn-primary">Use token</button>
        </form>
    );

    const renderAutoSaveStatus = () => (
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
            <div className="flex items-center gap-3">
                <label className="label cursor-pointer gap-2 p-0">
                    <input
                        type="checkbox"
                        className="checkbox checkbox-sm"
                        checked={autoSaveEnabled}
                        onChange={(e) => setAutoSaveEnabled(e.target.checked)}
                    />
                    <span className="label-text text-sm font-medium">Auto-save every 5 seconds</span>
                </label>
                
                {saving ? (
                    <div className="flex items-center gap-2 text-warning">
                        <span className="loading loading-spinner loading-xs"></span>
                        <span className="text-sm font-medium">Saving...</span>
                    </div>
                ) : saveError ? (
                    <div className="text-sm text-error" role="alert">Save failed: {saveError}</div>
                ) : lastSaved ? (
                    <div className="flex items-center gap-2 text-success">
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                        <span className="text-sm">Last saved: {lastSaved.toLocaleTimeString()}</span>
                    </div>
                ) : (
                    <div className="text-sm text-base-content/60">No changes to save yet</div>
                )}
            </div>
            
            <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => saveWinningEntry()}
                disabled={saving || loadState !== 'loaded' || !hostToken}
            >
                {saving ? 'Saving...' : 'Save Now'}
            </button>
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

    const renderSettlement = () => season && (
        <Card title="Mark Results Final">
            <p className="text-sm text-base-content/70 mb-3">
                The Big Board shows a category as Pending until it is checked here.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {categoriesForSeason(season).map(category => (
                    <label key={category} className="label cursor-pointer justify-start gap-3">
                        <input
                            type="checkbox"
                            className="checkbox checkbox-sm"
                            checked={settled[category] === true}
                            onChange={(e) => setSettled(prev => ({ ...prev, [category]: e.target.checked }))}
                        />
                        <span className="label-text">{categoryLabel(category)}</span>
                    </label>
                ))}
            </div>
        </Card>
    );

    const renderEntrySelector = () => (
        <Card title="Quick Start Options">
            <div className="space-y-4">
                <div>
                    <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setShowEntrySelector(!showEntrySelector)}
                    >
                        {showEntrySelector ? 'Hide' : 'Show'} Existing Entries
                    </button>
                </div>
                
                {showEntrySelector && (
                    <div>
                        <label className="label">
                            <span className="label-text">Start from existing entry structure</span>
                        </label>
                        <select
                            className="select select-bordered w-full"
                            value={selectedBaseEntry}
                            onChange={(e) => loadFromExistingEntry(e.target.value)}
                        >
                            <option value="">Select an entry...</option>
                            {existingEntries.map(entry => (
                                <option key={entry.id} value={entry.id}>
                                    {entry.entry?.name || `Entry ${entry.id}`}
                                </option>
                            ))}
                        </select>
                        <div className="text-sm text-gray-500 mt-2">
                            This will load the entry structure but keep all predictions blank for you to enter actual results.
                        </div>
                    </div>
                )}
            </div>
        </Card>
    );

    if (loadState !== 'loaded') {
        return (
            <div className="max-w-7xl mx-auto bg-base-100 rounded-lg shadow-sm border border-base-300 p-6 text-center">
                {loadState === 'loading' ? (
                    <span className="loading loading-spinner loading-md" aria-label="Loading results"></span>
                ) : (
                    <div role="alert" className="space-y-3">
                        <p>Couldn&apos;t load the current results. Editing is disabled so nothing gets overwritten.</p>
                        <button type="button" className="btn btn-primary" onClick={() => setLoadAttempt(n => n + 1)}>Retry</button>
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto">
            {/* Top controls section */}
            <div className="bg-base-100 rounded-lg shadow-sm border border-base-300 p-4 mb-6">
                <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center justify-between">
                    <div className="flex-grow">
                        <h2 className="text-xl font-semibold mb-1">Game Administration</h2>
                        <p className="text-sm text-base-content/70">
                            Monitor save status and manage entry templates
                        </p>
                    </div>
                    {renderAutoSaveStatus()}
                </div>
                {renderHostToken()}
                <div className="mt-4">
                    {renderEntrySelector()}
                </div>
            </div>

            {/* Main layout with sidebar */}
            <div className="flex flex-col lg:flex-row gap-6">
                {/* Sidebar - Game Phase Selector */}
                <div className="lg:w-80 flex-shrink-0">
                    {renderGamePhaseSelector()}
                </div>

                {/* Main Content Area */}
                <div className="flex-1 min-w-0">
                    {/* Main form sections */}
                    <div className="space-y-6">
                        {getAvailableSections().includes('pre-game') && renderPreGameSection()}
                        {getAvailableSections().includes('quarter1') && renderQuarterSection('quarter1', 'Quarter 1')}
                        {getAvailableSections().includes('q1-questions') && renderQuestionsByPhase('q1')}
                        {getAvailableSections().includes('quarter2') && renderQuarterSection('quarter2', 'Quarter 2')}
                        {getAvailableSections().includes('q2-questions') && renderQuestionsByPhase('q2')}
                        {getAvailableSections().includes('halftime-questions') && renderQuestionsByPhase('halftime')}
                        {getAvailableSections().includes('quarter3') && renderQuarterSection('quarter3', 'Quarter 3')}
                        {getAvailableSections().includes('q3-questions') && renderQuestionsByPhase('q3')}
                        {getAvailableSections().includes('quarter4') && renderQuarterSection('final', 'Quarter 4')}
                        {getAvailableSections().includes('q4-questions') && renderQuestionsByPhase('q4')}
                        {getAvailableSections().includes('final-stats') && renderFinalSection()}
                        {getAvailableSections().includes('post-game-questions') && renderQuestionsByPhase('post-game')}
                        {renderSettlement()}
                    </div>

                    {/* Action buttons - sticky bottom bar */}
                    <div className="mt-8 bg-base-100 border-t border-base-300 p-4 rounded-t-lg shadow-lg">
                        <div className="flex flex-col sm:flex-row gap-3 justify-center items-center">
                            <button
                                type="button"
                                className="btn btn-outline btn-lg w-full sm:w-auto"
                                onClick={() => router.push("/big_board")}
                            >
                                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                </svg>
                                View Live Results
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary btn-lg w-full sm:w-auto"
                                onClick={() => saveWinningEntry()}
                                disabled={saving || loadState !== 'loaded' || !hostToken}
                            >
                                {saving ? (
                                    <>
                                        <span className="loading loading-spinner loading-sm mr-2"></span>
                                        Saving...
                                    </>
                                ) : (
                                    <>
                                        <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                        </svg>
                                        Save Changes
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default LiveWinningEntryForm;