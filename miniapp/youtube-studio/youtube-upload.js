const endpoint = 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status';
const chunkBytes = 8 * 1024 * 1024;
const maxVideoBytes = 256 * 1024 ** 3;
const temporary = new Set([408, 429, 500, 502, 503, 504]);
const visibilityOptions = new Set(['private', 'unlisted', 'public']);
const audiences = new Set(['', 'yes', 'no']);
const encoder = new TextEncoder();
const videoTypes = new Map(Object.entries({
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
  avi: 'video/x-msvideo', mpg: 'video/mpeg', mpeg: 'video/mpeg', mpeg4: 'video/mp4',
  mpegps: 'video/mpeg', flv: 'video/x-flv', wmv: 'video/x-ms-wmv',
  '3gp': 'video/3gpp', '3gpp': 'video/3gpp',
}));

export function uploadVideoType(file) {
  if (!(file instanceof Blob)) return '';
  const ext = file.name?.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase();
  const mime = file.type.split(';', 1)[0];
  if (mime.startsWith('audio/')) return '';
  return videoTypes.get(ext) || (/^video\/[a-z0-9.+-]+$/i.test(mime) ? mime : '');
}

export function checkVideoFile(file) {
  const type = uploadVideoType(file);
  if (!type) throw Error('MP4, MOV, WebM yoki boshqa video faylni tanlang.');
  if (!file.size) throw Error('Video fayli bo‘sh.');
  if (file.size > maxVideoBytes) throw Error('Video fayli YouTube yuklash hajmi chegarasidan katta.');
  return type;
}

function clean(value) {
  return typeof value === 'string'
    ? value.replace(/[<>]/g, char => char === '<' ? '‹' : '›').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim()
    : '';
}

function limitBytes(value, bytes) {
  let end = 0;
  for (const char of value) {
    bytes -= encoder.encode(char).length;
    if (bytes < 0) break;
    end += char.length;
  }
  return value.slice(0, end);
}

const limitTitle = value => Array.from(value).slice(0, 100).join('');

function collectTags(value) {
  const parts = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const tags = new Map();
  let length = 0;
  for (const part of parts) {
    const label = clean(part).replace(/\s+/g, ' ').slice(0, 60).trim();
    const next = label.length + Number(tags.size > 0) + (/\s/.test(label) ? 2 : 0);
    const key = label.toLowerCase();
    if (!label || tags.has(key) || length + next > 500) continue;
    tags.set(key, label);
    length += next;
  }
  return [...tags.values()];
}

export function youtubeUploadDefaults(preferences = {}) {
  return {
    visibility: visibilityOptions.has(preferences?.visibility) ? preferences.visibility : 'private',
    audience: audiences.has(preferences?.audience) ? preferences.audience : '',
  };
}

export function youtubeDraft(project, authored, durationMs) {
  const title = clean(authored?.title) || clean(project.globalTitle) || clean(project.title) || 'Untitled Video';
  const textless = project.silent === true && project.scenes.every(scene =>
    !scene.subtitle && scene.objects.every(object => object.type !== 'text' && object.type !== 'formula'));
  const shorts = durationMs <= 180_000 && ['9:16', '4:5', '1:1'].includes(project.format);
  const education = ['lesson', 'variant'].includes(project.mode) || Boolean(project.scienceSubject)
    || project.scenes.some(scene => scene.objects.some(object => object.type === 'formula'));
  const defaultCategory = education ? '27' : textless ? '1' : '24';
  const requestedCategory = (typeof authored?.categoryId === 'number' || typeof authored?.categoryId === 'string')
    ? String(authored.categoryId) : '';
  const categoryId = /^(?:1|22|24|26|27|28)$/.test(requestedCategory) ? requestedCategory : defaultCategory;
  const language = clean(authored?.language) || (project.globalTitle ? 'en' : textless ? '' : project.language);
  const topic = { math: 'math', physics: 'physics', chemistry: 'chemistry', biology: 'biology' }[project.scienceSubject];
  const story = clean(project.answer) || clean(project.scenes[0]?.subtitle) || clean(project.scenes[0]?.narration) || title;
  const genre = textless ? ['wordless animation', 'animated short'] : education ? ['education', 'visual explanation'] : [];
  const hashtags = [shorts ? '#Shorts' : '', textless ? '#WordlessAnimation' : ''].filter(Boolean).join(' ');
  const description = clean(authored?.description) || [story, hashtags].filter(Boolean).join('\n\n');
  const suggested = [title, ...genre, topic, shorts ? 'YouTube Shorts' : ''];
  return {
    title: limitTitle(title),
    description: limitBytes(description, 5000),
    tags: collectTags(authored?.tags ?? suggested).join(', '),
    categoryId,
    language: /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(language) ? language : '',
  };
}

export function youtubeMetadata(info, preferences) {
  const { visibility, audience } = youtubeUploadDefaults(preferences);
  const snippet = {
    title: limitTitle(clean(info.title)) || 'Untitled Video',
    description: limitBytes(clean(info.description), 5000),
    tags: collectTags(info.tags),
    categoryId: info.categoryId,
  };
  if (info.language) snippet.defaultLanguage = info.language;
  const status = { privacyStatus: visibility };
  if (audience) {
    status.selfDeclaredMadeForKids = audience === 'yes';
  }
  return { snippet, status };
}

