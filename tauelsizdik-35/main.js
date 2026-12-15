import { setup, render, texts, DUR, EV } from './film.js';
await Promise.all(['700 100px Oswald', '600 100px Oswald', '600 40px Montserrat'].map(f => document.fonts.load(f, 'ӘІҢҒҮҰҚӨҺ35')));
const cv = document.getElementById('c'); cv.width = innerWidth; cv.height = innerHeight;
setup(cv);
window.DUR = DUR;
window.EV = EV;
window.render = render;
window.TEXTS = texts;
window.READY = true;
