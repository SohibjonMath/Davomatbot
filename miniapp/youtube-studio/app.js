import {
  loadProjects, saveProjects, loadExport, saveExport, removeExport, loadYoutubeUpload, saveYoutubeUpload,
  loadMusicLibrary, saveMusicTracks,
} from './storage.js';
import { parseReelPackage } from './engine/reels-package.js';
import { MUSIC_KEY, subtitleFile, validateReel } from './engine/reels-model.js';
import {
  assertMusic, audioTimeline, canvasSize, checkBoard, decodeAudio, drawFrame,
  exportDeterministic, exportNative, hasSoundtrack, playAudio, prepareFrames,
} from './engine/reels-render.js';
import { audible } from './engine/reels-voice.js';
import { normalizeYoutube } from './engine/reels-youtube.js';
import { DEFAULT_CLIENT_ID, validClientId, loadIdentity, connectYoutube } from './youtube-auth.js';
import { checkVideoFile, uploadVideoType, youtubeDraft, youtubeMetadata, youtubeUploadDefaults, uploadYoutube } from './youtube-upload.js';

const elements = Object.fromEntries(Array.from(document.querySelectorAll('[id]'), element => [element.id, element]));
const exampleButtons = Array.from(document.querySelectorAll('[data-example]'));
const canvas = elements.frame;
const videoPreview = elements['video-preview'];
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
let identity = null;
let identityLoading = null;
let youtubeSession = null;
let sessionTimer = 0;
let youtubeResult = null;
let pendingUpload = null;
let uploading = false;
let musicLibrary = [];
let nextMusic = null;
let previewUrl = null;
const clientIdStorage = 'youtube-studio:oauth-client';
const knownClientStorage = 'youtube-studio:connected-client';
const preferencesStorage = 'youtube-studio:upload-preferences';

const youtubeKey = item => item.video ? item.id : `${item.id}:${item.audioRevision ?? 0}:${item.quality}`;
const connected = () => Boolean(youtubeSession && youtubeSession.expiresAt > Date.now() + 15_000);
const musicId = file => file instanceof File ? `${file.name}:${file.size}:${file.lastModified}` : '';
const trackName = file => file.name.replace(/\.[^.]+$/, '');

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
  const loaded = Boolean(active);
  const ready = Boolean(active?.video);
  elements.import.disabled = busy;
  elements['video-import'].disabled = busy;
  elements.settings.disabled = busy || !loaded;
  elements.render.disabled = busy || !prepared;
  elements.render.hidden = ready;
  elements['export-quality'].hidden = ready;
  elements['youtube-auto-option'].hidden = ready;
  elements.download.hidden = ready;
  elements.srt.hidden = ready;
  elements.download.disabled = busy || !output;
  elements.srt.disabled = busy || !prepared?.rows.some(({ scene }) => scene.subtitle.trim());
  elements.details.disabled = busy || !loaded;
  elements.play.disabled = busy;
  elements.seek.disabled = busy;
  elements['music-settings'].disabled = busy;
  elements['music-settings'].hidden = ready;
  elements['connect-youtube'].disabled = busy || identityLoading;
  elements['youtube-client'].disabled = busy;
  elements['youtube-settings'].disabled = busy || !loaded;
  elements['upload-youtube'].disabled = busy || Boolean(youtubeResult);
  const privacy = { private: 'shaxsiy', unlisted: 'havola orqali', public: 'ochiq' };
  const visibility = privacy[uploadPreferences().visibility];
  elements['upload-hint'].textContent = youtubeResult
    ? 'Bu video YouTube’ga yuklangan.'
    : !loaded ? 'Tayyor video yoki JSON ssenariy oching.'
      : ready ? `Tayyor fayl YouTube’ga ${visibility} video sifatida yuboriladi.`
      : output ? `MP4 YouTube’ga ${visibility} video sifatida yuboriladi.`
        : `MP4 tayyorlanadi va YouTube’ga ${visibility} video sifatida yuboriladi.`;
  elements['youtube-auto'].disabled = Boolean(youtubeResult);
  elements.render.textContent = elements['youtube-auto'].checked && !youtubeResult
    ? 'MP4 tayyorlash va YouTube’ga yuklash' : 'MP4 tayyorlash';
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
  if (!videoPreview.paused) videoPreview.pause();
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
  renderMusic();
}

