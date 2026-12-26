import { openImage, photoFromSource } from './photos';
import type { Photo } from './types';

/**
 * Sample photos: paper-doll illustrations drawn as SVG, so the examples need no downloads
 * and no real person's picture. They go through the same film and templates as real photos.
 */

interface Face {
  x: number;
  y: number;
  s: number;
  tilt: number;
  who: 'ada' | 'leo';
  eyes: 'open' | 'shut' | 'shades' | 'wink' | 'side';
  mouth: 'smile' | 'grin' | 'kiss' | 'ooh' | 'soft';
}

const SKIN = { ada: ['#e8b48f', '#d0906c'], leo: ['#a8694a', '#85492f'] };
const HAIR = { ada: '#3a1d17', leo: '#17110f' };

function eyes(k: Face['eyes'], ink: string): string {
  const open = (x: number) => `<ellipse cx="${x}" cy="2" rx="17" ry="12" fill="#fff8ef"/><circle cx="${x + (k === 'side' ? 6 : 1)}" cy="2" r="9.5" fill="${ink}"/><circle cx="${x + 4}" cy="-2" r="3" fill="#fff"/><path d="M${x - 21} 0Q${x} -20 ${x + 21} -1" fill="none" stroke="${ink}" stroke-width="6"/>`;
  const shut = (x: number) => `<path d="M${x - 19} 0Q${x} 17 ${x + 19} 0" fill="none" stroke="${ink}" stroke-width="6.5"/>`;
  if (k === 'shades') {
    return `<path d="M-78-14Q-44-26-10-12L10-12Q44-26 78-14L70 16Q44 40 16 14L8-2H-8L-16 14Q-44 40-70 16Z" fill="#a3232f"/><path d="M-66-8Q-42-16-18-7L-24 10Q-42 26-60 9ZM18-7Q42-16 66-8L60 9Q42 26 24 10Z" fill="#241a18"/><path d="M-56-2L-42-6M28-3L44-7" stroke="#fff" stroke-opacity=".6" stroke-width="5"/>`;
  }
  return (k === 'shut' ? shut(-40) : open(-40)) + (k === 'shut' || k === 'wink' ? shut(40) : open(40));
}

function mouth(k: Face['mouth'], who: Face['who']): string {
  const lip = who === 'ada' ? '#b3303c' : '#7c3429';
  switch (k) {
    case 'grin':
      return `<path d="M-40 52Q0 62 40 52Q32 100 0 100Q-32 100-40 52Z" fill="#5c1518"/><path d="M-36 55Q0 64 36 55L32 68Q0 76-32 68Z" fill="#fffaf2"/><path d="M-18 93Q0 80 18 93Q8 100 0 100Q-10 100-18 93Z" fill="#d86a68"/>`;
    case 'kiss':
      return `<path d="M-13 62Q-6 54 0 60Q6 54 13 62Q8 78 0 79Q-8 78-13 62Z" fill="${lip}"/>`;
    case 'ooh':
      return `<ellipse cx="0" cy="72" rx="14" ry="19" fill="#5c1518" stroke="${lip}" stroke-width="7"/>`;
    case 'soft':
      return `<path d="M-25 62Q0 78 25 62" fill="none" stroke="${lip}" stroke-width="8"/>`;
    default:
      return `<path d="M-36 56Q0 92 36 56Q0 70-36 56Z" fill="${lip}" stroke="${lip}" stroke-width="5"/><path d="M-27 60Q0 74 27 60Q0 82-27 60Z" fill="#fffaf2"/>`;
  }
}

