/** Payloads drawn as QR codes on the /scan-test harness. They are inputs, not form defaults. */
export interface ScanSample {
  id: string;
  group: string;
  title: string;
  payload: string;
}

export const SCAN_SAMPLES: readonly ScanSample[] = [
  {
    id: 'ninja',
    group: 'Appliance registration',
    title: 'Ninja',
    payload: 'https://www.registeryourninja.com/reg?m=DB351&s=R13X3099F3A4',
  },
  {
    id: 'shark',
    group: 'Appliance registration',
    title: 'Shark',
    payload: 'https://www.sharkclean.com/register?m=AZ3002&s=SH884221',
  },
  {
    id: 'instant-pot',
    group: 'Appliance registration',
    title: 'Instant Pot',
    payload: 'https://www.instantpot.com/product-registration?m=IP-DUO60&s=IP440219',
  },
  {
    id: 'anker',
    group: 'Power station',
    title: 'Anker Solix',
    payload: 'https://www.ankersolix.com/products/f3800?m=F3800&s=AK1782001&brand=Anker',
  },
  {
    id: 'ecoflow',
    group: 'Power station',
    title: 'EcoFlow',
    payload: 'https://www.ecoflow.com/us/delta-2-portable-power-station?m=DELTA2&s=EF220019&brand=EcoFlow',
  },
  {
    id: 'gs1-bosch',
    group: 'GS1 Digital Link',
    title: 'GTIN 4002515758205',
    payload: 'https://id.gs1.org/01/4002515758205',
  },
  {
    id: 'gs1-demo',
    group: 'GS1 Digital Link',
    title: 'GTIN 09506000134352',
    payload: 'https://id.gs1.org/01/09506000134352',
  },
  {
    id: 'sony',
    group: 'Support page',
    title: 'Sony',
    payload: 'https://www.sony.com/electronics/support/wireless-headphones-wh-1000xm5',
  },
  {
    id: 'delonghi',
    group: 'Support page',
    title: "De'Longhi",
    payload: 'https://www.delonghi.com/en-us/p/automatic-coffee-maker-magnifica-evo/ECAM290.84.SB',
  },
  {
    id: 'labeled',
    group: 'Labeled text',
    title: 'Model and serial',
    payload: ['Brand: Dyson', 'Model: SV28', 'S/N: DY-SV28-7781', 'Weight: 2.7 kg', 'Setup: Empty the bin'].join('\n'),
  },
];
