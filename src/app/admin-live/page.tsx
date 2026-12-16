import LiveWinningEntryForm from "../components/LiveWinningEntryForm"
import { questions, getLatestAvailableYear } from "../../data/formdata";

export default function AdminLivePage() {
    const currentYear = getLatestAvailableYear();

    return <main className="pool-desk pool-form py-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h1 className="pool-h1">Host desk, {currentYear}</h1>
            <a href="/big_board" className="board-button" target="_blank" rel="noopener noreferrer">View the board</a>
        </div>
        <LiveWinningEntryForm questions={questions[currentYear]} year={parseInt(currentYear, 10)} />
    </main>;
}
