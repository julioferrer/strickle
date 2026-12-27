// npm run site [address] -> out/site: the folder to put on a web host such as GitHub Pages. Only the two finished pages, a picture for shared links and the licences: none of the notes, data or history.
// With the address it will live at (https://name.github.io/strickle/) shared links also show the picture.
import { execFileSync } from 'node:child_process'; import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { pathToFileURL } from 'node:url'; import { open, wait } from './browser.mjs';
const at = process.argv[2]?.replace(/\/*$/, '/'), dir = 'out/site'; if (at && !/^https:\/\//.test(at)) throw new Error('the address starts with https://'); mkdirSync(dir, { recursive: true });
execFileSync('node', ['tools/build.mjs'], { stdio: 'inherit', env: { ...process.env, STORY: 'index.html', WORKSHOP: 'strickle.html' } });
const b = await open(pathToFileURL('dist/index.html').href, { width: 1200, height: 630, dpr: 1, touch: false }); for (let i = 0; i < 80 && !(await b.run('!!window.story?.now').catch(() => 0)); i++) await wait(100); await wait(1500);
await b.run(`document.head.insertAdjacentHTML('beforeend', '<style>header, #strike, .hint { visibility: hidden }</style>')`); await wait(200); await b.shot(`${dir}/card.png`); await b.close();
const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
for (const f of ['index.html', 'strickle.html']) { const page = readFileSync('dist/' + f, 'utf8'), title = /<title>([^<]*)/.exec(page)[1], about = /<meta name="description" content="([^"]*)"/.exec(page)[1], tags = [['og:type', 'website'], ['og:title', title], ['og:description', about], ...(at ? [['og:url', at + (f === 'index.html' ? '' : f)], ['og:image', at + 'card.png']] : [])].map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`).join('\n') + (at ? '\n<meta name="twitter:card" content="summary_large_image">' : ''); writeFileSync(`${dir}/${f}`, page.replace(/<meta name="claude:search"[^>]*>\n?/, '').replace('</title>', () => '</title>\n' + tags)); }
writeFileSync(`${dir}/README.md`, `# Strickle

**There is a chord inside every bell.** A scrolling story about why bells sound the way they do, for curious people with no physics background, and a workshop where you can make your own.

${at ? `- [The story](${at})\n- [The workshop](${at}strickle.html)\n\n` : ''}![A bronze bell in a dim cathedral](card.png)

Every sound is worked out in your browser from the shape of the metal. Nothing is recorded. Pick a chord and the computer bends the wall of the bell until one blow rings it.

Each page is a single file that loads nothing else: no trackers, no cookies, no server. Works in current Chrome, Firefox and Safari.

The pages include Three.js and the typefaces Hanken Grotesk and Marcellus; their licences are in [LICENSES.txt](LICENSES.txt).
`); writeFileSync(`${dir}/.nojekyll`, ''); writeFileSync(`${dir}/LICENSES.txt`, ['three/LICENSE', 'fonts/LICENSE-hanken-grotesk', 'fonts/LICENSE-marcellus'].map(f => `${f}\n\n${readFileSync('vendor/' + f, 'utf8').trim()}\n`).join('\n\n')); console.log('out/site is ready' + (at ? ' for ' + at : ''));
