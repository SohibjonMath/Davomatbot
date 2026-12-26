const endpoint = 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status';
const chunkBytes = 8 * 1024 * 1024;
const temporary = new Set([408, 429, 500, 502, 503, 504]);
const choices = new Set(['private', 'unlisted', 'public']);

export function youtubeMetadata(info, visibility, audience) {
  const title = info.title.trim();
  const description = info.description.trim();
  const tags = info.tags.split(',').map(tag => tag.trim()).filter(Boolean);
  if (!title || title.length > 100 || /[<>]/.test(title)) throw Error('YouTube uchun 100 belgigacha video nomi kiriting.');
  if (new TextEncoder().encode(description).length > 5000 || /[<>]/.test(description)) {
    throw Error('YouTube tavsifini qisqartiring va burchak qavslarini olib tashlang.');
  }
  if (tags.map(tag => /\s/.test(tag) ? '"' + tag + '"' : tag).join(',').length > 500) {
    throw Error('YouTube teglarini qisqartiring.');
  }
  if (!choices.has(visibility)) throw Error('Video ko‘rinishini tanlang.');
  if (audience !== 'yes' && audience !== 'no') throw Error('Video bolalar uchun mo‘ljallanganini belgilang.');
  return {
    snippet: { title, description, tags },
    status: { privacyStatus: visibility, selfDeclaredMadeForKids: audience === 'yes' },
  };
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
  if (!(file instanceof Blob) || !file.size || file.type !== 'video/mp4') throw Error('Yuklash uchun MP4 tayyorlang.');
  const authorization = { Authorization: 'Bearer ' + token };
  const send = (url, options) => fetch(url, {
    ...options, signal: AbortSignal.any([AbortSignal.timeout(120_000), ...(signal ? [signal] : [])]),
    credentials: 'omit',
  });
  let url;
  if (resume) {
    url = sessionUrl(resume);
  } else {
    const start = await send(endpoint, {
      method: 'POST', headers: {
        ...authorization, 'Content-Type': 'application/json; charset=utf-8',
        'X-Upload-Content-Type': file.type, 'X-Upload-Content-Length': String(file.size),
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
          'Content-Type': file.type,
          'Content-Range': probe ? `bytes */${file.size}` : `bytes ${offset}-${end - 1}/${file.size}`,
        },
        body: probe ? new Uint8Array(0) : file.slice(offset, end, file.type),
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
