import { Pawn } from "./Board";
export const PawnPic = ({ corner, className }: { corner: number; className?: string }) => <svg viewBox="-.42 -.56 .84 1.05" className={className} aria-hidden="true"><Pawn corner={corner} /></svg>;
/** One pawn per seat, faded when the seat is free. */
export const Seats = ({ taken, of }: { taken: number; of: number }) => (
  <span className="seats" role="img" aria-label={`${taken} of ${of} seats taken`}>{Array.from({ length: of }, (_, i) => <PawnPic key={i} corner={i} className={i < taken ? "" : "free"} />)}</span>
);
