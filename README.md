# Velurian Dashboard

The Next.js dashboard is a stateless static frontend. It does not contain Prisma,
database credentials, or API route handlers; all data access goes directly to
the Express API in `BackEnd-ProxMox`.

## Local development

```powershell
npm install
npm run dev
```

The dashboard binds to `127.0.0.1:3000`. `.env` sets
`NEXT_PUBLIC_API_URL=http://127.0.0.1:5000`; update that value when the API
address changes.

## Production static build

```powershell
npm run build
npm start
```

`npm run build` exports the site to `out/`; `npm start` serves that directory on
`127.0.0.1:3000`. For the Proxmox frontend container, copy `out/` to
`/usr/share/nginx/html` and install `deploy/nginx-frontend.conf`. Build with
`NEXT_PUBLIC_API_URL` unset/empty so `/api` and `/uploads` use the Nginx
reverse-proxy routes to HAProxy.

Authentication uses backend-issued JWTs stored by the browser. The browser
keeps its cart locally; no application-server memory is required for sessions
or cart state.
