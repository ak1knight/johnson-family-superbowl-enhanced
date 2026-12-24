import LiveWinningEntryForm from "../components/LiveWinningEntryForm"
import { Lettering } from "../components/pool/Marker"
import { questions, getLatestAvailableYear } from "../../data/formdata";

export default function AdminLivePage() {
    const currentYear = getLatestAvailableYear();

    return <main className="pool-form pb-10 pt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <Lettering className="smaller">{`Host desk, ${currentYear}`}</Lettering>
            <a href="/big_board" className="board-button" target="_blank" rel="noopener noreferrer">View the board</a>
        </div>
        <LiveWinningEntryForm questions={questions[currentYear]} year={parseInt(currentYear, 10)} />
    </main>;
}
