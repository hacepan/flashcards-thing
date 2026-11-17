// Cloudflare Worker for hacepan.dev.
// Static files in dist/ are served by Cloudflare directly; this script only
// runs for requests that don't match a file.

const APP = '/estudio/';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    // Nothing else is hosted on the domain yet: send visitors to the app
    if (pathname === '/' || pathname === '/estudio') {
      return Response.redirect(new URL(APP, url).toString(), 302);
    }

    if (pathname.startsWith(APP)) {
      // Missing data/API files are real 404s, not app routes
      if (pathname.startsWith(`${APP}api/`) || pathname.startsWith(`${APP}data/`)) {
        return new Response('Not found', { status: 404 });
      }
      // Single-page app fallback: /estudio/study/<id>, /estudio/explore/<id>, ...
      return env.ASSETS.fetch(new Request(new URL(APP, url), request));
    }

    return new Response('Not found', { status: 404 });
  }
};
