let waiting = 0;

/** Shows the loading bar at the top if an answer takes more than a moment. */
async function withLoadingBar(work) {
  waiting += 1;
  const timer = setTimeout(() => document.documentElement.classList.add('loading'), 250);
  try {
    return await work();
  } finally {
    clearTimeout(timer);
    waiting -= 1;
    if (waiting === 0) document.documentElement.classList.remove('loading');
  }
}

/** Calls the backend. Throws an Error with a friendly message, and .fields for form errors. */
export const api = (method, path, body) => withLoadingBar(() => send(method, path, body));

async function send(method, path, body) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('No connection. Check your internet and try again.');
  }
  if (response.status === 204) return null;
  if (response.status === 401 && location.pathname !== '/login.html') {
    location.replace('/login.html');
    return new Promise(() => {}); // the page is closing, so there is nothing more to show
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error ?? 'Something went wrong. Try again.');
    error.fields = data?.fields ?? {};
    throw error;
  }
  return data;
}
