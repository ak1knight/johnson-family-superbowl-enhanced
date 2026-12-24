import { redirect } from 'next/navigation';

// Old links to the separate prop board land on the combined one.
export default function PropBetBoard() {
    redirect('/big_board');
}
