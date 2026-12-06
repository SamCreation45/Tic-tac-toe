// Greek mythology chess set (hand-drawn SVG, 100x100).
// King = Zeus, Queen = Athena, Rook = Doric temple, Bishop = Apollo's lyre, Knight = Pegasus, Pawn = Spartan hoplite.
const BASE = '<path class="f" d="M22 93H78V85H22Z"/><path class="f" d="M28 85H72L67 78H33Z"/>';
const ART = {
  p: BASE +
    '<path class="f" d="M34 79C34 66 40 58 44 54H56C60 58 66 66 66 79Z"/>' +
    '<path class="f" d="M34 48C34 32 41 25 50 25C59 25 66 32 66 48V56H34Z"/>' +
    '<path class="a" d="M38 30C38 14 60 12 64 26C58 21 50 22 44 31Z"/>' +
    '<path class="d" d="M42 40H58V44H53V55H47V44H42Z"/>',
  r: BASE +
    '<path class="f" d="M36 78V42H64V78Z"/>' +
    '<path class="l" d="M43 46V76M50 46V76M57 46V76"/>' +
    '<path class="f" d="M32 42H68L63 34H37Z"/>' +
    '<path class="f" d="M27 34H73V24H27Z"/>' +
    '<path class="a" d="M27 24L50 8L73 24Z"/>',
  b: BASE +
    '<path class="f" d="M37 79H63L59 68H41Z"/>' +
    '<path class="l" style="stroke-width:5" d="M35 28C28 50 34 65 50 69C66 65 72 50 65 28"/>' +
    '<path class="l" d="M32 28H68"/>' +
    '<path class="l" style="stroke-width:1.6" d="M42 30V64M50 30V67M58 30V64"/>' +
    '<circle class="a" cx="50" cy="16" r="8"/>' +
    '<path class="l" style="stroke-width:2" d="M50 3V5M39 8L41 10M61 8L59 10M34 17H36M64 17H66"/>',
  n: BASE +
    '<path class="a" d="M58 54C66 34 82 34 92 14C94 36 84 54 68 64Z"/>' +
    '<path class="l" style="stroke-width:1.6" d="M70 50C78 42 84 34 88 24M66 56C74 50 80 44 85 34"/>' +
    '<path class="f" d="M30 85C30 62 38 50 48 41L43 25L53 29C58 24 64 24 68 30C76 34 77 48 71 60C69 70 70 78 73 85Z"/>' +
    '<path class="l" d="M62 31C68 40 68 52 63 62"/>' +
    '<circle class="d" cx="55" cy="36" r="2.6"/>' +
    '<path class="d" d="M41 31L44 28L46 31Z"/>',
  q: BASE +
    '<path class="a" d="M74 6L78 20H70Z"/><path class="l" d="M74 19V86"/>' +
    '<path class="f" d="M31 79C31 64 38 56 43 52H57C62 56 69 64 69 79Z"/>' +
    '<circle class="a" cx="50" cy="69" r="7"/>' +
    '<path class="f" d="M35 47C35 30 42 23 50 23C58 23 65 30 65 47V54H35Z"/>' +
    '<path class="d" d="M42 38H58V42H53V53H47V42H42Z"/>' +
    '<path class="a" d="M36 27C30 8 54 0 66 12C58 10 52 14 47 23Z"/>',
  k: BASE +
    '<path class="f" d="M30 79C30 64 37 56 42 52H58C63 56 70 64 70 79Z"/>' +
    '<path class="a" d="M55 55L44 69H51L47 79L59 65H52Z"/>' +
    '<circle class="f" cx="50" cy="38" r="12"/>' +
    '<path class="f" d="M38 40C38 55 44 58 50 58C56 58 62 55 62 40C58 48 42 48 38 40Z"/>' +
    '<path class="a" d="M38 29L36 13L44 21L50 8L56 21L64 13L62 29Z"/>' +
    '<circle class="d" cx="45" cy="37" r="1.8"/><circle class="d" cx="55" cy="37" r="1.8"/>'
};
export const NAMES = { k: "Zeus", q: "Athena", r: "temple", b: "Apollo", n: "Pegasus", p: "hoplite" };
// code: FEN letter, e.g. "K" (white king) or "n" (black knight)
export function pieceSvg(letter) {
  const white = letter === letter.toUpperCase();
  return '<svg class="pc ' + (white ? "pw" : "pb") + '" viewBox="0 0 100 100" aria-hidden="true">' + ART[letter.toLowerCase()] + "</svg>";
}