function person(f: Face): string {
  const [skin, shade] = SKIN[f.who];
  const hair = HAIR[f.who];
  const ada = f.who === 'ada';
  const back = ada
    ? `<path d="M-128-40C-150-160-60-196 6-190C96-190 150-130 134-30C128 20 168 60 134 112C112 142 74 118 78 92L-74 96C-84 128-134 136-150 96C-164 54-120 20-128-40Z" fill="${hair}"/>`
    : '';
  const front = ada
    ? `<path d="M-104-6C-112-92-66-144 4-142C78-142 112-92 104-8C92-50 66-78 34-88C-2-64-66-62-92-48Z" fill="${hair}"/><path d="M-84-86C-40-128 40-136 78-92" fill="none" stroke="#fff" stroke-opacity=".13" stroke-width="13"/>`
    : `<path d="M-102 2C-122-86-94-156 2-158C92-164 124-92 102 2C98-30 92-54 74-72C40-54-44-56-78-76C-92-54-98-30-102 2Z" fill="${hair}"/><path d="M-70-120C-20-150 50-146 82-108" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="12"/>`;
  const body = ada
    ? `<path d="M-196 420C-196 250-150 196-52 178L52 178C150 196 196 250 196 420Z" fill="#c9464c"/><path d="M-66 172Q0 262 66 172L46 158H-46Z" fill="${skin}"/><g fill="#fbf3e6"><circle cx="-120" cy="262" r="12"/><circle cx="-62" cy="308" r="12"/><circle cx="4" cy="282" r="12"/><circle cx="70" cy="318" r="12"/><circle cx="126" cy="266" r="12"/><circle cx="-134" cy="352" r="12"/><circle cx="8" cy="368" r="12"/><circle cx="142" cy="358" r="12"/></g>`
    : `<path d="M-232 420C-228 244-170 194-60 172L60 172C170 194 228 244 232 420Z" fill="#2f5d62"/><path d="M-62 166L0 262L62 166L44 150H-44Z" fill="#f6eedd"/><path d="M-46 156L0 236L46 156Z" fill="${skin}"/><path d="M-74 170L-14 300L-96 238ZM74 170L14 300L96 238Z" fill="#26494d"/>`;
  const ear = ada
    ? `<circle cx="-100" cy="52" r="10" fill="#f3d27a"/><circle cx="100" cy="52" r="10" fill="#f3d27a"/>`
    : `<ellipse cx="-104" cy="10" rx="17" ry="25" fill="${shade}"/><ellipse cx="104" cy="10" rx="17" ry="25" fill="${shade}"/>`;
  return `<g transform="translate(${f.x} ${f.y}) scale(${f.s})">${body}<g transform="rotate(${f.tilt} 0 130)">${back}<path d="M-44 90H44V186Q0 222-44 186Z" fill="${shade}"/>${ada ? '' : ear}<path d="M-102-20C-102-112-60-136 0-136C60-136 102-112 102-20C102 66 58 128 0 128C-58 128-102 66-102-20Z" fill="${skin}"/><path d="M40-128C82-114 102-84 102-20C102 66 58 128 0 128C60 96 84 20 40-128Z" fill="${shade}" fill-opacity=".34"/>${front}${ada ? ear : ''}<ellipse cx="-62" cy="42" rx="22" ry="14" fill="#d9554f" fill-opacity=".32"/><ellipse cx="62" cy="42" rx="22" ry="14" fill="#d9554f" fill-opacity=".32"/><path d="M-60-30Q-40-44-20-32M20-32Q40-44 60-30" fill="none" stroke="${hair}" stroke-width="8"/>${eyes(f.eyes, '#1d1210')}<path d="M2 8Q14 34-3 36" fill="none" stroke="${shade}" stroke-width="6"/>${mouth(f.mouth, f.who)}</g></g>`;
}

function svg(w: number, h: number, body: string, defs = ''): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" stroke-linecap="round" stroke-linejoin="round"><defs>${defs}<radialGradient id="lamp" cx=".45" cy=".3" r=".85"><stop offset="0" stop-color="#fff1d0" stop-opacity=".34"/><stop offset=".5" stop-color="#fff1d0" stop-opacity="0"/><stop offset="1" stop-color="#170606" stop-opacity=".5"/></radialGradient></defs>${body}<rect width="${w}" height="${h}" fill="url(#lamp)"/></svg>`;
}

const CURTAIN = `<linearGradient id="fold" x1="0" x2="1"><stop offset="0" stop-color="#4b6a62"/><stop offset=".45" stop-color="#8fae9f"/><stop offset="1" stop-color="#54766d"/></linearGradient>`;

function booth(...faces: Face[]): string {
  const folds = Array.from({ length: 10 }, (_, i) => `<rect x="${i * 122 - 10}" width="124" height="900" fill="url(#fold)"/>`).join('');
  return svg(1200, 900, folds + faces.map(person).join(''), CURTAIN);
}

const ada = (f: Partial<Face>): Face => ({ x: 400, y: 440, s: 1.5, tilt: 0, who: 'ada', eyes: 'open', mouth: 'smile', ...f });
const leo = (f: Partial<Face>): Face => ({ x: 800, y: 410, s: 1.5, tilt: 0, who: 'leo', eyes: 'open', mouth: 'smile', ...f });

