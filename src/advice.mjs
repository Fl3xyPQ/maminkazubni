// Quick-help texts. General first aid only; the dentist must approve them before launch.
// After approval, tick "Rady při bolesti" in the staff form to remove the "ukázka" mark.

const GUM = '<path class="t-gum" d="M0 64Q10 53 20 60Q48 72 76 60Q86 53 96 64V96H0Z"/>';
const CROWN = 'M20 66C12 44 14 22 28 19C37 17 40 25 48 25C56 25 59 17 68 19C82 22 84 44 76 66Q48 78 20 66Z';
const tooth = (extra = '', { crown = `<path class="t-tooth" d="${CROWN}"/>`, gum = GUM } = {}) =>
  `<svg class="tooth" viewBox="0 0 96 96" aria-hidden="true" focusable="false">${crown}${gum}${extra}</svg>`;

export const redFlags =
  'Otok se šíří ke krku nebo k oku, špatně se vám dýchá či polyká, nebo krvácení nejde zastavit.';

export const advice = [
  {
    id: 'bolest', title: 'Bolí mě zub',
    icon: tooth('<path class="t-red" d="M52 34L40 48H50L43 60" fill="none"/>'),
    now: [
      'Vezměte si volně prodejný lék proti bolesti, který běžně snášíte. Držte se příbalového letáku.',
      'Tvář chlaďte zvenku přes látku, vždy asi 10 minut.',
      'Zub i okolí opatrně vyčistěte. Bolest někdy způsobí zaklíněné jídlo.',
    ],
    avoid: 'Tvář nezahřívejte a lék nepřikládejte přímo na zub nebo dáseň.',
  },
  {
    id: 'otok', title: 'Mám oteklou tvář nebo dáseň',
    icon: tooth('', { gum: '<path class="t-gum" d="M0 64Q8 54 18 60Q34 68 46 58Q62 34 80 46Q92 52 96 64V96H0Z"/><path class="t-red" d="M58 56Q68 46 78 55" fill="none"/>' }),
    now: [
      'Ozvěte se ještě dnes. Otok může znamenat zánět, který sám neodezní.',
      'Tvář chlaďte zvenku přes látku.',
      'Sledujte teplotu a jestli se otok nezvětšuje.',
    ],
    avoid: 'Otok nezahřívejte, nepropichujte a neberte antibiotika, která vám zbyla z dřívějška.',
  },
  {
    id: 'ulomeny', title: 'Ulomil se mi zub',
    icon: tooth('', { crown: '<path class="t-tooth" d="M20 66C12 44 14 22 28 19C37 17 40 25 46 25L54 38L62 36L79 50Q80 58 76 66Q48 78 20 66Z"/><path class="t-tooth" d="M62 12C74 10 86 18 86 32L70 24Z"/>' }),
    now: [
      'Ústa vypláchněte vlažnou vodou.',
      'Úlomek uložte do mléka nebo do vody a vezměte ho s sebou.',
      'Jezte na druhé straně a vyhněte se velmi studenému i horkému.',
    ],
    avoid: 'Úlomek nelepte sami.',
  },
  {
    id: 'plomba', title: 'Vypadla mi plomba nebo korunka',
    icon: tooth('<path class="t-hole" d="M36 34Q48 28 60 34Q60 48 48 50Q36 48 36 34Z"/>'),
    now: [
      'Místo udržujte čisté, zub opatrně čistěte měkkým kartáčkem.',
      'Korunku si schovejte a přineste ji s sebou.',
      'Jezte na druhé straně.',
    ],
    avoid: 'Korunku nelepte vteřinovým ani jiným domácím lepidlem.',
  },
  {
    id: 'krvaceni', title: 'Krvácím po vytržení zubu',
    icon: tooth('<path class="t-hole" d="M28 63Q48 74 68 63Q62 84 48 84Q34 84 28 63Z"/><path class="t-drop" d="M48 30Q60 46 48 52Q36 46 48 30Z"/>', { crown: '' }),
    now: [
      'Na ránu přiložte čistou gázu nebo složený kapesník a pevně skousněte na 20 až 30 minut.',
      'Seďte vzpřímeně a buďte v klidu.',
      'Když krvácení ani potom neustává, hned se ozvěte. Řekněte nám, pokud berete léky na ředění krve.',
    ],
    avoid: 'Ránu nevyplachujte, nekuřte a předepsané léky sami nevysazujte.',
  },
  {
    id: 'vyrazeny', title: 'Mám vyražený zub',
    icon: tooth('', { crown: '<g transform="rotate(24 48 40) translate(14 3) scale(.7)"><path class="t-tooth" d="M22 42C14 26 18 10 30 9C38 8 41 14 48 14C55 14 58 8 66 9C78 10 82 26 74 42C70 56 70 80 62 80C55 80 56 58 48 58C40 58 41 80 34 80C26 80 26 56 22 42Z"/></g>' }),
    now: [
      'U stálého zubu rozhodují minuty. Vyrazte k zubaři hned.',
      'Zub držte jen za korunku. Špinavý krátce opláchněte studenou vodou nebo mlékem.',
      'Pokud to jde, vraťte ho do lůžka a jemně skousněte. Jinak ho vezte v mléce.',
    ],
    avoid: 'Kořen nedrhněte a zub nenechte vyschnout. Mléčný zub zpátky nevracejte.',
  },
];