function renderMusic() {
  const track = active?.project.musicTrack;
  const file = active?.audio[MUSIC_KEY];
  const selected = active ? musicId(file) : nextMusic?.id;
  const choices = musicLibrary.map(item => {
    const choice = button(trackName(item.file), 'button secondary track-choice', () => selectMusic(item));
    choice.setAttribute('aria-pressed', String(item.id === selected));
    return choice;
  });
  elements['music-library'].replaceChildren(...choices);
  if (!choices.length) {
    const empty = document.createElement('p');
    empty.textContent = 'Bu brauzer kutubxonasiga MP3 qo‘shing.';
    elements['music-library'].append(empty);
  }
  elements['music-track'].hidden = !file;
  elements['music-name'].textContent = file?.name ? trackName(file) : 'Paketdagi musiqa';
  elements['music-volume'].value = Math.round((track?.volume ?? .25) * 100);
  elements['music-level'].value = elements['music-volume'].value + '%';
  elements['music-loop'].checked = track?.loop === true;
}

function selectMusic(item) {
  if (!active) {
    nextMusic = item;
    renderMusic();
    report(trackName(item.file) + ' keyingi loyiha uchun tanlandi.');
    return;
  }
  if (prepared && musicId(active.audio[MUSIC_KEY]) !== item.id) work(() => addAudio(MUSIC_KEY, item.file));
}

function showYoutubeResult(result) {
  youtubeResult = result;
  const link = elements['youtube-result'];
  link.hidden = !result;
  if (result) {
    elements['youtube-auto'].checked = false;
    link.href = 'https://studio.youtube.com/video/' + encodeURIComponent(result.id) + '/edit';
  } else link.removeAttribute('href');
}

async function refreshYoutubeResult() {
  const key = youtubeKey(active);
  showYoutubeResult(null);
  const result = await loadYoutubeUpload(key);
  if (youtubeKey(active) === key) showYoutubeResult(result);
}

function setOutput(file) {
  output = file;
  elements.download.textContent = file
    ? `MP4 yuklab olish · ${(file.size / 1048576).toLocaleString('uz', { maximumFractionDigits: 1 })} MB`
    : 'MP4 yuklab olish';
}

function draftMetadata() {
  const project = active.video ? { ...active.project, format: active.videoInfo?.format } : active.project;
  const duration = active.video ? active.videoInfo?.duration ?? Infinity : prepared.rows.at(-1).endMs;
  const draft = youtubeDraft(project, active.youtube, duration);
  for (const key of ['title', 'description', 'tags']) {
    draft[key] = active.info[key]?.trim() || draft[key];
  }
  return draft;
}

function showDraftMetadata(preserveInput = false) {
  const draft = draftMetadata();
  for (const key of ['title', 'description', 'tags']) {
    if (!preserveInput || document.activeElement !== elements[key]) elements[key].value = draft[key];
  }
}

function clearVideoPreview() {
  if (previewUrl) {
    videoPreview.pause();
    videoPreview.removeAttribute('src');
    videoPreview.load();
    URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }
  videoPreview.hidden = true;
  elements['video-preview-error'].hidden = true;
}

function showVideoFormat(item) {
  const info = item.videoInfo;
  const size = (item.video.size / 1048576).toLocaleString('uz', { maximumFractionDigits: 1 });
  elements.format.textContent = info
    ? `${info.width} × ${info.height} · ${clock(info.duration)} · ${size} MB`
    : `Tayyor video · ${size} MB`;
}

async function openReadyVideo(item) {
  clearVideoPreview();
  active = item;
  prepared = null;
  setOutput(item.video);
  elements['youtube-auto'].checked = false;
  await refreshYoutubeResult();
  showDraftMetadata();
  void prepareIdentity();
  showVideoFormat(item);
  canvas.hidden = true;
  elements.transport.hidden = true;
  elements.scenes.hidden = true;
  elements['empty-stage'].hidden = true;
  elements['audio-summary'].hidden = true;
  const type = uploadVideoType(item.video);
  previewUrl = URL.createObjectURL(item.video.type === type ? item.video : item.video.slice(0, item.video.size, type));
  videoPreview.src = previewUrl;
  videoPreview.hidden = false;
  renderLibrary();
  report('Tayyor video ochildi.');
}

