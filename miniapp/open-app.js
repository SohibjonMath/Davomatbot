(() => {
  const { search, hash } = window.location;
  const query = new URLSearchParams(search);
  const launch = new URLSearchParams(hash.slice(1));
  const attendance = launch.has('tgWebAppData') || query.has('tgWebAppData')
    || ['attendance', 'history', 'statistics', 'control', 'classes', 'students', 'year', 'calendar', 'admins', 'settings']
      .includes(query.get('page'));
  window.location.replace(attendance ? '/davomat/' + search + hash : '/youtube-studio/');
})();
