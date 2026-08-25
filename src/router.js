import { useEffect, useState } from 'react';

export function parseRoute(pathname) {
  const segments = pathname.split('/').filter(Boolean);

  if (segments.length === 0) {
    return { name: 'checkout' };
  }
  if (segments.length === 2 && (segments[0] === 'booking' || segments[0] === 'pay')) {
    return { name: segments[0], token: segments[1] };
  }
  return { name: 'not-found' };
}

export function navigate(path) {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function useRoute() {
  const [route, setRoute] = useState(() => parseRoute(window.location.pathname));

  useEffect(() => {
    function syncRoute() {
      setRoute(parseRoute(window.location.pathname));
    }
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  return route;
}