async function importReadyVideo(file) {
  checkVideoFile(file);
  const id = `ready-video:${file.size}:${file.lastModified}:${file.name}`;
  const existing = projects.find(item => item.id === id);
  if (existing) {
    existing.video = file;
    return openReadyVideo(existing);
  }
  const title = file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim() || 'Untitled Video';
  const info = await loadExport('video-draft:' + id);
  const item = {
    id, video: file, project: { title, scenes: [] },
    info: info ?? { title: '', description: '', tags: '' }, created: Date.now(),
  };
  projects.unshift(item);
  await openReadyVideo(item);
}

async function openProject(item) {
  if (item.video) return openReadyVideo(item);
  report('Sahna tayyorlanmoqda…');
  const { project, assets, audio } = item;
  const [images, buffers, stored] = await Promise.all([
    prepareFrames(project, assets), decodeAudio(audio), loadExport(item.id),
  ]);
  const rows = audioTimeline(project, buffers);
  const probe = document.createElement('canvas');
  [probe.width, probe.height] = canvasSize(project, 540);
  checkBoard(probe, project, images);
  clearVideoPreview();
  active = item;
  prepared = { images, buffers, rows };
  localStorage.setItem('youtube-studio:last-project', item.id);
  setOutput(stored?.quality === item.quality && stored?.audioRevision === (item.audioRevision ?? 0) ? stored.file : null);
  elements['youtube-auto'].checked = false;
  await refreshYoutubeResult();
  showDraftMetadata();
  void prepareIdentity();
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
  const queuedMusic = nextMusic;
  nextMusic = null;
  if (queuedMusic && !audio[MUSIC_KEY]) {
    await addAudio(MUSIC_KEY, queuedMusic.file);
    return;
  }
  report(output ? 'Eksport qilingan MP4 saqlangan.' : '');
}

