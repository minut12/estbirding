// P192: leftover guard (news-translate-v2/leftover.ts) under vitest.
// The Deno test next to leftover.ts stays as is; this file adds the P192 cases.
// Cases are today's 8 false positives (2026-12-01). The Estonian strings are the
// excerpts stored in news_items.translation_v2_error (cut at 160 chars); where a
// sentence was cut, its tail is marked "reconstructed". Source strings are real
// excerpts of news_items.body. Non-ASCII is written as \u escapes (file is ASCII).
import { describe, expect, it } from 'vitest';
import { leftoverSentences } from '../../supabase/functions/news-translate-v2/leftover';

describe('P192 quoted names/titles are not leftover', () => {
  it('LT a49d: quoted project name', () => {
    const src = 'Renginys \u2013 viena i\u0161 projekto \u201EVilniaus bio\u012Fvairov\u0117s kodas: takai, jungiantys kartas\u201C veikl\u0173. Projekt\u0105 inicijavo ir \u012Fgyvendina Lietuvos ornitolog\u0173 draugija.';
    const et = '\u00DCritus on \u00FCks tegevusi projektis \u201EVilniaus bio\u012Fvairov\u0117s kodas: takai, jungiantys kartas\u201C  .';
    expect(leftoverSentences(src, et)).toEqual([]);
  });

  it('LT 112f: quoted project name', () => {
    const src = 'Renginys \u2013 projekto \u201EOrnitologo batais: miesto d\u017Eiungli\u0173 ritmu\u201C dalis. Projekt\u0105 finansuoja Klimato neutralumo skatinimo programos konkursas \u201Ene\u0160YLAM\u201C';
    const et = '\u00DCritus on osa projektist \u201EOrnitologo batais: miesto d\u017Eiungli\u0173 ritmu\u201C  .';
    expect(leftoverSentences(src, et)).toEqual([]);
  });

  it('PL eb99: quoted podcast + episode title spanning a sentence end', () => {
    const src = 'Z kolei w podca\u015Bcie \u201EZmiana klimatu\u201D w odcinku \u201EMokrad\u0142a znikaj\u0105, a wraz z nimi ptaki. Walka o przetrwanie wodniczki\u201D rozmowa koncentruje si\u0119 na jednym z najrzadszych ptak\u00F3w \u015Bpiewaj\u0105cych Europy.';
    // reconstructed: everything after "ptaki."
    const et = 'Podcasti \u201EZmiana klimatu" episoodis \u201EMokrad\u0142a znikaj\u0105, a wraz z nimi ptaki. Walka o przetrwanie wodniczki" keskendub vestlus \u00FChele Euroopa haruldasemale laululinnule.';
    expect(leftoverSentences(src, et)).toEqual([]);
  });

  it('PL 97cf: quoted article title ending in "!"', () => {
    const src = 'Nie os\u0142abiajmy ochrony przyrody. The post Sprawniejsze inwestycje i skuteczna ochrona przyrody nie s\u0105 sprzeczne! first appeared on OTOP .';
    const et = 'Artikkel \u201ESprawniejsze inwestycje i skuteczna ochrona przyrody nie s\u0105 sprzeczne!" ilmus esmalt OTOP-i veebilehel.';
    expect(leftoverSentences(src, et)).toEqual([]);
  });

  it('PL 701c: quoted project name spanning a sentence end', () => {
    const src = 'ROOTED to nowy podcast stworzony w ramach projektu \u201EZakorzenieni w naturze. Przywr\u00F3\u0107my doros\u0142ym wi\u0119\u017A z przyrod\u0105\u201D . W ka\u017Cdym odcinku rozmawiamy z osobami.';
    // reconstructed: everything before "Przywr\u00F3\u0107my"
    const et = 'ROOTED on uus podcast, mis on loodud projekti \u201EZakorzenieni w naturze. Przywr\u00F3\u0107my doros\u0142ym wi\u0119\u017A z przyrod\u0105" raames.';
    expect(leftoverSentences(src, et)).toEqual([]);
  });

  it('PL 63ee: quoted article title with its own full stop after bare link titles', () => {
    const src = 'O ptakach krajobrazu rolniczego pisali\u015Bmy m.in. tu: Gin\u0105ce ptaki krajobrazu rolniczego: https://otop.org.pl/2020/12/23/ginace-ptaki-krajobrazu-rolniczego Dola i niedola ptak\u00F3w krajobrazu rolnego The post Przysz\u0142o\u015B\u0107 europejskiego rolnictwa i ochrony przyrody. Dlaczego ponad 300 organizacji sprzeciwia si\u0119 Omnibusowi pestycydowemu? first appeared on OTOP .';
    // reconstructed: everything after 'Artikkel "Przy'
    const et = 'P\u00F5llumajandusmaastiku lindudest oleme kirjutanud muu hulgas siin: Gin\u0105ce ptaki krajobrazu rolniczego:   Dola i niedola ptak\u00F3w krajobrazu rolnego\n\nArtikkel "Przysz\u0142o\u015B\u0107 europejskiego rolnictwa i ochrony przyrody. Dlaczego ponad 300 organizacji sprzeciwia si\u0119 Omnibusowi pestycydowemu?" ilmus esmalt OTOP-i veebilehel.';
    expect(leftoverSentences(src, et)).toEqual([]);
  });
});