const BEACH = svg(
  900, 1200,
  `<rect width="900" height="1200" fill="#f3d9a8"/><rect width="900" height="560" fill="#f0b98a"/><rect width="900" height="330" fill="#e99a78"/><circle cx="610" cy="400" r="112" fill="#fdeec2"/><rect y="520" width="900" height="230" fill="#3f7f86"/><path d="M0 560Q120 540 240 560T480 560T720 560T960 560M-60 620Q80 600 200 620T440 620T680 620T920 620M0 684Q120 664 240 684T480 684T720 684T960 684" fill="none" stroke="#bfe0d6" stroke-opacity=".65" stroke-width="8"/><path d="M520 540H700L610 760Z" fill="#fdeec2" fill-opacity=".22"/><path d="M0 742Q230 716 470 748T900 738V1200H0Z" fill="#f0d29b"/><path d="M296 1010L200 470" stroke="#fbf3e6" stroke-width="16"/><path d="M-60 588C-10 420 150 360 236 404C340 440 420 520 430 610C340 560 270 556 210 580C130 540 20 540-60 588Z" fill="#c9464c"/><path d="M196 404C120 440 80 500 72 552C120 540 170 556 210 580C230 520 222 450 196 404ZM236 404C300 450 330 510 330 566C370 572 400 590 430 610C420 520 340 440 236 404Z" fill="#fbf3e6"/><ellipse cx="500" cy="1090" rx="280" ry="42" fill="#c99a62" fill-opacity=".5"/><path d="M360 1080C346 960 366 890 424 872C484 888 506 960 494 1080Z" fill="#c9464c"/><circle cx="426" cy="810" r="52" fill="#3a1d17"/><path d="M382 812C366 868 392 900 430 902C466 896 482 860 472 806Z" fill="#3a1d17"/><path d="M512 1080C496 940 524 868 588 852C650 870 676 950 660 1080Z" fill="#2f5d62"/><circle cx="580" cy="790" r="52" fill="#17110f"/><path d="M548 826H612V868H548Z" fill="#a8694a"/><path d="M414 920Q520 880 640 922" fill="none" stroke="#a8694a" stroke-width="28"/><path d="M330 1084H700" stroke="#fbf3e6" stroke-width="26"/><path d="M350 1084H680" stroke="#c9464c" stroke-width="26" stroke-dasharray="20 34"/>`,
);

const DINNER = svg(
  900, 1200,
  `<rect width="900" height="1200" fill="#3a1520"/><rect x="130" y="70" width="640" height="560" rx="320" fill="#1d2f4a"/><circle cx="600" cy="220" r="58" fill="#fbeecb"/><circle cx="574" cy="206" r="52" fill="#1d2f4a"/><g fill="#fbeecb"><circle cx="300" cy="190" r="5"/><circle cx="380" cy="120" r="4"/><circle cx="460" cy="240" r="5"/><circle cx="250" cy="300" r="4"/></g><path d="M130 520H200V440H270V500H340V400H420V480H500V430H590V520H680V460H770V640H130Z" fill="#101c30"/><g fill="#f3c766"><rect x="220" y="470" width="14" height="18"/><rect x="366" y="430" width="14" height="18"/><rect x="392" y="470" width="14" height="18"/><rect x="530" y="470" width="14" height="18"/><rect x="706" y="496" width="14" height="18"/></g><path d="M60 0H200C170 260 190 460 90 700H0V0ZM840 0H700C730 260 710 460 810 700H900V0Z" fill="#8e1f2b"/><path d="M90 0C80 260 90 460 40 690M150 0C130 260 140 420 80 640M810 0C820 260 810 460 860 690M750 0C770 260 760 420 820 640" fill="none" stroke="#4b0f1a" stroke-width="10"/><ellipse cx="450" cy="1010" rx="620" ry="290" fill="#f4e8d8"/><ellipse cx="450" cy="1000" rx="600" ry="270" fill="#fffaf0"/><circle cx="450" cy="700" r="240" fill="#f7c65f" fill-opacity=".16"/><circle cx="450" cy="690" r="120" fill="#f7c65f" fill-opacity=".2"/><path d="M426 730H474V930H426Z" fill="#fbf3e6"/><path d="M450 640C484 684 478 720 450 724C422 720 416 684 450 640Z" fill="#f6b23c"/><path d="M450 676C464 698 462 716 450 718C438 716 436 698 450 676Z" fill="#fff3cf"/><path d="M392 930H508L490 966H410Z" fill="#b98d3e"/><g fill="none" stroke="#c9b9a4" stroke-width="7"><ellipse cx="220" cy="1040" rx="150" ry="62" fill="#fbf3e6"/><ellipse cx="220" cy="1036" rx="96" ry="38"/><ellipse cx="680" cy="1040" rx="150" ry="62" fill="#fbf3e6"/><ellipse cx="680" cy="1036" rx="96" ry="38"/></g><g><path d="M268 760H362C366 840 346 872 315 874C284 872 264 840 268 760Z" fill="#f4dfe0" fill-opacity=".55"/><path d="M269 800H361C358 852 340 870 315 872C290 870 272 852 269 800Z" fill="#8e1f2b"/><path d="M315 874V950M280 954H350" stroke="#e6d6cf" stroke-width="8"/><path d="M538 760H632C636 840 616 872 585 874C554 872 534 840 538 760Z" fill="#f4dfe0" fill-opacity=".55"/><path d="M539 806H631C628 852 610 870 585 872C560 870 542 852 539 806Z" fill="#8e1f2b"/><path d="M585 874V950M550 954H620" stroke="#e6d6cf" stroke-width="8"/></g>`,
);