async function importFile(file, example = false) {
  report('Ssenariy tekshirilmoqda…');
  const rows = await parseReelPackage(file);
  const items = rows.map(({ id, project, audio, assets, youtube }, index) => ({
    id: example ? `example-${file.name}-${id}` : crypto.randomUUID(),
    project, assets, youtube,
    audio: project.silent ? Object.fromEntries(Object.entries(audio).filter(([key]) => key === MUSIC_KEY)) : audio,
    quality: '1080',
    info: { title: '', description: '', tags: '' },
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

async function addAudio(target, file, savedBuffer) {
  if (!active || !target || !file) return;
  report('Audio tekshirilmoqda…');
  const decoded = savedBuffer ? { [target]: savedBuffer } : await decodeAudio({ [target]: file });
  if (!audible(decoded[target])) throw Error('Audio faylida eshitiladigan ovoz yo‘q.');
  const previous = active.project.musicTrack;
  const project = target === MUSIC_KEY
    ? validateReel({ ...active.project, musicTrack: {
      startMs: (previous?.startMs ?? 0) < decoded[target].duration * 1000 ? previous?.startMs ?? 0 : 0,
      volume: previous?.volume ?? .25, loop: previous?.loop ?? true,
    } })
    : active.project;
  const buffers = { ...prepared.buffers, ...decoded };
  await updateAudio(project, { ...active.audio, [target]: file }, buffers);
  report(target === MUSIC_KEY ? 'Fon musiqasi saqlandi.' : 'Sahna ovozi saqlandi.');
}

async function importMusic(files) {
  report('Musiqa fayllari tekshirilmoqda…');
  const tracks = [];
  let singleBuffer;
  const skipped = [];
  for (const file of files) {
    try {
      const decoded = await decodeAudio({ [MUSIC_KEY]: file });
      tracks.push({ id: musicId(file), file });
      if (files.length === 1) singleBuffer = decoded[MUSIC_KEY];
    } catch (error) {
      if (files.length === 1) throw error;
      skipped.push(file.name);
    }
  }
  if (!tracks.length) throw Error('Tanlangan fayllardan eshitiladigan audio topilmadi.');

  await saveMusicTracks(tracks);
  const known = new Map(musicLibrary.map(item => [item.id, item]));
  for (const track of tracks) known.set(track.id, track);
  musicLibrary = [...known.values()];
  renderMusic();
  if (singleBuffer && prepared) {
    await addAudio(MUSIC_KEY, tracks[0].file, singleBuffer);
    return;
  }
  const status = `${tracks.length} ta trek kutubxonaga qo‘shildi.`;
  report(skipped.length ? status + ' Ochilmadi · ' + skipped.join(', ') : status, Boolean(skipped.length));
}

async function updateAudio(project, audio, buffers) {
  const rows = audioTimeline(project, buffers);
  const updated = {
    ...active, project, audio,
    audioRevision: (active.audioRevision ?? 0) + 1,
  };
  await saveProjects([updated]);
  const index = projects.findIndex(item => item.id === updated.id);
  projects[index] = active = updated;
  prepared = { ...prepared, buffers, rows };
  setOutput(null);
  await refreshYoutubeResult();
  elements.seek.max = rows.at(-1).endMs;
  renderScenes();
  draw(position);
  await removeExport(active.id);
}

async function reviseMusic() {
  const musicTrack = {
    ...active.project.musicTrack,
    volume: Number(elements['music-volume'].value) / 100,
    loop: elements['music-loop'].checked,
  };
  const project = validateReel({ ...active.project, musicTrack });
  await updateAudio(project, active.audio, prepared.buffers);
  report('Musiqa sozlamalari saqlandi.');
}

async function removeMusic() {
  const audio = { ...active.audio };
  const buffers = { ...prepared.buffers };
  delete audio[MUSIC_KEY];
  delete buffers[MUSIC_KEY];
  const project = validateReel({ ...active.project, musicTrack: undefined });
  await updateAudio(project, audio, buffers);
  report('Fon musiqasi olib tashlandi.');
}

function progress(label, value = 0) {
  elements['render-stage'].textContent = label;
  elements.progress.value = value;
}

function prepareIdentity() {
  if (identity) return Promise.resolve(identity);
  if (identityLoading) return identityLoading;
  identityLoading = loadIdentity().then(library => {
    identity = library;
    return library;
  }).catch(error => {
    elements['youtube-connection'].textContent = error.message;
    return null;
  }).finally(() => {
    identityLoading = null;
    refreshControls();
  });
  refreshControls();
  return identityLoading;
}

function disconnectYoutube(message = '') {
  clearTimeout(sessionTimer);
  youtubeSession = null;
  elements['youtube-auto'].checked = false;
  elements['connect-youtube'].textContent = 'YouTube kanaliga ulanish';
  elements['youtube-connection'].textContent = message;
}

async function authorizeYoutube(forceAccount = false) {
  const library = identity ?? await prepareIdentity();
  if (!library) throw Error('Google ulanishi tayyor bo‘lmadi. Qayta urining.');
  const clientId = elements['youtube-client'].value.trim();
  const chooseAccount = forceAccount || localStorage.getItem(knownClientStorage) !== clientId;
  youtubeSession = await connectYoutube(library, clientId, { chooseAccount });
  localStorage.setItem(clientIdStorage, clientId);
  localStorage.setItem(knownClientStorage, clientId);
  elements['connect-youtube'].textContent = 'YouTube ulanishini uzish';
  elements['youtube-connection'].textContent = 'YouTube yuklashga ulandi.';
  clearTimeout(sessionTimer);
  sessionTimer = setTimeout(() => {
    disconnectYoutube('Google ulanish muddati tugadi. Qayta ulaning.');
    refreshControls();
  }, Math.max(0, youtubeSession.expiresAt - Date.now() - 15_000));
}

async function signInYoutube() {
  if (!connected()) return authorizeYoutube(true);
  pendingUpload = null;
  localStorage.removeItem(knownClientStorage);
  disconnectYoutube('YouTube ulanishi uzildi.');
}

function uploadPreferences() {
  return youtubeUploadDefaults({
    visibility: elements['youtube-visibility'].value,
    audience: elements['youtube-audience'].value,
  });
}

function requestedUpload() {
  if (!connected()) throw Error('Avval YouTube kanaliga ulaning.');
  return youtubeMetadata(draftMetadata(), uploadPreferences());
}

async function transferToYoutube(metadata, signal) {
  if (!connected()) throw Error('MP4 tayyor. YouTube kanaliga qayta ulanib yuklang.');
  uploading = true;
  const key = youtubeKey(active);
  const file = output;
  const operation = async () => {
    const stored = youtubeResult ?? await loadYoutubeUpload(key);
    if (stored) {
      showYoutubeResult(stored);
      report('Bu video YouTube’ga avval yuklangan.');
      return;
    }
    if (!connected()) throw Error('YouTube kanaliga qayta ulaning.');
    const context = JSON.stringify(metadata);
    const resume = pendingUpload?.key === key && pendingUpload.file === file && pendingUpload.context === context
      ? pendingUpload.url : null;
    progress('YouTube’ga yuklanmoqda…');
    const result = await uploadYoutube(file, {
      token: youtubeSession.token, metadata, signal, resume,
      onSession: url => { pendingUpload = url ? { key, file, context, url } : null; },
      onProgress: value => progress(`YouTube’ga yuklanmoqda · ${Math.round(value * 100)}%`, value),
    });
    pendingUpload = null;
    elements['youtube-auto'].checked = false;
    showYoutubeResult(result);
    await saveYoutubeUpload(key, result).catch(() => {});
    const privacy = { private: 'shaxsiy', unlisted: 'havolasi borlar uchun', public: 'hamma uchun' };
    report(`Video YouTube’ga yuklandi · ${privacy[result.visibility] ?? 'ko‘rinishini YouTube Studio’da tekshiring'}.`);
  };
  try {
    if (navigator.locks) await navigator.locks.request('youtube-studio:upload:' + key, { signal }, operation);
    else await operation();
  } finally {
    uploading = false;
  }
}

async function uploadPrepared(metadata) {
  aborter = new AbortController();
  const signal = aborter.signal;
  elements['render-progress'].hidden = false;
  elements.cancel.disabled = false;
  try {
    await transferToYoutube(metadata, signal);
  } catch (error) {
    if (!signal.aborted) throw error;
    report('Yuklash to‘xtatildi. Video fayli tayyor.');
  } finally {
    aborter = null;
    elements['render-progress'].hidden = true;
  }
}

async function requestManualUpload() {
  if (!active) {
    report('Avval tayyor video yoki JSON ssenariy oching.', true);
    elements['video-import'].focus();
    return;
  }
  await work(async () => {
    if (!connected()) {
      report('YouTube kanaliga ulanmoqda…');
      await authorizeYoutube();
    }
    const metadata = requestedUpload();
    if (output) await uploadPrepared(metadata);
    else await render(metadata);
  });
}

async function render(upload = null) {
  if (!prepared) return;
  if (!upload && elements['youtube-auto'].checked && !youtubeResult) {
    if (!connected()) await authorizeYoutube();
    upload = requestedUpload();
  }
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
  let transferStarted = false;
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
    if (upload) {
      transferStarted = true;
      await transferToYoutube(upload, signal);
    }
  } catch (error) {
    if (!signal.aborted) throw error;
    report(transferStarted ? 'Yuklash to‘xtatildi. Tayyor MP4 saqlandi.' : 'Eksport bekor qilindi.');
  } finally {
    aborter = null;
    elements['render-progress'].hidden = true;
    surface.width = surface.height = 2;
  }
}

async function updateDetails(key) {
  if (!active) return;
  const edited = active;
  if (['title', 'description', 'tags'].includes(key)) edited.info[key] = elements[key].value;
  if (edited.video) {
    renderLibrary();
    await saveExport('video-draft:' + edited.id, edited.info);
    return;
  }
  const changedQuality = active.quality !== elements.quality.value;
  edited.quality = elements.quality.value;
  const saved = saveProjects([edited]);
  if (changedQuality) {
    setOutput(null);
    refreshControls();
    await refreshYoutubeResult();
    refreshControls();
  }
  renderLibrary();
  await saved;
}

elements.import.addEventListener('change', () => {
  const file = elements.import.files[0];
  elements.import.value = '';
  if (file) work(() => importFile(file));
});
elements['video-import'].addEventListener('change', () => {
  const file = elements['video-import'].files[0];
  elements['video-import'].value = '';
  if (file) work(() => importReadyVideo(file));
});
videoPreview.addEventListener('loadedmetadata', () => {
  if (!active?.video || videoPreview.currentSrc !== previewUrl) return;
  const { videoWidth: width, videoHeight: height } = videoPreview;
  const duration = Math.round(videoPreview.duration * 1000);
  if (!width || !height || !Number.isFinite(duration)) return;
  const format = width === height ? '1:1' : width < height ? '9:16' : '16:9';
  active.videoInfo = { width, height, format, duration };
  showVideoFormat(active);
  showDraftMetadata(true);
});
videoPreview.addEventListener('error', () => {
  if (!active?.video || !previewUrl || videoPreview.src !== previewUrl) return;
  videoPreview.hidden = true;
  elements['video-preview-error'].hidden = false;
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
  if (file) work(() => uploadVideoType(file) ? importReadyVideo(file) : importFile(file));
});
elements.play.addEventListener('click', play);
elements.seek.addEventListener('input', () => { stop(); draw(Number(elements.seek.value)); });
elements.music.addEventListener('click', () => elements['music-files'].click());
elements['music-files'].addEventListener('change', () => {
  const files = Array.from(elements['music-files'].files);
  elements['music-files'].value = '';
  if (files.length) work(() => importMusic(files));
});
elements.audio.addEventListener('change', () => work(() => addAudio(audioTarget, elements.audio.files[0])));
elements['music-volume'].addEventListener('input', () => {
  elements['music-level'].value = elements['music-volume'].value + '%';
});
elements['music-volume'].addEventListener('change', () => work(reviseMusic));
elements['music-loop'].addEventListener('change', () => work(reviseMusic));
elements['remove-music'].addEventListener('click', () => work(removeMusic));
elements['youtube-client'].value = localStorage.getItem(clientIdStorage) || DEFAULT_CLIENT_ID;
let savedPreferences;
try { savedPreferences = JSON.parse(localStorage.getItem(preferencesStorage)); } catch {}
const defaults = youtubeUploadDefaults(savedPreferences);
elements['youtube-visibility'].value = defaults.visibility;
elements['youtube-audience'].value = defaults.audience;
for (const key of ['youtube-visibility', 'youtube-audience']) {
  elements[key].addEventListener('change', () => {
    localStorage.setItem(preferencesStorage, JSON.stringify(uploadPreferences()));
    refreshControls();
  });
}
elements['youtube-client'].addEventListener('change', () => {
  const clientId = elements['youtube-client'].value.trim();
  pendingUpload = null;
  disconnectYoutube();
  localStorage.removeItem(knownClientStorage);
  if (validClientId(clientId)) localStorage.setItem(clientIdStorage, clientId);
  else localStorage.removeItem(clientIdStorage);
  refreshControls();
});
elements['youtube-controls'].addEventListener('toggle', () => {
  if (elements['youtube-controls'].open) prepareIdentity();
});
elements['connect-youtube'].addEventListener('click', () => work(signInYoutube));
elements['youtube-auto'].addEventListener('change', refreshControls);
elements['upload-youtube'].addEventListener('click', requestManualUpload);
elements.render.addEventListener('click', () => work(render));
elements.cancel.addEventListener('click', () => {
  elements.cancel.disabled = true;
  aborter?.abort();
  if (uploading) progress('Yuklash to‘xtatilmoqda…', elements.progress.value);
});
elements.settings.addEventListener('change', event => updateDetails(event.target.id).catch(error => report(error.message, true)));
elements.download.addEventListener('click', () => download(output, filename() + '.mp4'));
elements.srt.addEventListener('click', () => {
  const rows = prepared.rows.filter(({ scene }) => scene.subtitle.trim());
  download(new Blob([subtitleFile(rows)], { type: 'text/plain;charset=utf-8' }), filename() + '.srt');
});
elements.details.addEventListener('click', () => {
  const { title, description, tags } = draftMetadata();
  const text = [title || active.project.title, 'Tavsif', description, 'Teglar', tags].join('\n\n');
  download(new Blob([text], { type: 'text/plain;charset=utf-8' }), filename() + '.txt');
});
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

await work(async () => {
  const [stored, tracks] = await Promise.all([loadProjects(), loadMusicLibrary()]);
  projects = stored.sort((a, b) => b.created - a.created);
  musicLibrary = tracks;
  renderLibrary();
  renderMusic();
  const recent = projects.find(item => item.id === localStorage.getItem('youtube-studio:last-project'));
  if (recent ?? projects[0]) await openProject(recent ?? projects[0]);
});
