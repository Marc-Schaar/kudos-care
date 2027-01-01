import { describe, expect, it } from 'vitest';

import { parseCsv, readNotes } from './archive-notes';

describe('parseCsv', () => {
  it('hält Kommas, Zeilen und Anführungszeichen im Wert zusammen', () => {
    expect(parseCsv('\uFEFFa,b\r\n"Rhein, Ahr","sagte ""ja""\nund fuhr"\n')).toEqual([
      ['a', 'b'],
      ['Rhein, Ahr', 'sagte "ja"\nund fuhr'],
    ]);
  });
});

describe('readNotes', () => {
  const rows = [
    '1,"1. Mai 2021",Morgenrunde,Radfahrt,,3600,Canyon Grail,activities/11.fit.gz,12345',
    '2,"2. Mai 2021","Feierabend, nass",Radfahrt,,1800,,activities/12.gpx,',
    '3,"3. Mai 2021",Schwimmen,Schwimmen,,1800,,,',
  ];

  it('ordnet Name und Rad der Datei zu, auch mit deutschen Überschriften', () => {
    const header =
      'ID,Datum,Name der Aktivität,Art,Beschreibung,Zeit,Ausrüstung für die Aktivität,Dateiname,Ausrüstung';
    const notes = readNotes([header, ...rows].join('\n'));
    expect([...notes]).toEqual([
      ['11.fit.gz', { name: 'Morgenrunde', gear: 'Canyon Grail' }],
      ['12.gpx', { name: 'Feierabend, nass', gear: '' }],
    ]);
  });

  it('findet die Namen auch in einer Sprache, die es nicht kennt', () => {
    const header = 'ID,日付,アクティビティ名,種類,説明,時間,ギア,ファイル名,x';
    expect(readNotes([header, ...rows].join('\n')).get('11.fit.gz')).toEqual({
      name: 'Morgenrunde',
      gear: '',
    });
  });

  it('bleibt bei einer fremden Tabelle still', () => {
    expect(readNotes('a,b\n1,2').size).toBe(0);
    expect(readNotes('').size).toBe(0);
  });
});