const ROAD = svg(
  1200, 900,
  `<rect width="1200" height="900" fill="#bcd6d2"/><rect width="1200" height="260" fill="#9fc3c6"/><g fill="#f6efdf"><ellipse cx="250" cy="180" rx="130" ry="34"/><ellipse cx="330" cy="152" rx="90" ry="38"/><ellipse cx="930" cy="130" rx="120" ry="28"/></g><path d="M0 470L190 250L330 400L520 210L760 470L930 320L1200 480V900H0Z" fill="#6f8f8c"/><path d="M520 210L596 294L540 330L500 290L462 326L440 300ZM190 250L240 302L196 330L150 300Z" fill="#f6efdf"/><path d="M0 520Q300 420 620 510T1200 490V900H0Z" fill="#7f9a5f"/><path d="M0 610Q340 520 700 600T1200 580V900H0Z" fill="#a3ad62"/><path d="M0 700H1200V900H0Z" fill="#54504c"/><path d="M0 796H1200" stroke="#f3d27a" stroke-width="12" stroke-dasharray="90 60"/><ellipse cx="600" cy="768" rx="380" ry="24" fill="#2b2927" fill-opacity=".55"/><path d="M230 720C214 640 250 604 350 596L452 590C500 520 540 502 640 502H740C800 506 836 552 860 594C950 602 990 626 986 720Z" fill="#c9464c"/><path d="M486 590C520 544 556 528 626 528V590ZM652 528H732C776 532 800 560 818 590H652Z" fill="#dfeeea"/><path d="M232 668H986" stroke="#fbf3e6" stroke-width="14"/><circle cx="560" cy="558" r="26" fill="#a8694a"/><path d="M532 554C530 520 592 520 590 552Z" fill="#17110f"/><circle cx="704" cy="560" r="25" fill="#e8b48f"/><path d="M676 578C664 520 742 512 734 580C726 560 710 546 676 578Z" fill="#3a1d17"/><path d="M720 572C780 556 820 572 868 552" fill="none" stroke="#f3d27a" stroke-width="13"/><g><circle cx="380" cy="726" r="60" fill="#1d1b19"/><circle cx="380" cy="726" r="30" fill="#fbf3e6"/><circle cx="830" cy="726" r="60" fill="#1d1b19"/><circle cx="830" cy="726" r="30" fill="#fbf3e6"/></g><circle cx="256" cy="652" r="18" fill="#fdeec2"/><g><rect x="470" y="462" width="150" height="42" rx="8" fill="#8a5a34"/><rect x="636" y="450" width="110" height="54" rx="8" fill="#e9ae3f"/><path d="M448 506H770" stroke="#2b2927" stroke-width="9"/></g>`,
);

const PORTRAIT = svg(
  900, 1200,
  `<rect width="900" height="1200" fill="#e9b872"/><circle cx="450" cy="470" r="390" fill="#f0cc8c"/>${person(ada({ x: 450, y: 560, s: 2, tilt: -5, eyes: 'side', mouth: 'soft' }))}<g transform="translate(640 372)">${Array.from({ length: 9 }, (_, i) => `<ellipse rx="22" ry="50" cy="-44" fill="#fffaf0" transform="rotate(${i * 40})"/>`).join('')}<circle r="26" fill="#e9ae3f"/></g>`,
);

export const SAMPLE_SVGS: string[] = [
  booth(ada({ x: 415, tilt: 4 }), leo({ x: 790, tilt: -4 })),
  booth(leo({ x: 760, tilt: 5, eyes: 'shut', mouth: 'grin' }), ada({ x: 470, y: 455, tilt: 13, eyes: 'shut', mouth: 'kiss' })),
  booth(leo({ x: 800, y: 420, tilt: -7, eyes: 'open', mouth: 'ooh' }), ada({ x: 410, tilt: -5, eyes: 'shades', mouth: 'grin' })),
  booth(leo({ x: 755, tilt: -9, eyes: 'shut', mouth: 'grin' }), ada({ x: 450, tilt: 10, eyes: 'shut', mouth: 'grin' })),
  BEACH,
  DINNER,
  ROAD,
  PORTRAIT,
];

export async function loadSamples(): Promise<Photo[]> {
  return Promise.all(
    SAMPLE_SVGS.map(async (s, i) => {
      const img = await openImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`);
      return photoFromSource(img, img.naturalWidth || img.width, img.naturalHeight || img.height, `sample-${i}`);
    }),
  );
}
