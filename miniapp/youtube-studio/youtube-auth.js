const SCOPE = 'https://www.googleapis.com/auth/youtube.upload';
export const DEFAULT_CLIENT_ID = '561611749404-8cu55pf371r0qm9ld9l3mjf7lbi3caun.apps.googleusercontent.com';
export const validClientId = value => /^\d+-[a-z0-9-]+\.apps\.googleusercontent\.com$/i.test(value);

let library;

export function loadIdentity() {
  if (globalThis.google?.accounts?.oauth2) return Promise.resolve(globalThis.google.accounts.oauth2);
  library ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    const timeout = setTimeout(() => failed(), 15000);
    function failed() {
      clearTimeout(timeout);
      script.remove();
      library = null;
      reject(Error('Google ulanishi ochilmadi. Internetni tekshirib, qayta urining.'));
    }
    script.onload = () => {
      const identity = globalThis.google?.accounts?.oauth2;
      if (!identity) return failed();
      clearTimeout(timeout);
      resolve(identity);
    };
    script.onerror = failed;
    document.head.append(script);
  });
  return library;
}

export function connectYoutube(identity, clientId, { chooseAccount = true } = {}) {
  if (!validClientId(clientId)) throw Error('Web application turidagi Google OAuth Client ID’ni kiriting.');
  return new Promise((resolve, reject) => {
    const client = identity.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      include_granted_scopes: false,
      callback(response) {
        if (response.error) {
          reject(Error('Google kanalga ulanishni tasdiqlamadi (' + response.error + ').'));
          return;
        }
        if (!response.access_token || !identity.hasGrantedAllScopes(response, SCOPE)) {
          reject(Error('YouTube’ga video yuklash uchun Google ruxsatini bering.'));
          return;
        }
        const expires = Number(response.expires_in);
        if (!Number.isFinite(expires) || expires <= 0) {
          reject(Error('Google ulanish muddati aniqlanmadi.'));
          return;
        }
        resolve({ token: response.access_token, expiresAt: Date.now() + expires * 1000 });
      },
      error_callback(error) {
        reject(Error(error.type === 'popup_closed'
          ? 'Google ulanish oynasi yopildi.'
          : 'Google ulanish oynasi ochilmadi. Brauzerda qalqib chiquvchi oynaga ruxsat bering.'));
      },
    });
    client.requestAccessToken({ prompt: chooseAccount ? 'select_account' : '' });
  });
}
