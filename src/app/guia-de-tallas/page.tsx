import type { Metadata } from 'next';
import { SizeGuideEvent } from '@/components/Analytics';

export const metadata: Metadata = { title: 'Guía de tallas' };

const TABLES: Array<{ title: string; note: string; head: string[]; rows: string[][] }> = [
  { title: 'Trajes, sacos y pantalones', note: 'Talla italiana. En los trajes modulares puedes elegir una talla para el saco y otra para el pantalón.',
    head: ['Italia', 'EE. UU. / UK', 'Pecho (cm)', 'Cintura (cm)'],
    rows: [['44', '34', '88', '76'], ['46', '36', '92', '80'], ['48', '38', '96', '84'], ['50', '40', '100', '88'], ['52', '42', '104', '92'], ['54', '44', '108', '96'], ['56', '46', '112', '100'], ['58', '48', '116', '104'], ['60', '50', '120', '108']] },
  { title: 'Camisas', note: 'Las camisas de vestir se miden por el cuello; las casuales van de S a XXX.',
    head: ['Cuello (cm)', 'Talla'], rows: [['37 – 38', 'S'], ['39 – 40', 'M'], ['41 – 42', 'L'], ['43 – 44', 'XL'], ['45 – 46', 'XXL'], ['47 – 48', 'XXX']] },
  { title: 'Tejidos, polos y camisetas', note: '', head: ['Talla', 'Italia', 'Pecho (cm)'],
    rows: [['S', '46', '92'], ['M', '48', '96'], ['L', '50', '100'], ['XL', '52', '104'], ['XXL', '54', '108'], ['XXX', '56', '112']] },
  { title: 'Zapatos', note: 'Talla europea.', head: ['EU', 'EE. UU.', 'UK'],
    rows: [['39', '6', '5'], ['40', '7', '6'], ['41', '8', '7'], ['42', '9', '8'], ['43', '10', '9'], ['44', '11', '10'], ['45', '12', '11']] },
  { title: 'Cinturones', note: 'La talla es el largo en cm: elige unos 10 cm más que tu cintura.', head: ['Talla', 'Cintura (cm)'],
    rows: [['100', '85 – 90'], ['105', '90 – 95'], ['110', '95 – 100'], ['115', '100 – 105'], ['120', '105 – 110'], ['125', '110 – 115']] },
];

export default function SizeGuide() {
  return (
    <section className="gutter flex flex-col gap-12 pb-24 pt-10">
      <SizeGuideEvent />
      <div className="flex flex-col gap-3">
        <h1 className="display m-0 text-[clamp(36px,5vw,64px)] leading-none">Guía de tallas</h1>
        <p className="m-0 max-w-[620px] text-sm leading-relaxed text-muted">Medidas de referencia. ¿Dudas con tu talla? Escríbenos por WhatsApp o visítanos: el cambio de talla es gratis.</p>
      </div>
      {TABLES.map(t => (
        <div key={t.title} className="flex max-w-[760px] flex-col gap-3">
          <h2 className="h-section !text-xl">{t.title}</h2>
          {t.note && <p className="m-0 text-[13px] text-muted">{t.note}</p>}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead><tr>{t.head.map(h => <th key={h} className="eyebrow border-b border-ink py-3 pr-6 text-left">{h}</th>)}</tr></thead>
              <tbody>{t.rows.map(r => <tr key={r[0]}>{r.map((c, i) => <td key={i} className="border-b border-line py-3 pr-6">{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </div>
      ))}
    </section>
  );
}
