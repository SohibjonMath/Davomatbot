import { loadProjects, saveProjects, loadExport, saveExport, removeExport } from './storage.js';
import { parseReelPackage } from './engine/reels-package.js';
import { MUSIC_KEY, subtitleFile, validateReel } from './engine/reels-model.js';
import {
  assertMusic, audioTimeline, canvasSize, checkBoard, decodeAudio, drawFrame,
  exportDeterministic, exportNative, hasSoundtrack, playAudio, prepareFrames,
} from './engine/reels-render.js';
import { audible } from './engine/reels-voice.js';
import { normalizeYoutube } from './engine/reels-youtube.js';

const elements = Object.fromEntries(Array.from(document.querySelectorAll('[id]'), element => [element.id, element]));
const exampleButtons = Array.from(document.querySelectorAll('[data-example]'));
const canvas = elements.frame;
let projects = [];
let active = null;
let prepared = null;
let output = null;
let position = 0;
let currentScene = -1;
let playing = null;
let busy = false;
let aborter = null;
let audioTarget = null;

function report(message = '', error = false) {
  elements.status.textContent = message;
  elements.status.dataset.error = String(error);
}

function clock(ms) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function filename() {
  return (active.info.title.trim() || active.project.title)
    .replace(/[<>:"/\\|?*\p{Cc}]/gu, '-').replace(/^[ .]+|[ .]+$/g, '').slice(0, 95) || 'video';
}

function download(file, name) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function refreshControls() {
  const loaded = Boolean(prepared);
  elements.import.disabled = busy;
  elements.settings.disabled = busy || !loaded;
  elements.render.disabled = busy || !loaded;
  elements.download.disabled = busy || !output;
  elements.srt.disabled = busy || !prepared?.rows.some(({ scene }) => scene.subtitle.trim());
  elements.details.disabled = busy || !loaded;
  elements.play.disabled = busy;
  elements.seek.disabled = busy;
  elements.music.disabled = busy || !loaded;
  for (const button of [...exampleButtons, ...elements.projects.querySelectorAll('button'), ...elements.scenes.querySelectorAll('button')]) {
    button.disabled = busy;
  }
}

async function work(task) {
  if (busy) return;
  stop();
  report();
  busy = true;
  refreshControls();
  try {
    await task();
  } catch (error) {
    report(error.message || String(error), true);
  } finally {
    busy = false;
    refreshControls();
  }
}

function button(text, className, action) {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = text;
  node.className = className;
  node.addEventListener('click', action);
  return node;
}

function renderLibrary() {
  elements.projects.replaceChildren();
  if (!projects.length) {
    const empty = document.createElement('p');
    empty.textContent = 'Hali loyiha yo‘q.';
    elements.projects.append(empty);
  }
  for (const item of projects) {
    const node = button(item.info.title || item.project.title, 'project', () => work(() => openProject(item)));
    if (item.id === active?.id) node.setAttribute('aria-current', 'true');
    elements.projects.append(node);
  }
}

function draw(ms) {
  if (!prepared) return;
  const end = prepared.rows.at(-1).endMs;
  position = Math.min(end, Math.max(0, ms));
  drawFrame(canvas, active.project, prepared.images, position, prepared.rows);
  elements.seek.value = position;
  elements.clock.value = `${clock(position)} / ${clock(end)}`;
  const index = prepared.rows.findIndex(row => row.endMs > position);
  const next = index === -1 ? prepared.rows.length - 1 : index;
  if (next !== currentScene) {
    if (currentScene >= 0) elements.scenes.children[currentScene]?.removeAttribute('data-current');
    if (elements.scenes.children[next]) elements.scenes.children[next].dataset.current = 'true';
    currentScene = next;
  }
}

function stop() {
  if (playing) {
    cancelAnimationFrame(playing.frame);
    playing.audio?.stop();
    playing.context?.close().catch(() => {});
    playing = null;
  }
  elements.play.textContent = '▶';
  elements.play.title = elements.play.ariaLabel = 'Ijro etish';
}

async function play() {
  if (!prepared || busy) return;
  if (playing) return stop();
  const playback = { started: performance.now(), frame: 0 };
  playing = playback;
  const { buffers, rows } = prepared;
  const end = rows.at(-1).endMs;
  const offset = position >= end ? 0 : position;
  try {
    if (Object.keys(buffers).length || hasSoundtrack(active.project)) {
      playback.context = new AudioContext();
      await playback.context.resume();
      if (playing !== playback) return;
      playback.audio = playAudio(playback.context, rows, buffers, offset, playback.context.destination, active.project);
    }
    elements.play.textContent = '❚❚';
    elements.play.title = elements.play.ariaLabel = 'Pauza';
    const tick = () => {
      const elapsed = playback.audio
        ? Math.max(0, playback.context.currentTime - playback.audio.start) * 1000
        : performance.now() - playback.started;
      draw(offset + elapsed);
      if (position >= end) stop();
      else playback.frame = requestAnimationFrame(tick);
    };
    playback.frame = requestAnimationFrame(tick);
  } catch (error) {
    if (playing !== playback) return;
    stop();
    report(error.message, true);
  }
}

function renderScenes() {
  elements.scenes.replaceChildren();
  currentScene = -1;
  const silent = active.project.silent === true;
  let voices = 0;
  for (const { scene, startMs } of prepared.rows) {
    const row = document.createElement('div');
    row.className = 'scene';
    const jump = button('', 'scene-jump', () => { stop(); draw(startMs); });
    const time = document.createElement('span');
    time.className = 'scene-time';
    time.textContent = clock(startMs);
    const name = document.createElement('span');
    name.textContent = scene.subtitle || scene.narration;
    jump.append(time, name);
    row.append(jump);
    if (!silent) {
      const hasVoice = audible(prepared.buffers[scene.id]);
      voices += Number(hasVoice);
      const voice = button(hasVoice ? 'Ovoz ✓' : 'Ovoz qo‘shish', 'scene-voice', () => chooseAudio(scene.id));
      voice.setAttribute('aria-label', (hasVoice ? 'Ovozni almashtirish · ' : 'Ovoz qo‘shish · ') + scene.id);
      row.append(voice);
    }
    elements.scenes.append(row);
  }
  elements['audio-summary'].hidden = false;
  elements['audio-summary'].textContent = silent ? 'Nutqsiz vizual loyiha.' :
    voices ? `Sahna ovozi · ${voices}/${active.project.scenes.length}` :
      'Sahna ovozini alohida qo‘shing yoki subtitr bilan eksport qiling.';
  elements.music.hidden = active.project.mode !== 'visual';
  elements.music.textContent = prepared.buffers[MUSIC_KEY] ? 'Fon audiosini almashtirish' : 'Fon audio faylini tanlash';
}

function setOutput(file) {
  output = file;
  elements.download.textContent = file
    ? `MP4 yuklab olish · ${(file.size / 1048576).toLocaleString('uz', { maximumFractionDigits: 1 })} MB`
    : 'MP4 yuklab olish';
}

async function openProject(item) {
  report('Sahna tayyorlanmoqda…');
  const { project, assets, audio } = item;
  const [images, buffers, stored] = await Promise.all([
    prepareFrames(project, assets), decodeAudio(audio), loadExport(item.id),
  ]);
  const rows = audioTimeline(project, buffers);
  const probe = document.createElement('canvas');
  [probe.width, probe.height] = canvasSize(project, 540);
  checkBoard(probe, project, images);
  active = item;
  prepared = { images, buffers, rows };
  localStorage.setItem('youtube-studio:last-project', item.id);
  setOutput(stored?.quality === item.quality && stored?.audioRevision === (item.audioRevision ?? 0) ? stored.file : null);
  for (const key of ['title', 'description', 'tags']) elements[key].value = item.info[key];
  elements.quality.value = item.quality;
  elements.format.textContent = `${project.format} · ${project.fps} fps · ${project.scenes.length} sahna`;
  const [width, height] = canvasSize(project, 540);
  canvas.width = width;
  canvas.height = height;
  canvas.hidden = false;
  elements['empty-stage'].hidden = true;
  elements.transport.hidden = false;
  elements.scenes.hidden = false;
  elements.seek.max = rows.at(-1).endMs;
  renderLibrary();
  renderScenes();
  draw(Math.min(700, rows[0].endMs / 2));
  report(output ? 'Eksport qilingan MP4 saqlangan.' : '');
}

async function importFile(file, example = false) {
  report('Ssenariy tekshirilmoqda…');
  const rows = await parseReelPackage(file);
  const items = rows.map(({ id, project, audio, assets }, index) => ({
    id: example ? `example-${file.name}-${id}` : crypto.randomUUID(),
    project, assets,
    audio: project.silent ? Object.fromEntries(Object.entries(audio).filter(([key]) => key === MUSIC_KEY)) : audio,
    quality: '1080',
    info: { title: (project.globalTitle ?? project.title).slice(0, 100), description: '', tags: '' },
    created: Date.now() + index,
  })).map(item => projects.find(saved => saved.id === item.id) ?? item);
  await saveProjects(items);
  const imported = new Set(items.map(item => item.id));
  projects = [...items, ...projects.filter(item => !imported.has(item.id))];
  renderLibrary();
  await openProject(items[0]);
  report(`${items.length} ta loyiha ochildi.`);
}

function chooseAudio(target) {
  audioTarget = target;
  elements.audio.value = '';
  elements.audio.click();
}

async function addAudio(target, file) {
  if (!active || !target || !file) return;
  report('Audio tekshirilmoqda…');
  const decoded = await decodeAudio({ [target]: file });
  if (!audible(decoded[target])) throw Error('Audio faylida eshitiladigan ovoz yo‘q.');
  const project = target === MUSIC_KEY && !active.project.musicTrack
    ? validateReel({ ...active.project, musicTrack: { startMs: 0, volume: .75 } })
    : active.project;
  const buffers = { ...prepared.buffers, ...decoded };
  const rows = audioTimeline(project, buffers);
  if (target === MUSIC_KEY) assertMusic(project, buffers, rows.at(-1).endMs);
  const updated = {
    ...active, project, audio: { ...active.audio, [target]: file },
    audioRevision: (active.audioRevision ?? 0) + 1,
  };
  await saveProjects([updated]);
  const index = projects.findIndex(item => item.id === updated.id);
  projects[index] = active = updated;
  prepared = { ...prepared, buffers, rows };
  setOutput(null);
  elements.seek.max = rows.at(-1).endMs;
  renderScenes();
  draw(position);
  await removeExport(active.id);
  report('Audio saqlandi.');
}

function progress(label, value = 0) {
  elements['render-stage'].textContent = label;
  elements.progress.value = value;
}

async function render() {
  const { project, quality } = active;
  const { buffers, images, rows } = prepared;
  assertMusic(project, buffers, rows.at(-1).endMs);
  const surface = document.createElement('canvas');
  [surface.width, surface.height] = canvasSize(project, Number(quality));
  checkBoard(surface, project, images);
  aborter = new AbortController();
  const signal = aborter.signal;
  elements['render-progress'].hidden = false;
  elements.cancel.disabled = false;
  report('');
  progress('Video kadrlari kodlanmoqda…');
  try {
    let result;
    const args = { canvas: surface, project, images, buffers, signal,
      progress: value => progress('Video kadrlari kodlanmoqda…', value) };
    try {
      result = await exportDeterministic(args);
    } catch (error) {
      signal.throwIfAborted();
      if (document.hidden || rows.at(-1).endMs > 600_000 || !globalThis.MediaRecorder) throw error;
      progress('Real vaqt eksporti · oynani ochiq tuting…');
      result = await exportNative({
        ...args, progress: value => progress('Real vaqt eksporti · oynani ochiq tuting…', value),
      });
    }
    signal.throwIfAborted();
    progress('YouTube profili tayyorlanmoqda…');
    let stage = 'YouTube profili tayyorlanmoqda…';
    const file = await normalizeYoutube(result.blob, {
      signal,
      stage: label => { stage = label; progress(label); },
      progress: value => progress(stage, value),
    });
    signal.throwIfAborted();
    setOutput(file);
    try {
      await saveExport(active.id, { quality, audioRevision: active.audioRevision ?? 0, file });
      report('YouTube uchun MP4 tayyor va tekshirildi.');
    } catch {
      report('MP4 tayyor. Brauzerda saqlash imkoni bo‘lmadi, faylni yuklab oling.', true);
    }
  } catch (error) {
    if (!signal.aborted) throw error;
    report('Eksport bekor qilindi.');
  } finally {
    aborter = null;
    elements['render-progress'].hidden = true;
    surface.width = surface.height = 2;
  }
}

async function updateDetails() {
  if (!active) return;
  const changedQuality = active.quality !== elements.quality.value;
  active.quality = elements.quality.value;
  active.info = Object.fromEntries(['title', 'description', 'tags'].map(key => [key, elements[key].value]));
  if (changedQuality) {
    setOutput(null);
    refreshControls();
  }
  renderLibrary();
  await saveProjects([active]);
}

elements.import.addEventListener('change', () => {
  const file = elements.import.files[0];
  elements.import.value = '';
  if (file) work(() => importFile(file));
});
for (const node of exampleButtons) {
  node.addEventListener('click', () => work(async () => {
    const name = node.dataset.example;
    const example = new URL('./examples/' + name, import.meta.url);
    const response = await fetch(example);
    if (!response.ok) throw Error('Namuna fayli topilmadi.');
    elements.source.href = example.href;
    await importFile(new File([await response.blob()], name), true);
  }));
}
elements.stage.addEventListener('dragover', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  if (!busy) elements.stage.dataset.drop = 'true';
});
elements.stage.addEventListener('dragleave', event => {
  if (!elements.stage.contains(event.relatedTarget)) delete elements.stage.dataset.drop;
});
elements.stage.addEventListener('drop', event => {
  event.preventDefault();
  delete elements.stage.dataset.drop;
  const file = event.dataTransfer.files[0];
  if (file) work(() => importFile(file));
});
elements.play.addEventListener('click', play);
elements.seek.addEventListener('input', () => { stop(); draw(Number(elements.seek.value)); });
elements.music.addEventListener('click', () => chooseAudio(MUSIC_KEY));
elements.audio.addEventListener('change', () => work(() => addAudio(audioTarget, elements.audio.files[0])));
elements.render.addEventListener('click', () => work(render));
elements.cancel.addEventListener('click', () => {
  elements.cancel.disabled = true;
  aborter?.abort();
});
elements.settings.addEventListener('change', () => updateDetails().catch(error => report(error.message, true)));
elements.download.addEventListener('click', () => download(output, filename() + '.mp4'));
elements.srt.addEventListener('click', () => {
  const rows = prepared.rows.filter(({ scene }) => scene.subtitle.trim());
  download(new Blob([subtitleFile(rows)], { type: 'text/plain;charset=utf-8' }), filename() + '.srt');
});
elements.details.addEventListener('click', () => {
  const { title, description, tags } = active.info;
  const text = [title || active.project.title, 'Tavsif', description, 'Teglar', tags].join('\n\n');
  download(new Blob([text], { type: 'text/plain;charset=utf-8' }), filename() + '.txt');
});
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

await work(async () => {
  projects = (await loadProjects()).sort((a, b) => b.created - a.created);
  renderLibrary();
  const recent = projects.find(item => item.id === localStorage.getItem('youtube-studio:last-project'));
  if (recent ?? projects[0]) await openProject(recent ?? projects[0]);
});