describe('P192 contact sentences are not leftover', () => {
  it('FI 35ff: contact block with phones and gmail', () => {
    const src = 'LIS\u00C4TIETOJA BirdLife Suomen puheenjohtaja (1.1.2027 alkaen) Petri Varjonen, p. 0500 112 267, p3.varjonen(at)gmail.com viestint\u00E4p\u00E4\u00E4llikk\u00F6 Jan S\u00F6dersved, p. 010 406 6202, jan.sodersved(at)birdlife.fi BirdLife Suomi ry';
    // reconstructed: everything after "jan.sodersved bi"
    const et = 'LISAINFO\nBirdLife Soome esimees   Petri Varjonen, tel 0500 112 267, p3.varjonen gmail.com\nkommunikatsioonijuht Jan S\u00F6dersved, tel 010 406 6202, jan.sodersved birdlife.fi\nBirdLife Suomi ry';
    expect(leftoverSentences(src, et)).toEqual([]);
  });

  it('FI 7795: contact block with phones and gmail', () => {
    const src = 'LIS\u00C4TIETOJA vuoden nuori lintuharrastaja Susanna Viukari, p. 044 589 0692, susanna.viukari(at)gmail.com j\u00E4rjest\u00F6koordinaattori Inka Plit, p. 010 406 6201, inka.plit(at)birdlife.fi BirdLife Suomi ry';
    // reconstructed: everything after "inka.pli"
    const et = 'LISAINFO\naasta noor linnuhuviline Susanna Viukari, tel 044 589 0692, susanna.viukari gmail.com\norganisatsioonikoordinaator Inka Plit, tel 010 406 6201, inka.plit birdlife.fi\nBirdLife Suomi ry';
    expect(leftoverSentences(src, et)).toEqual([]);
  });
});

describe('P192 the P180 guard still works', () => {
  const SRC = 'Muuttolintujen havainnot jatkuvat edelleen runsaina koko maassa. ' +
    'Hangon lintuasemalla n\u00E4htiin aavikkotasku sunnuntaina. ' +
    'Lintutilanne julkaistaan jatkossa noin kahden viikon v\u00E4lein. ' +
    'Lis\u00E4tietoja https://www.birdlife.fi/lintutilanne/havainnot-jatkuvat-runsaina';

  it('flags a whole untranslated Finnish paragraph', () => {
    const et = 'R\u00E4ndlindude vaatlusi tuleb kogu maal endiselt rohkesti.\n\n' +
      'Hangon lintuasemalla n\u00E4htiin aavikkotasku sunnuntaina. ' +
      'Lintutilanne julkaistaan jatkossa noin kahden viikon v\u00E4lein.';
    expect(leftoverSentences(SRC, et)).toEqual([
      'Hangon lintuasemalla n\u00E4htiin aavikkotasku sunnuntaina.',
      'Lintutilanne julkaistaan jatkossa noin kahden viikon v\u00E4lein.',
    ]);
  });

  it('years and counts are not contact tokens: the sentence is still judged', () => {
    const src = 'Aastal 2027 loendati 500 lindu ja vaatlejad kirjutasid aruande.';
    const et = 'Aastal 2027 loendati kokku 500 lindu ja vaatlejad kirjutasid aruande.';
    expect(leftoverSentences(src, et)).toEqual([et]);
  });

  it('a bare domain does not skip a sentence', () => {
    const et = 'Lisainfo birdlife.fi: lintutilanne julkaistaan jatkossa noin kahden viikon v\u00E4lein.';
    expect(leftoverSentences(SRC, et)).toEqual([et]);
  });

  it('an unclosed quote strips nothing: the sentence is still judged', () => {
    const et = 'Teade \u201Elintutilanne julkaistaan jatkossa noin kahden viikon v\u00E4lein.';
    expect(leftoverSentences(SRC, et)).toEqual([et]);
  });

  it('a quote longer than 200 chars or across a newline strips nothing', () => {
    const long = 'lintutilanne julkaistaan jatkossa noin kahden viikon v\u00E4lein ';
    const etLong = 'Teade \u201E' + long.repeat(4) + '\u201C l\u00F5pp.';
    expect(leftoverSentences(SRC, etLong)).toHaveLength(1);
    const etNewline = 'Teade \u201Elintutilanne\njulkaistaan jatkossa noin kahden viikon v\u00E4lein\u201C l\u00F5pp.';
    expect(leftoverSentences(SRC, etNewline)).toHaveLength(1);
  });
});
