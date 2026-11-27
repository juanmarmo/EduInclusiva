// Verifica la relación de contraste de la paleta (WCAG 2.2, criterios 1.4.3 y 1.4.11).
// Uso: node tests/contraste.js
const lum = (hex) => {
    const c = hex.replace('#', '').match(/../g).map((x) => parseInt(x, 16) / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

const pares = [
    // [descripción, texto, fondo, mínimo]
    ['Texto principal', '#1f2937', '#ffffff', 4.5],
    ['Texto principal sobre fondo de página', '#1f2937', '#f5f6fa', 4.5],
    ['Texto secundario', '#4b5563', '#ffffff', 4.5],
    ['Texto secundario sobre fondo de página', '#4b5563', '#f5f6fa', 4.5],
    ['Botón primario', '#ffffff', '#4338ca', 4.5],
    ['Enlace', '#4338ca', '#ffffff', 4.5],
    ['Texto del hero', '#eef2ff', '#4338ca', 4.5],
    ['Menú lateral', '#ffffff', '#1e1b4b', 4.5],
    ['ODS en menú lateral', '#c7d2fe', '#1e1b4b', 4.5],
    ['Insignia éxito', '#14532d', '#dcfce7', 4.5],
    ['Insignia aviso', '#78350f', '#fef3c7', 4.5],
    ['Insignia peligro', '#7f1d1d', '#fee2e2', 4.5],
    ['Insignia información', '#312e81', '#e0e7ff', 4.5],
    ['Mensaje de error', '#b91c1c', '#ffffff', 4.5],
    ['Borde de campos (1.4.11)', '#6b7280', '#ffffff', 3],
    ['Indicador de foco oscuro (1.4.11)', '#1e1b4b', '#ffffff', 3],
    ['Indicador de foco en menú (1.4.11)', '#fbbf24', '#1e1b4b', 3],
    ['Alto contraste: enlaces', '#ffff00', '#000000', 7],
];
let fallos = 0;
for (const [d, t, f, min] of pares) {
    const r = ratio(t, f);
    const ok = r >= min;
    if (!ok) fallos++;
    console.log(`${ok ? '✔' : '✘'} ${d.padEnd(42)} ${r.toFixed(2)}:1 (mínimo ${min}:1)`);
}
process.exit(fallos ? 1 : 0);
