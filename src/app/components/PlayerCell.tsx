import { isDuplicateName, shortId, type BoardEntry } from '../../data/scoring';
import { Ring } from './pool/Marker';

// A player's row heading: their name in marker, circled if they won, numbered if someone shares it.
export function PlayerCell({ entry, all, note, ring, ringLabel = 'Winner' }: { entry: BoardEntry; all: BoardEntry[]; note?: string; ring: boolean; ringLabel?: string }) {
    const { name } = entry.prediction;
    return <th scope="row" className={name.split(' ').some(word => word.length > 8) ? 'long' : ''}>
        {ring ? <><Ring>{name}</Ring><span className="sr-only">, {ringLabel}</span></> : name}
        {isDuplicateName(entry, all) && <small>#{shortId(entry.id)}</small>}
        {note && <small>{note}</small>}
    </th>;
}