function sessionUrl(value) {
  const url = new URL(value ?? '', endpoint);
  if (url.protocol !== 'https:' || url.username || url.password || url.port
    || !['www.googleapis.com', 'youtube.googleapis.com'].includes(url.hostname)
    || url.pathname !== '/upload/youtube/v3/videos' || !url.searchParams.get('upload_id')) {
    throw Error('YouTube yuklash manzilini qaytarmadi.');
  }
  return url.href;
}

async function apiError(response) {
  const body = await response.json().catch(() => ({}));
  const reason = body.error?.errors?.[0]?.reason;
  if (response.status === 401) return Error('Google ulanish muddati tugadi. YouTube’ga qayta ulaning.');
  if (reason === 'quotaExceeded' || reason === 'uploadLimitExceeded') return Error('YouTube yuklash limitiga yetildi.');
  if (reason === 'accessNotConfigured' || reason === 'SERVICE_DISABLED') return Error('Google Cloud loyihasida YouTube Data API v3’ni yoqing.');
  if (response.status === 404 || response.status === 410) return Error('YouTube yuklash seansi tugagan. Yuklashni qayta boshlang.');
  const message = body.error?.message;
  return Error(`YouTube yuklash xatosi (${response.status})${message ? ' · ' + String(message).slice(0, 180) : ''}`);
}

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const stop = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal?.addEventListener('abort', stop, { once: true });
  });
}

export async function uploadYoutube(file, { token, metadata, signal, resume, onSession, onProgress } = {}) {
  const mediaType = checkVideoFile(file);
  const authorization = { Authorization: 'Bearer ' + token };
  const send = (url, options) => fetch(url, {
    ...options, signal: AbortSignal.any([AbortSignal.timeout(120_000), ...(signal ? [signal] : [])]),
    credentials: 'omit',
  });
  let url;
  if (resume) {
    url = sessionUrl(resume);
  } else {
    const notify = metadata.status.privacyStatus === 'public';
    const start = await send(endpoint + '&notifySubscribers=' + notify, {
      method: 'POST', headers: {
        ...authorization, 'Content-Type': 'application/json; charset=utf-8',
        'X-Upload-Content-Type': mediaType, 'X-Upload-Content-Length': String(file.size),
      },
      body: JSON.stringify(metadata),
    });
    if (!start.ok) throw await apiError(start);
    url = sessionUrl(start.headers.get('Location'));
    onSession?.(url);
  }

  let offset = 0;
  let failures = 0;
  let probe = Boolean(resume);
  while (true) {
    signal?.throwIfAborted();
    const end = Math.min(offset + chunkBytes, file.size);
    let response;
    try {
      response = await send(url, {
        method: 'PUT', headers: {
          ...authorization,
          'Content-Type': mediaType,
          'Content-Range': probe ? `bytes */${file.size}` : `bytes ${offset}-${end - 1}/${file.size}`,
        },
        body: probe ? new Uint8Array(0) : file.slice(offset, end, mediaType),
      });
    } catch (error) {
      signal?.throwIfAborted();
      if (!(error instanceof TypeError) && error.name !== 'TimeoutError') throw error;
    }
    if (!response || temporary.has(response.status)) {
      if (++failures > 4) throw Error('YouTube bilan aloqa uzildi. Yuklashni qayta bosib davom ettiring.');
      await delay(500 * 2 ** (failures - 1), signal);
      probe = true;
      continue;
    }
    if (response.ok) {
      const video = await response.json();
      if (!/^[\w-]{11}$/.test(video?.id)) throw Error('YouTube video identifikatorini qaytarmadi.');
      onProgress?.(1);
      return { id: video.id, visibility: video.status?.privacyStatus ?? metadata.status.privacyStatus };
    }
    if (response.status !== 308) {
      if (response.status === 404 || response.status === 410) onSession?.(null);
      throw await apiError(response);
    }
    const range = response.headers.get('Range');
    const acknowledged = range ? /^bytes\s*=\s*0-(\d+)$/i.exec(range) : null;
    const next = acknowledged ? Number(acknowledged[1]) + 1 : 0;
    if ((range && !acknowledged) || !Number.isSafeInteger(next) || next < offset || next > file.size) {
      throw Error('YouTube yuklash holatini tekshirib bo‘lmadi.');
    }
    if (!probe && next === offset && ++failures > 4) {
      throw Error('YouTube video bo‘lagini tasdiqlamadi. Yuklashni qayta bosib davom ettiring.');
    }
    if (next > offset) failures = 0;
    offset = next;
    onProgress?.(offset / file.size);
    probe = offset === file.size;
    if (probe) {
      if (++failures > 4) throw Error('YouTube yakuniy javobini kutmoqda. Yuklashni qayta bosib holatini tekshiring.');
      await delay(500 * 2 ** (failures - 1), signal);
    }
  }
}
